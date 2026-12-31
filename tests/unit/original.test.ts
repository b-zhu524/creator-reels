import { describe, expect, test } from "vitest";
import type { FeedItem } from "@/lib/feed-item";
import { hasPlayer, instagramUrl, originalLink, posterUrl, tiktokPostId } from "@/lib/original";

const common = {
  videoId: "abc123DEF_-",
  videoTitle: "A video",
  publishedAt: 0,
  watched: false,
  creator: { id: 1, name: "Someone", avatarUrl: null },
};
const short: FeedItem = { ...common, kind: "short" };
const embed = (platform: string, urls: { originalUrl?: string; imageUrl?: string } = {}): FeedItem => ({
  ...common,
  videoId: `${platform}:123`,
  kind: "embed",
  originalUrl: null,
  imageUrl: null,
  ...urls,
});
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

  test.each([
    ["tiktok", "Watch on TikTok"],
    ["instagram", "Watch on Instagram"],
  ])("a pasted video opens on its own platform (%s)", (platform, label) => {
    const href = `https://fixture.invalid/${platform}`;
    expect(originalLink(embed(platform, { originalUrl: href }))).toEqual({ label, href });
  });

  test("a pasted video without a URL has no link", () => {
    expect(originalLink(embed("tiktok"))).toBeNull();
  });
});

test("only a pasted TikTok video has a TikTok ID", () => {
  expect(tiktokPostId(embed("tiktok"))).toBe("123");
  expect(tiktokPostId(embed("instagram"))).toBeNull();
  expect(tiktokPostId(short)).toBeNull();
});

test("only a pasted Instagram video that was saved with its URL has an Instagram URL", () => {
  const originalUrl = "https://www.instagram.com/reel/123/";
  expect(instagramUrl(embed("instagram", { originalUrl }))).toBe(originalUrl);
  expect(instagramUrl(embed("instagram"))).toBeNull();
  expect(instagramUrl(embed("tiktok", { originalUrl }))).toBeNull();
  expect(instagramUrl(short)).toBeNull();
});

test("every item but a pasted Instagram video has a player that the page controls", () => {
  expect([short, clipFrom(5), embed("tiktok")].map(hasPlayer)).toEqual([true, true, true]);
  expect(hasPlayer(embed("instagram", { originalUrl: "https://www.instagram.com/reel/123/" }))).toBe(false);
});

describe("posterUrl", () => {
  test("a YouTube video's is built from its ID", () => {
    expect(posterUrl(short)).toBe("https://i.ytimg.com/vi/abc123DEF_-/hqdefault.jpg");
    expect(posterUrl(clipFrom(5))).toBe("https://i.ytimg.com/vi/abc123DEF_-/hqdefault.jpg");
  });

  test("a pasted video has the one that was saved, if any", () => {
    const imageUrl = "https://fixture.invalid/thumb.jpg";
    expect(posterUrl(embed("instagram", { imageUrl }))).toBe(imageUrl);
    expect(posterUrl(embed("instagram"))).toBeNull();
  });
});
