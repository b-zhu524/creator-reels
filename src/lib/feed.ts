import type { Segment } from "./condense/types.ts";
import type { FeedMix } from "./creators.ts";

type Common = {
  videoId: string;
  videoTitle: string;
  /** Unix time in milliseconds. A clip is as old as its video. */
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

/** One screen of the feed: a whole Short, a clip from a long video, or a pasted video. */
export type FeedItem = Common & ({ kind: "short" | "embed" } | Clip);

/** Where an item belongs from newest to oldest: publish time, video ID, clip ID (0 without one). */
type Position = [publishedAt: number, videoId: string, clipId: number];

/** What the user has been shown so far. It says so without counting, because items can disappear. */
export type FeedCursor = {
  /** The creator and video of the last two items, oldest first. */
  last: [creatorId: number, videoId: string][];
  /** The oldest position shown, by creator ID. */
  reached: Record<string, Position>;
  /** The keys of items newer than that which are still to come. */
  passedOver: string[];
};

export type FeedPage = {
  items: FeedItem[];
  /** Null on the last page. */
  nextCursor: FeedCursor | null;
};

const PAGE_SIZE = 10;

/** Identifies an item among all others. */
export function itemKey(item: FeedItem): string {
  return item.kind === "clip" ? `clip:${item.clipId}` : `video:${item.videoId}`;
}

/** Pasted videos are neither Shorts nor clips. Someone chose each one, so they always fit. */
export function fitsFeedMix(kind: FeedItem["kind"], mix: FeedMix): boolean {
  if (kind === "embed" || mix === "both") return true;
  return (kind === "clip") === (mix === "clips");
}

/**
 * The items that follow the cursor, or the first ones without a cursor. `items` is everything that
 * may be in the feed now, in any order. Items may have come or gone since the last page: nothing is
 * shown twice, and what is still to come isn't skipped.
 */
export function feedPage(
  items: FeedItem[],
  cursor: FeedCursor | null,
  size = PAGE_SIZE,
): FeedPage {
  const left = items
    .filter((item) => !cursor || isStillToCome(item, cursor))
    .sort((a, b) => comparePositions(positionOf(a), positionOf(b)));
  const last = [...(cursor?.last ?? [])];
  const page: FeedItem[] = [];
  while (page.length < size && left.length > 0) {
    const item = left.splice(nextIndex(left, last), 1)[0]!;
    page.push(item);
    last.push([item.creator.id, item.videoId]);
  }
  if (left.length === 0) return { items: page, nextCursor: null };

  const reached = { ...cursor?.reached };
  for (const item of page) {
    const position = positionOf(item);
    const before = reached[item.creator.id];
    if (!before || comparePositions(position, before) > 0) reached[item.creator.id] = position;
  }
  const passedOver = left.filter((item) => !isPastReached(item, reached)).map(itemKey);
  return { items: page, nextCursor: { last: last.slice(-2), reached, passedOver } };
}

/**
 * The newest item that isn't by the creator of the last two or from the last one's video. If there
 * is none, the newest from another video, and otherwise the newest. `left` is newest first.
 */
function nextIndex(left: FeedItem[], last: FeedCursor["last"]): number {
  const [secondLast, previous] = [last.at(-2), last.at(-1)];
  const tiredOf = secondLast?.[0] === previous?.[0] ? previous?.[0] : undefined;
  const isFromAnotherVideo = (item: FeedItem) => item.videoId !== previous?.[1];
  const best = left.findIndex((item) => isFromAnotherVideo(item) && item.creator.id !== tiredOf);
  return best >= 0 ? best : Math.max(left.findIndex(isFromAnotherVideo), 0);
}

function isStillToCome(item: FeedItem, { reached, passedOver }: FeedCursor): boolean {
  return isPastReached(item, reached) || passedOver.includes(itemKey(item));
}

/** Whether the item is older than everything shown by its creator. */
function isPastReached(item: FeedItem, reached: FeedCursor["reached"]): boolean {
  const position = reached[item.creator.id];
  return !position || comparePositions(positionOf(item), position) > 0;
}

function positionOf(item: FeedItem): Position {
  return [item.publishedAt, item.videoId, item.kind === "clip" ? item.clipId : 0];
}

/** Newest first. Clips of one video keep the order they were saved in. */
function comparePositions([timeA, videoA, clipA]: Position, [timeB, videoB, clipB]: Position) {
  if (timeA !== timeB) return timeB - timeA;
  if (videoA !== videoB) return videoA < videoB ? -1 : 1;
  return clipA - clipB;
}

/** The cursor as text that is safe in a URL. */
export function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/** Null if the text isn't a cursor. It comes from the browser, so it can be anything. */
export function parseCursor(text: string): FeedCursor | null {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(text, "base64url").toString());
  } catch {
    return null;
  }
  return isCursor(value) ? value : null;
}

function isCursor(value: unknown): value is FeedCursor {
  if (!isObject(value)) return false;
  const { last, reached, passedOver } = value;
  return (
    Array.isArray(last) &&
    last.every((entry) => isTuple(entry, ["number", "string"])) &&
    isObject(reached) &&
    Object.values(reached).every((entry) => isTuple(entry, ["number", "string", "number"])) &&
    Array.isArray(passedOver) &&
    passedOver.every((key) => typeof key === "string")
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTuple(value: unknown, types: string[]): boolean {
  return (
    Array.isArray(value) &&
    value.length === types.length &&
    types.every((type, index) => typeof value[index] === type)
  );
}
