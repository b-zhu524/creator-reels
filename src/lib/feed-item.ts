// Apart from `feed.ts`, because the browser needs this but not the code for cursors.
import type { Segment } from "./condense/types.ts";

type Common = {
  videoId: string;
  videoTitle: string;
  /** Unix time in milliseconds. A clip is as old as its video. For a pasted video, when it was added. */
  publishedAt: number;
  watched: boolean;
  creator: { id: number; name: string; avatarUrl: string | null };
};

type Clip = {
  kind: "clip";
  clipId: number;
  title: string;
  hook: string | null;
  /** In play order. */
  segments: Segment[];
};

type Pasted = {
  kind: "embed";
  originalUrl: string | null;
  imageUrl: string | null;
};

/** One screen of the feed: a whole Short, a clip from a long video, or a pasted video. */
export type FeedItem = Common & ({ kind: "short" } | Pasted | Clip);

/** Identifies an item among all others. */
export function itemKey(item: FeedItem): string {
  return item.kind === "clip" ? `clip:${item.clipId}` : `video:${item.videoId}`;
}

/** Whether both are clips of the same video, so that the item can go on with the player on screen. */
export function sharesPlayer(item: FeedItem, onScreen: FeedItem | undefined): boolean {
  if (item.kind !== "clip" || onScreen?.kind !== "clip") return false;
  return item.videoId === onScreen.videoId && item.clipId !== onScreen.clipId;
}
