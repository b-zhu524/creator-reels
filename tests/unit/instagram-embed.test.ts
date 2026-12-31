import { afterEach, beforeEach, expect, test, vi } from "vitest";

type FakeScript = { src: string; onload: () => void; onerror: () => void; remove: () => void };

let scripts: FakeScript[];
let page: { instgrm?: unknown };
let loadInstagramEmbeds: typeof import("@/lib/instagram-embed").loadInstagramEmbeds;

beforeEach(async () => {
  scripts = [];
  page = {};
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", {
    createElement: () => ({ remove: vi.fn() }),
    head: { append: (script: FakeScript) => scripts.push(script) },
  });
  // A fresh copy for each test, because the module remembers that it has loaded the script.
  vi.resetModules();
  ({ loadInstagramEmbeds } = await import("@/lib/instagram-embed"));
});

afterEach(() => vi.unstubAllGlobals());

const embeds = { process: () => {} };

test("all embeds share one script", async () => {
  const both = Promise.all([loadInstagramEmbeds(), loadInstagramEmbeds()]);
  expect(scripts.map(({ src }) => src)).toEqual(["https://www.instagram.com/embed.js"]);

  page.instgrm = { Embeds: embeds };
  scripts[0]?.onload();
  expect(await both).toEqual([embeds, embeds]);
  await loadInstagramEmbeds();
  expect(scripts).toHaveLength(1);
});

test("after a failure, the next call loads the script again", async () => {
  const first = loadInstagramEmbeds();
  scripts[0]?.onerror();
  await expect(first).rejects.toThrow("Instagram's embeds could not be loaded");
  expect(scripts[0]?.remove).toHaveBeenCalled();

  const second = loadInstagramEmbeds();
  expect(scripts).toHaveLength(2);
  page.instgrm = { Embeds: embeds };
  scripts[1]?.onload();
  expect(await second).toBe(embeds);
});

test("a script that brings nothing, for example from a blocker, is a failure", async () => {
  const loading = loadInstagramEmbeds();
  scripts[0]?.onload();
  await expect(loading).rejects.toThrow("Instagram's embeds could not be loaded");
});
