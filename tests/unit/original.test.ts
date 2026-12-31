import { describe, expect, test } from "vitest";
import type { FeedItem } from "@/lib/feed-item";
import { originalLink, posterUrl } from "@/lib/original";

const common = {
  videoId: "abc123DEF_-",
  videoTitle: "A video",
  publishedAt: 0,
  watched: false,
  creator: { id: 1, name: "Someone", avatarUrl: null },
};
const short: FeedItem = { ...common, kind: "short" };
const embed: FeedItem = { ...common, kind: "embed" };
const clipFrom = (...starts: number[]): FeedItem => ({
  ...common,
  kind: "clip",
  clipId: 1,
  title: "A clip",
  hook: null,
  segments: starts.map((start) => ({ start, end: start + 30 })),
});

describe("originalLink", () => {
  test("a Short opens on YouTube", () => {
    expect(originalLink(short)).toEqual({
      label: "Watch on YouTube",
      href: "https://www.youtube.com/watch?v=abc123DEF_-",
    });
  });

  test("a clip opens its full video at the first segment played, in whole seconds", () => {
    expect(originalLink(clipFrom(300.9, 100))).toEqual({
      label: "Watch full video",
      href: "https://www.youtube.com/watch?v=abc123DEF_-&t=300s",
    });
  });

  test("a clip without segments opens at the start", () => {
    expect(originalLink(clipFrom())?.href).toMatch(/&t=0s$/);
  });

  test("a pasted video has no link yet", () => {
    expect(originalLink(embed)).toBeNull();
  });
});

describe("posterUrl", () => {
  test("only YouTube videos have one", () => {
    expect(posterUrl(short)).toBe("https://i.ytimg.com/vi/abc123DEF_-/hqdefault.jpg");
    expect(posterUrl(clipFrom(5))).toBe("https://i.ytimg.com/vi/abc123DEF_-/hqdefault.jpg");
    expect(posterUrl(embed)).toBeNull();
  });
});
