import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { TextAnswer } from "./fetch-text.ts";

type ChannelList = { items: { id: string }[] };

/** With `SOURCES_MODE=fixture`, sources read `tests/fixtures/` and never use the network. */
export function isFixtureMode(): boolean {
  return process.env.SOURCES_MODE === "fixture";
}

/** Answers a YouTube Data API request the way the API would, errors included. */
export function youtubeFixture(resource: string, params: Record<string, string>): unknown {
  switch (resource) {
    case "channels":
      return findChannel(readJson("youtube/channels.json"), params);
    case "playlistItems":
      return readJson<Record<string, unknown>>("youtube/playlist-items.json")[params.playlistId ?? ""];
    case "videos": {
      const videos = readJson<Record<string, unknown>>("youtube/videos.json");
      return { items: (params.id ?? "").split(",").flatMap((id) => videos[id] ?? []) };
    }
    default:
      throw new Error(`There are no fixtures for "${resource}"`);
  }
}

/** Answers a request for a channel's RSS feed. Like YouTube, it gives a 404 if there is none. */
export function rssFixture(channelId: string): TextAnswer {
  const path = fixturePath(`rss/${channelId}.xml`);
  if (!existsSync(path)) return { ok: false, status: 404, text: "" };
  return { ok: true, status: 200, text: readFileSync(path, "utf8") };
}

/** Answers an oEmbed request for a post. It gives a 404 if there is no fixture for its URL. */
export function oembedFixture(platform: "TikTok" | "Instagram", url: string): TextAnswer {
  const post = readJson<Record<string, unknown>>(`oembed/${platform.toLowerCase()}.json`)[url];
  if (!post) return { ok: false, status: 404, text: "" };
  return { ok: true, status: 200, text: JSON.stringify(post) };
}

function findChannel(channels: Record<string, ChannelList>, params: Record<string, string>): ChannelList {
  // YouTube ignores upper and lower case in handles.
  const handle = params.forHandle?.toLowerCase();
  const found = Object.entries(channels).find(([key, { items }]) =>
    handle ? key.toLowerCase() === handle : items.some(({ id }) => id === params.id),
  );
  return found?.[1] ?? { items: [] };
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(fixturePath(file), "utf8")) as T;
}

function fixturePath(file: string): string {
  return join(process.cwd(), "tests/fixtures", file);
}
