import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test } from "vitest";
import { type Db, openDatabase } from "@/lib/db";
import { creators } from "@/lib/db/schema";
import { seedCreators } from "@/lib/db/seed";

let dir: string;
let file: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-seed-"));
  file = join(dir, "creators.yaml");
  db = openDatabase(join(dir, "app.db"));
});

afterEach(() => {
  db.$client.close();
  rmSync(dir, { recursive: true, force: true });
});

const rows = () => db.select().from(creators).orderBy(creators.id).all();
const sources = () => rows().map((row) => row.source);

test("saves the creators in file order, named after their entry until they are resolved", () => {
  writeFileSync(file, 'creators:\n  - youtube: "@b"  # a comment\n  - youtube: UC1\n');
  seedCreators(db, file);
  expect(rows()).toMatchObject([
    { source: "@b", name: "@b", channelId: null },
    { source: "UC1", name: "UC1", channelId: null },
  ]);
});

test("saves an entry that is listed twice only once", () => {
  writeFileSync(file, 'creators:\n  - youtube: "@a"\n  - youtube: "@a"\n');
  seedCreators(db, file);
  expect(sources()).toEqual(["@a"]);
});

test("doesn't seed again after every creator was removed", () => {
  writeFileSync(file, 'creators:\n  - youtube: "@a"\n');
  seedCreators(db, file);
  db.delete(creators).run();
  seedCreators(db, file);
  expect(sources()).toEqual([]);
});

test("doesn't need the file once the database is seeded", () => {
  writeFileSync(file, 'creators:\n  - youtube: "@a"\n');
  seedCreators(db, file);
  rmSync(file);
  seedCreators(db, file);
  expect(sources()).toEqual(["@a"]);
});

test.each(["creators: []\n", "creators:\n"])("an empty list counts as seeded: %j", (yaml) => {
  writeFileSync(file, yaml);
  seedCreators(db, file);
  writeFileSync(file, 'creators:\n  - youtube: "@a"\n');
  seedCreators(db, file);
  expect(sources()).toEqual([]);
});

test.each([
  ["missing", null],
  ["empty", ""],
  ["not YAML", "creators: [\n"],
  ["without a list", "creators: someone\n"],
  ["with an unknown kind of entry", 'creators:\n  - youtube: "@a"\n  - vimeo: b\n'],
  ["with a blank entry", 'creators:\n  - youtube: " "\n'],
])("a file that is %s is an error that names it, and is tried again once fixed", (_, yaml) => {
  if (yaml !== null) writeFileSync(file, yaml);
  expect(() => seedCreators(db, file)).toThrow(file);
  expect(sources()).toEqual([]);

  writeFileSync(file, 'creators:\n  - youtube: "@fixed"\n');
  seedCreators(db, file);
  expect(sources()).toEqual(["@fixed"]);
});

test("several processes that first use a database at the same moment seed it once", async () => {
  writeFileSync(file, 'creators:\n  - youtube: "@a"\n  - youtube: "@b"\n');
  const path = join(dir, "shared.db");
  const script = `
    import { getDb } from "./src/lib/db/index.ts";
    while (Date.now() < Number(process.argv[1])) {}
    getDb().$client.close();`;
  const startAt = String(Date.now() + 1500);
  const args = ["--experimental-strip-types", "--input-type=module", "-e", script, startAt];
  const env = { ...process.env, DATABASE_PATH: path, CREATORS_FILE: file };
  await Promise.all(Array.from({ length: 6 }, () => promisify(execFile)(process.execPath, args, { env })));

  db.$client.close();
  db = openDatabase(path);
  expect(sources()).toEqual(["@a", "@b"]);
});
