import { and, eq } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { clips, creators, videos } from "./db/schema.ts";
import { encodeCursor, type FeedCursor, feedPage, fitsFeedMix, parseCursor } from "./feed.ts";
import type { FeedItem } from "./feed-item.ts";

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

/** One page of the feed, as it is now. */
export function loadFeed(db: Db, { cursor, creatorId, hideWatched }: FeedQuery): FeedResponse {
  const items = listItems(db, creatorId).filter((item) => !(hideWatched && item.watched));
  const { items: page, nextCursor } = feedPage(items, cursor);
  if (page.length === 0 && !cursor) {
    return { items: page, nextCursor: null, emptyReason: findEmptyReason(db, creatorId) };
  }
  return { items: page, nextCursor: nextCursor && encodeCursor(nextCursor) };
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
function toItem({ video, kind, creator, clip }: ReturnType<typeof selectRows>[number]) {
  if (kind !== "long") return { ...video, kind, creator } satisfies FeedItem;
  // The clip's `watched` replaces the video's.
  return clip && ({ ...video, ...clip, kind: "clip", creator } satisfies FeedItem);
}
