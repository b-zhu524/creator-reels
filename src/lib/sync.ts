import { and, eq, ne, sql } from "drizzle-orm";
// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import { type CondenseOptions, type CondenseResult, condenseQueue } from "./condense/queue.ts";
import type { Db } from "./db/index.ts";
import { creators, videos } from "./db/schema.ts";
import { type Feed, readFeed } from "./sources/rss.ts";
import { listVideos, resolveChannel, type SourceVideo } from "./sources/youtube.ts";

type Creator = typeof creators.$inferSelect;

export type SyncResult = {
  /** How many creators were synced without an error. */
  synced: number;
  failed: { name: string; error: string }[];
};

/** A whole sync: fetches every creator's latest videos, then makes clips from the queued ones. */
export async function sync(
  db: Db,
  options?: CondenseOptions,
): Promise<{ creators: SyncResult; clips: CondenseResult }> {
  return { creators: await syncCreators(db), clips: await condenseQueue(db, options) };
}

/**
 * Fetches every creator's latest videos, and queues the long ones for the condenser. A creator that
 * fails gets a `lastError`; the rest go on.
 */
export async function syncCreators(db: Db): Promise<SyncResult> {
  const result: SyncResult = { synced: 0, failed: [] };
  for (const creator of db.select().from(creators).orderBy(creators.id).all()) {
    const error = await syncCreator(db, creator);
    const saved = db
      .update(creators)
      .set({ lastSyncAt: Date.now(), lastError: error })
      .where(eq(creators.id, creator.id))
      .returning({ name: creators.name })
      .get();
    // The user can remove a creator while their videos are being fetched. That isn't a failure.
    if (!saved) continue;
    if (error === null) result.synced++;
    else result.failed.push({ name: saved.name, error });
  }
  return result;
}

/** Returns what went wrong, or null. */
async function syncCreator(db: Db, creator: Creator): Promise<string | null> {
  // Unlike a handle, the ID never changes, and limited mode can use it too.
  const source = creator.channelId ?? creator.source;
  try {
    if (process.env.YOUTUBE_API_KEY) {
      const channel = await resolveChannel(source);
      // Saved first, so that the creator has a name even if listing the videos fails.
      saveChannel(db, creator.id, channel);
      saveVideos(db, creator.id, await listVideos(channel));
    } else {
      const feed = await readFeed(source);
      saveChannel(db, creator.id, feed.channel);
      saveVideos(db, creator.id, feed.videos);
    }
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function saveChannel(db: Db, creatorId: number, { id, name, avatarUrl }: Feed["channel"]): void {
  const twin = db
    .select({ name: creators.name })
    .from(creators)
    .where(and(eq(creators.channelId, id), ne(creators.id, creatorId)))
    .get();
  if (twin) throw new Error(`This channel is already in the list as ${twin.name}`);
  db.update(creators)
    // Limited mode has no avatar. Undefined leaves the saved one alone.
    .set({ channelId: id, name, avatarUrl: avatarUrl ?? undefined })
    .where(eq(creators.id, creatorId))
    .run();
}

function saveVideos(db: Db, creatorId: number, found: SourceVideo[]): void {
  db.transaction((tx) => {
    for (const video of found) {
      const { title, description, publishedAt } = video;
      const text = { title, description, publishedAt };
      tx.insert(videos)
        .values({ ...video, creatorId, condenseStatus: video.kind === "long" ? "queued" : null })
        // Updates the row in place, which keeps "watched".
        .onConflictDoUpdate({ target: videos.id, set: { ...text, ...lengthUpdate(video) } })
        .run();
    }
  });
}

/** What to change about a saved video's length. In limited mode it is unknown, so nothing changes. */
function lengthUpdate({ durationSec, kind }: SourceVideo) {
  if (durationSec === null) return {};
  // Only queues a long video that has no status yet, not one that is already done or failed.
  const condenseStatus = kind === "long" ? sql`coalesce(${videos.condenseStatus}, 'queued')` : null;
  return { durationSec, kind, condenseStatus };
}
