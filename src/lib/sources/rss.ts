// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import { parseChannelRef } from "./channel-ref.ts";
import { classifyVideo } from "./duration.ts";
import { fetchText } from "./fetch-text.ts";
import { isFixtureMode, rssFixture } from "./fixtures.ts";
import type { Channel, SourceVideo } from "./youtube.ts";

const FEED_URL = "https://www.youtube.com/feeds/videos.xml?channel_id=";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export type Feed = {
  channel: Pick<Channel, "id" | "name" | "avatarUrl">;
  videos: SourceVideo[];
};

/** Whether there is no API key, so that the feeds have to do. Read at runtime, not when building. */
export function isLimitedMode(): boolean {
  return !process.env.YOUTUBE_API_KEY;
}

/**
 * For limited mode: a channel and its latest videos, at most 15. The feed has no avatar and no video
 * lengths. Errors can be shown to the user.
 */
export async function readFeed(source: string): Promise<Feed> {
  const ref = parseChannelRef(source);
  if (!ref) throw new Error("Enter a YouTube channel ID or a channel URL that contains one");
  if ("handle" in ref) {
    throw new Error(`Can't look up ${ref.handle} without an API key. Use its channel ID, or set YOUTUBE_API_KEY`);
  }
  const xml = await request(ref.id);
  // Everything before the first entry is about the channel itself.
  const [head = "", ...entries] = xml.split("<entry>");
  return {
    channel: { id: ref.id, name: required(head, "title"), avatarUrl: null },
    videos: entries.map(toSourceVideo),
  };
}

async function request(channelId: string): Promise<string> {
  const { ok, status, text } = isFixtureMode() ? rssFixture(channelId) : await fetchText(FEED_URL + channelId);
  if (status === 404) throw new Error(`YouTube has no feed for channel ${channelId}`);
  if (!ok) throw new Error(`YouTube's feed answered with status ${status}`);
  if (!/<feed[\s>]/.test(text)) throw unusable("the feed itself");
  return text;
}

function toSourceVideo(entry: string): SourceVideo {
  const publishedAt = Date.parse(required(entry, "published"));
  if (Number.isNaN(publishedAt)) throw unusable("<published>");
  return {
    id: required(entry, "yt:videoId"),
    title: required(entry, "title"),
    description: textOf(entry, "media:description") ?? "",
    durationSec: null,
    kind: classifyVideo(null),
    publishedAt,
  };
}

function required(xml: string, tag: string): string {
  const text = textOf(xml, tag);
  if (text === null) throw unusable(`<${tag}>`);
  return text;
}

/** The text of the first `tag`. Enough for this feed, where the tags read here have only text inside. */
function textOf(xml: string, tag: string): string | null {
  const text = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1];
  return text === undefined ? null : unescapeXml(text);
}

function unescapeXml(text: string): string {
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
    if (name) return ENTITIES[name] ?? whole;
    return String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal));
  });
}

function unusable(part: string): Error {
  return new Error(`YouTube gave an unusable feed (problem with ${part})`);
}
