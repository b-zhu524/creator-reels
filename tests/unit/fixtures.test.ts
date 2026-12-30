import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import instagram from "../fixtures/oembed/instagram.json";
import tiktok from "../fixtures/oembed/tiktok.json";
import condenseSignals from "../fixtures/condense/signals.json";
import channelsJson from "../fixtures/youtube/channels.json";
import playlistItemsJson from "../fixtures/youtube/playlist-items.json";
import videosJson from "../fixtures/youtube/videos.json";

type ChannelResponse = {
  items: { id: string; contentDetails: { relatedPlaylists: { uploads: string } } }[];
};
type PlaylistResponse = {
  items?: { snippet: { channelId: string }; contentDetails: { videoId: string } }[];
  error?: { code: number; errors: { reason: string }[] };
};

const channels: Record<string, ChannelResponse> = channelsJson;
const playlists: Record<string, PlaylistResponse> = playlistItemsJson;
const videos = Object.entries(videosJson);

const rssDir = fileURLToPath(new URL("../fixtures/rss/", import.meta.url));
const feeds = readdirSync(rssDir).map((file) => {
  const xml = readFileSync(`${rssDir}${file}`, "utf8");
  return {
    file,
    channelIds: [...xml.matchAll(/<yt:channelId>(.*?)<\/yt:channelId>/g)].map((m) => m[1]),
    videoIds: [...xml.matchAll(/<yt:videoId>(.*?)<\/yt:videoId>/g)].map((m) => m[1]),
  };
});

const resolvedChannels = Object.values(channels).flatMap((response) => response.items);
const channelIds = resolvedChannels.map((channel) => channel.id);

describe("YouTube API fixtures", () => {
  test("channel IDs look real, are unique, and have a matching uploads playlist", () => {
    expect(new Set(channelIds).size).toBe(channelIds.length);
    for (const { id, contentDetails } of resolvedChannels) {
      expect(id).toMatch(/^UC[\w-]{22}$/);
      expect(contentDetails.relatedPlaylists.uploads).toBe(id.replace(/^UC/, "UU"));
      expect(playlists).toHaveProperty(contentDetails.relatedPlaylists.uploads);
    }
  });

  test("every video is listed once, under its own channel", () => {
    const listed = Object.values(playlists)
      .flatMap((playlist) => playlist.items ?? [])
      .map((item) => [item.contentDetails.videoId, item.snippet.channelId]);
    const expected = videos.map(([id, video]) => [id, video.snippet.channelId]);
    expect(listed.sort()).toEqual(expected.sort());
  });

  test("has 3 shorts, 2 long videos with chapters and 1 without", () => {
    const kinds = videos.map(([id, { id: ownId, contentDetails, snippet }]) => {
      expect(ownId).toBe(id);
      expect(id).toMatch(/^[\w-]{11}$/);
      const [, minutes, seconds] = contentDetails.duration.match(/^PT(\d+)M(\d+)S$/) ?? [];
      if (Number(minutes) * 60 + Number(seconds) <= 180) return "short";
      return /^0:00 /.test(snippet.description) ? "chapters" : "no-chapters";
    });
    expect(kinds.sort()).toEqual(
      ["chapters", "chapters", "no-chapters", "short", "short", "short"],
    );
  });

  test("covers an unknown handle and a channel that resolves but fails to sync", () => {
    expect(channels["@this-channel-does-not-exist-404"]?.items).toEqual([]);

    const failing = channels["@failingchannel"]?.items[0];
    const uploads = failing?.contentDetails.relatedPlaylists.uploads ?? "";
    expect(playlists[uploads]?.error?.code).toBe(404);
    expect(playlists[uploads]?.error?.errors[0]?.reason).toBe("playlistNotFound");
    expect(feeds.map((feed) => feed.file)).not.toContain(`${failing?.id}.xml`);
  });
});

describe("RSS fixtures", () => {
  test("each feed is named after a known channel and only holds its videos", () => {
    expect(feeds).toHaveLength(2);
    for (const feed of feeds) {
      const [channelId, ...entryChannelIds] = feed.channelIds;
      expect(channelIds).toContain(channelId);
      expect(feed.file).toBe(`${channelId}.xml`);
      expect(new Set(entryChannelIds)).toEqual(new Set([channelId]));
    }
  });

  test("cover a full 15-video feed and a shorter one", () => {
    expect(feeds.map((feed) => feed.videoIds.length).sort((a, b) => a - b)).toEqual([3, 15]);
  });
});

test("no video ID is reused across fixture sets", () => {
  const ids = [
    ...videos.map(([id]) => id),
    ...feeds.flatMap((feed) => feed.videoIds),
    ...Object.keys(condenseSignals).filter((key) => key.startsWith("vid")),
  ];
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
});

test("oEmbed fixtures are keyed by post URL and carry what the feed card needs", () => {
  for (const [provider, fixture] of [["TikTok", tiktok], ["Instagram", instagram]] as const) {
    for (const [url, embed] of Object.entries(fixture)) {
      expect(new URL(url).hostname).toContain(provider.toLowerCase());
      expect(embed.provider_name).toBe(provider);
      expect(embed.html).toContain(url);
      expect(embed.title && embed.author_name && embed.thumbnail_url).toBeTruthy();
    }
  }
});
