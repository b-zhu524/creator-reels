import { afterEach, beforeEach, expect, test, vi } from "vitest";

type FakeScript = { src: string; onerror: () => void; remove: () => void };

let scripts: FakeScript[];
let page: { YT?: unknown; onYouTubeIframeAPIReady?: () => void };
let loadYouTubeApi: typeof import("@/lib/youtube-api").loadYouTubeApi;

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
  ({ loadYouTubeApi } = await import("@/lib/youtube-api"));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("players share one script, and get the API once it is ready", async () => {
  const both = Promise.all([loadYouTubeApi(), loadYouTubeApi()]);
  expect(scripts.map(({ src }) => src)).toEqual(["https://www.youtube.com/iframe_api"]);

  page.YT = { Player: class {} };
  page.onYouTubeIframeAPIReady?.();
  expect(await both).toEqual([page.YT, page.YT]);
  await loadYouTubeApi();
  expect(scripts).toHaveLength(1);
});

test("a script that failed to load is tried again by the next player", async () => {
  const failed = loadYouTubeApi();
  scripts[0]?.onerror();
  await expect(failed).rejects.toThrow("YouTube's player could not be loaded");
  expect(scripts[0]?.remove).toHaveBeenCalled();

  const retried = loadYouTubeApi();
  expect(scripts).toHaveLength(2);
  page.YT = { Player: class {} };
  page.onYouTubeIframeAPIReady?.();
  expect(await retried).toBe(page.YT);
});
