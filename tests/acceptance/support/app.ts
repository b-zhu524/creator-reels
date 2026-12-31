import { type ChildProcess, execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { type AddressInfo, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { type BrowserContext, test as base, expect } from "@playwright/test";
import { BUILD_ENV, NEXT_BIN } from "./next";
import { routeFakeYouTube } from "./youtube";

export { expect } from "@playwright/test";

type Row = Record<string, unknown>;

export type App = {
  url: string;
  /** Stops the server and starts it again on the same database. */
  restart: () => Promise<void>;
  /** Runs `pnpm sync` with these arguments on the app's database. Rejects if it fails. */
  sync: (...args: string[]) => Promise<void>;
  /** Reads the app's database. See CONTRACT.md for the names specs may use. */
  query: (sql: string) => Row[];
  /** Changes the app's database, to set up a state the UI can't produce. */
  execute: (sql: string) => void;
};

type Options = {
  /** `youtube:` entries of the creators.yaml this test starts with. */
  seed: string[];
  /** Extra environment variables for the app. */
  appEnv: Record<string, string>;
};

async function freePort(): Promise<number> {
  const server = createServer().listen(0);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}

async function startServer(port: number, env: NodeJS.ProcessEnv): Promise<ChildProcess> {
  const server = spawn(process.execPath, [NEXT_BIN, "start", "--port", String(port)], { env });
  await new Promise<void>((resolve, reject) => {
    let output = "";
    const onData = (chunk: Buffer) => {
      output += chunk;
      if (output.includes("Ready in")) resolve();
    };
    server.stdout.on("data", onData);
    server.stderr.on("data", onData);
    server.once("error", reject);
    server.once("exit", () => reject(new Error(`The app did not start:\n${output}`)));
  });
  return server;
}

async function stopServer(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, "exit");
  server.kill("SIGKILL");
  await exited;
}

/** Starts listening to every page. Returns a function that lists the errors so far. */
function collectConsoleErrors(context: BrowserContext): () => string[] {
  const errors: { text: string; url: string }[] = [];
  const rejected = new Set<string>();
  context.on("console", (message) => {
    if (message.type() === "error") errors.push({ text: message.text(), url: message.location().url });
  });
  context.on("weberror", (error) => errors.push({ text: String(error.error()), url: "" }));
  // Chrome logs an error for every 4xx answer. For a change the user got wrong, such as adding
  // an unknown creator, that answer is right.
  context.on("response", (response) => {
    const isClientError = response.status() >= 400 && response.status() < 500;
    if (isClientError && response.request().method() !== "GET") rejected.add(response.url());
  });
  return () =>
    errors
      .filter(({ text, url }) => !(text.startsWith("Failed to load resource") && rejected.has(url)))
      .map(({ text, url }) => (url ? `${text} (${url})` : text));
}

const PIXEL = `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>`;

export const test = base.extend<Options & { app: App }>({
  seed: [["@veritasium", "@Vsauce", "@mitocw"], { option: true }],
  appEnv: [{}, { option: true }],

  app: async ({ seed, appEnv }, provide) => {
    const dir = await mkdtemp(join(tmpdir(), "creator-reels-"));
    const databasePath = join(dir, "app.db");
    const creatorsFile = join(dir, "creators.yaml");
    const entries = seed.map((id) => `\n  - youtube: ${JSON.stringify(id)}`).join("");
    await writeFile(creatorsFile, `creators:${entries || " []"}\n`);

    const port = await freePort();
    const env = {
      ...process.env,
      ...BUILD_ENV,
      YOUTUBE_API_KEY: "fixture-key",
      DATABASE_PATH: databasePath,
      CREATORS_FILE: creatorsFile,
      ...appEnv,
    };
    let server = await startServer(port, env);

    await provide({
      url: `http://localhost:${port}`,
      restart: async () => {
        await stopServer(server);
        server = await startServer(port, env);
      },
      sync: async (...args) => {
        // `run`, because plain `pnpm sync` falls back to the system's `sync` if the script is missing.
        await promisify(execFile)("pnpm", ["run", "sync", ...args], { env });
      },
      query: (sql) => {
        const db = new DatabaseSync(databasePath, { readOnly: true });
        try {
          return db.prepare(sql).all() as Row[];
        } finally {
          db.close();
        }
      },
      execute: (sql) => {
        const db = new DatabaseSync(databasePath);
        try {
          db.exec(sql);
        } finally {
          db.close();
        }
      },
    });

    await stopServer(server);
    await rm(dir, { recursive: true, force: true });
  },

  baseURL: async ({ app }, provide) => provide(app.url),

  // Tests never reach the network: the YouTube player is a fake, images from other hosts
  // become a blank pixel, and everything else is an empty response.
  context: async ({ context }, provide) => {
    await context.route(
      (url) => url.hostname !== "localhost",
      (route) =>
        route.request().resourceType() === "image"
          ? route.fulfill({ contentType: "image/svg+xml", body: PIXEL })
          : route.fulfill({ body: "" }),
    );
    await routeFakeYouTube(context);
    const consoleErrors = collectConsoleErrors(context);
    await provide(context);
    expect(consoleErrors(), "A22: nothing logs a console error").toEqual([]);
  },
});
