import type { FeedItem } from "./feed-item.ts";

/** Where to watch the original of a feed item. Null for a pasted video, whose URL isn't stored yet. */
export function originalLink(item: FeedItem): { label: string; href: string } | null {
  if (item.kind === "embed") return null;
  const href = `https://www.youtube.com/watch?v=${item.videoId}`;
  if (item.kind !== "clip") return { label: "Watch on YouTube", href };
  const start = Math.floor(item.segments[0]?.start ?? 0);
  return { label: "Watch full video", href: `${href}&t=${start}s` };
}

/** YouTube's still image of the video. Null for a pasted video, whose image isn't stored yet. */
export function posterUrl(item: FeedItem): string | null {
  return item.kind === "embed" ? null : `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
}
