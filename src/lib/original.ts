import type { FeedItem } from "./feed-item.ts";

const TIKTOK = "tiktok:";
const INSTAGRAM = "instagram:";

/** TikTok's own ID of a pasted video. Null for any other item. */
export function tiktokPostId(item: FeedItem): string | null {
  if (item.kind !== "embed" || !item.videoId.startsWith(TIKTOK)) return null;
  return item.videoId.slice(TIKTOK.length);
}

/** The URL of a pasted Instagram video. Null for any other item, and for one that was saved without its URL. */
export function instagramUrl(item: FeedItem): string | null {
  return item.kind === "embed" && item.videoId.startsWith(INSTAGRAM) ? item.originalUrl : null;
}

/** Whether the page can play and pause this item. Instagram's embed can only be used by hand. */
export function hasPlayer(item: FeedItem): boolean {
  return item.kind !== "embed" || tiktokPostId(item) !== null;
}

/** Where to watch the original of a feed item. Null for a pasted video that was saved without its URL. */
export function originalLink(item: FeedItem): { label: string; href: string } | null {
  if (item.kind === "embed") {
    const platform = tiktokPostId(item) === null ? "Instagram" : "TikTok";
    return item.originalUrl === null ? null : { label: `Watch on ${platform}`, href: item.originalUrl };
  }
  const href = `https://www.youtube.com/watch?v=${item.videoId}`;
  if (item.kind !== "clip") return { label: "Watch on YouTube", href };
  const start = Math.floor(item.segments[0]?.start ?? 0);
  return { label: "Watch full video", href: `${href}&t=${start}s` };
}

/** The still image of the video. Null for a pasted video whose platform gave none. */
export function posterUrl(item: FeedItem): string | null {
  return item.kind === "embed" ? item.imageUrl : `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
}
