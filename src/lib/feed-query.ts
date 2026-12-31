import { and, eq } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { clips, creators, videos } from "./db/schema.ts";
import {
  encodeCursor,
  type FeedCursor,
  feedPage,
  fitsFeedMix,
  type LoadedFeed,
  newItems,
  parseCursor,
} from "./feed.ts";
import { type FeedItem, itemKey } from "./feed-item.ts";

/** Which items the feed holds. */
export type FeedFilter = {
  /** Null for every creator. */
  creatorId: number | null;
  hideWatched: boolean;
};

export type FeedQuery = FeedFilter & {
  /** Null for the first page. */
  cursor: FeedCursor | null;
};

/** What `GET /api/feed` answers. */
export type FeedResponse = {
  items: FeedItem[];
  /** The `cursor` parameter for the next page. Null on the last page. */
  nextCursor: string | null;
  /** Only on an empty first page, and only if one of these is why. */
  emptyReason?: EmptyReason;
};

/** The body of `POST /api/feed`. The cursor is a `nextCursor`, or null after the last page. */
export type NewItemsQuery = FeedFilter & Omit<LoadedFeed, "cursor"> & { cursor: string | null };

/** What `POST /api/feed` answers. The reason is for a feed that is still empty. */
export type NewItemsResponse = Pick<FeedResponse, "items" | "emptyReason">;

/** Every creator is muted, or no sync has been tried yet for those the feed is about. */
export type EmptyReason = "all-muted" | "never-synced";

/** Reads the parameters of `GET /api/feed`, or says which one is wrong. */
export function parseFeedQuery(params: URLSearchParams): FeedQuery | { error: string } {
  const cursorText = params.get("cursor");
  const cursor = cursorText === null ? null : parseCursor(cursorText);
  if (cursorText !== null && !cursor) return { error: "cursor must be a nextCursor from this feed" };

  const creator = params.get("creator");
  if (creator !== null && !/^\d+$/.test(creator)) return { error: "creator must be a creator's ID" };

  const hideWatched = params.get("hideWatched") ?? "0";
  if (!["0", "1"].includes(hideWatched)) return { error: "hideWatched must be 0 or 1" };

  return {
    cursor,
    creatorId: creator === null ? null : Number(creator),
    hideWatched: hideWatched === "1",
  };
}

/** Reads the body of `POST /api/feed`, or says what is wrong. It comes from the browser, so it can be anything. */
export function parseNewItemsQuery(body: unknown): (FeedFilter & LoadedFeed) | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "The body must be an object" };
  const { creatorId, hideWatched, cursor: cursorText, known, insertAt } = body as Record<string, unknown>;
  const cursor = typeof cursorText === "string" ? parseCursor(cursorText) : null;
  if (cursorText !== null && !cursor) return { error: "cursor must be a nextCursor from this feed" };
  if (creatorId !== null && !isCount(creatorId)) return { error: "creatorId must be a creator's ID" };
  if (typeof hideWatched !== "boolean") return { error: "hideWatched must be true or false" };
  if (!Array.isArray(known) || !known.every((key) => typeof key === "string")) {
    return { error: "known must be a list of item keys" };
  }
  if (!isCount(insertAt) || insertAt > known.length) {
    return { error: "insertAt must be a position in known" };
  }
  return { creatorId, hideWatched, cursor, known, insertAt };
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;

/** One page of the feed, as it is now. */
export function loadFeed(db: Db, { cursor, creatorId, hideWatched }: FeedQuery): FeedResponse {
  const items = listItems(db, creatorId).filter((item) => !(hideWatched && item.watched));
  const { items: page, nextCursor } = feedPage(items, cursor);
  if (page.length === 0 && !cursor) {
    return { items: page, nextCursor: null, emptyReason: findEmptyReason(db, creatorId) };
  }
  return { items: page, nextCursor: nextCursor && encodeCursor(nextCursor) };
}

/** Everything that was added to the feed since the browser loaded its part of it. */
export function loadNewItems(
  db: Db,
  { creatorId, hideWatched, ...loaded }: FeedFilter & LoadedFeed,
): NewItemsResponse {
  // Loaded items stay in, even if watched by now, because the order of the new ones depends on them.
  const isShown = (item: FeedItem) =>
    !(hideWatched && item.watched) || loaded.known.includes(itemKey(item));
  const items = newItems(listItems(db, creatorId).filter(isShown), loaded);
  const isEmpty = items.length === 0 && loaded.known.length === 0;
  return isEmpty ? { items, emptyReason: findEmptyReason(db, creatorId) } : { items };
}

function findEmptyReason(db: Db, creatorId: number | null): EmptyReason | undefined {
  const all = db
    .select({ id: creators.id, muted: creators.muted, lastSyncAt: creators.lastSyncAt })
    .from(creators)
    .all();
  if (all.length > 0 && all.every(({ muted }) => muted)) return "all-muted";
  const asked = all.filter(({ id, muted }) => !muted && (creatorId === null || id === creatorId));
  const isNeverSynced = asked.length > 0 && asked.every(({ lastSyncAt }) => lastSyncAt === null);
  return isNeverSynced ? "never-synced" : undefined;
}

/** Everything by creators who aren't muted that fits their feed mix, in no particular order. */
function listItems(db: Db, creatorId: number | null): FeedItem[] {
  return selectRows(db, creatorId).flatMap((row) => {
    const item = toItem(row);
    return item && fitsFeedMix(item.kind, row.feedMix) ? [item] : [];
  });
}

/** One row per clip, and one for each video without clips. */
function selectRows(db: Db, creatorId: number | null) {
  return db
    .select({
      video: {
        videoId: videos.id,
        videoTitle: videos.title,
        publishedAt: videos.publishedAt,
        watched: videos.watched,
      },
      kind: videos.kind,
      pasted: { originalUrl: videos.originalUrl, imageUrl: videos.thumbnailUrl },
      creator: { id: creators.id, name: creators.name, avatarUrl: creators.avatarUrl },
      feedMix: creators.feedMix,
      clip: {
        clipId: clips.id,
        title: clips.title,
        hook: clips.hook,
        segments: clips.segmentsJson,
        watched: clips.watched,
      },
    })
    .from(videos)
    .innerJoin(creators, eq(videos.creatorId, creators.id))
    .leftJoin(clips, and(eq(clips.videoId, videos.id), eq(videos.kind, "long")))
    .where(
      and(eq(creators.muted, false), creatorId === null ? undefined : eq(creators.id, creatorId)),
    )
    .all();
}

/** Null for a long video without clips, which has nothing to show. */
function toItem({ video, kind, pasted, creator, clip }: ReturnType<typeof selectRows>[number]) {
  if (kind === "embed") return { ...video, ...pasted, kind, creator } satisfies FeedItem;
  if (kind === "short") return { ...video, kind, creator } satisfies FeedItem;
  // The clip's `watched` replaces the video's.
  return clip && ({ ...video, ...clip, kind: "clip", creator } satisfies FeedItem);
}
