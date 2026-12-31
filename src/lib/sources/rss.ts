// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import { parseChannelRef } from "./channel-ref.ts";
import { classifyVideo } from "./duration.ts";
import { isFixtureMode, rssFixture } from "./fixtures.ts";
import type { Channel, SourceVideo } from "./youtube.ts";

const FEED_URL = "https://www.youtube.com/feeds/videos.xml?channel_id=";
const TIMEOUT_MS = 10_000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export type Feed = {
  channel: Pick<Channel, "id" | "name" | "avatarUrl">;
  videos: SourceVideo[];
};

/**
 * Limited mode, for use without an API key: a channel and its latest videos, at most 15. The feed has
 * no avatar and no video lengths. Errors can be shown to the user.
 */
export async function readFeed(source: string): Promise<Feed> {
  const ref = parseChannelRef(source);
  if (!ref) throw new Error("Enter a YouTube channel ID or a channel URL that contains one");
  if ("handle" in ref) {
    throw new Error(`Can't look up ${ref.handle} in limited mode. Use its channel ID, or set YOUTUBE_API_KEY`);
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
  const response = isFixtureMode()
    ? rssFixture(channelId)
    : await fetch(FEED_URL + channelId, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 404) throw new Error(`YouTube has no feed for channel ${channelId}`);
  if (!response.ok) throw new Error(`YouTube's feed answered with status ${response.status}`);
  const xml = await response.text();
  if (!/<feed[\s>]/.test(xml)) throw unusable("the feed itself");
  return xml;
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
