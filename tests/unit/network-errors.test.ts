import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readPost } from "@/lib/sources/oembed";
import { readFeed } from "@/lib/sources/rss";
import { resolveChannel } from "@/lib/sources/youtube";

const KEY = "secret-key";
const CHANNEL_ID = "UCdddddddddddddddddddd04";

const UNREACHABLE = "Couldn't reach YouTube. Check the internet connection, then try again";
const TOO_SLOW = "YouTube took too long to answer. Try again later";

const timeout = () => new DOMException("The operation was aborted due to timeout", "TimeoutError");

/** An answer that starts well, but fails before all of it has arrived. */
function brokenOff(error: Error): Response {
  const body = new ReadableStream({
    start: (controller) => controller.enqueue(new TextEncoder().encode("{")),
    pull: (controller) => controller.error(error),
  });
  return new Response(body);
}

beforeEach(() => {
  vi.stubEnv("SOURCES_MODE", "");
  vi.stubEnv("YOUTUBE_API_KEY", KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each([
  ["the API", resolveChannel],
  ["the feed", readFeed],
])("a request to %s", (_, read) => {
  test.each<[string, (url: string) => Promise<Response>, string]>([
    ["can't connect", (url) => Promise.reject(new TypeError(`fetch failed: ${url}`)), UNREACHABLE],
    ["gets no answer in time", () => Promise.reject(timeout()), TOO_SLOW],
    ["loses the connection halfway", async () => brokenOff(new TypeError("terminated")), UNREACHABLE],
    ["gets only part of the answer in time", async () => brokenOff(timeout()), TOO_SLOW],
  ])("that %s says so, without the URL", async (_, answer, message) => {
    vi.stubGlobal("fetch", (url: URL | string) => answer(String(url)));
    await expect(read(CHANNEL_ID)).rejects.toThrow(new Error(message));
  });
});

test.each([
  ["TikTok", "https://www.tiktok.com/@some.one/video/7000000000000000001"],
  ["Instagram", "https://www.instagram.com/reel/Abc_-1/"],
])("a request to %s that fails names %s, not YouTube", async (platform, postUrl) => {
  vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", KEY);
  vi.stubGlobal("fetch", (url: URL | string) => Promise.reject(new TypeError(`fetch failed: ${url}`)));
  await expect(readPost(postUrl)).rejects.toThrow(new Error(UNREACHABLE.replace("YouTube", platform)));
  vi.stubGlobal("fetch", () => Promise.reject(timeout()));
  await expect(readPost(postUrl)).rejects.toThrow(new Error(TOO_SLOW.replace("YouTube", platform)));
});
