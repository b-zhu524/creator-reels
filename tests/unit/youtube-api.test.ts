import { afterEach, beforeEach, expect, test, vi } from "vitest";

type FakeScript = { src: string; onerror: () => void; remove: () => void };

let scripts: FakeScript[];
let page: { YT?: unknown; onYouTubeIframeAPIReady?: () => void };
let api: typeof import("@/lib/youtube-api");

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
  api = await import("@/lib/youtube-api");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** What YouTube's script does once it has loaded everything. */
function getReady() {
  page.YT = { Player: class {} };
  page.onYouTubeIframeAPIReady?.();
}

async function waitForTimeout() {
  vi.useFakeTimers();
  const failed = expect(api.loadYouTubeApi()).rejects.toThrow("YouTube's player could not be loaded");
  await vi.advanceTimersByTimeAsync(api.LOAD_TIMEOUT_MS);
  await failed;
}

test("players share one script, and get the API once it is ready", async () => {
  const both = Promise.all([api.loadYouTubeApi(), api.loadYouTubeApi()]);
  expect(scripts.map(({ src }) => src)).toEqual(["https://www.youtube.com/iframe_api"]);
  expect(api.loadedYouTubeApi()).toBeNull();

  getReady();
  expect(await both).toEqual([page.YT, page.YT]);
  expect(api.loadedYouTubeApi()).toBe(page.YT);
  await api.loadYouTubeApi();
  expect(scripts).toHaveLength(1);
});

test("a script that failed to load is tried again by the next player", async () => {
  const failed = api.loadYouTubeApi();
  scripts[0]?.onerror();
  await expect(failed).rejects.toThrow("YouTube's player could not be loaded");
  expect(scripts[0]?.remove).toHaveBeenCalled();

  const retried = api.loadYouTubeApi();
  expect(scripts).toHaveLength(2);
  getReady();
  expect(await retried).toBe(page.YT);
});

test("a script that doesn't get ready counts as failed, and the next try starts it over", async () => {
  await waitForTimeout();
  // With this still there, YouTube's script would do nothing.
  page.YT = { loading: 1 };

  const retried = api.loadYouTubeApi();
  expect(page.YT).toBeUndefined();
  expect(scripts).toHaveLength(2);
  expect(scripts[1]?.src, "not the address of a request that may still hang").not.toBe(scripts[0]?.src);
  getReady();
  expect(await retried).toBe(page.YT);
});

test("a script that got ready too late is used by the next try", async () => {
  await waitForTimeout();
  getReady();

  expect(await api.loadYouTubeApi()).toBe(page.YT);
  expect(scripts).toHaveLength(1);
});
