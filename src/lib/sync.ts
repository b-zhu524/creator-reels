import { and, eq, gte, ne, sql } from "drizzle-orm";
// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import { type CondenseOptions, type CondenseResult, condenseQueue } from "./condense/queue.ts";
import type { Db } from "./db/index.ts";
import { clips, creators, videos } from "./db/schema.ts";
import { type Feed, isLimitedMode, readFeed } from "./sources/rss.ts";
import {
  findGone,
  listVideos,
  resolveChannel,
  type SourceVideo,
  type VideoList,
} from "./sources/youtube.ts";

type Creator = typeof creators.$inferSelect;

export type SyncResult = {
  /** How many creators were synced without an error. */
  synced: number;
  failed: { name: string; error: string }[];
};

export type SyncOptions = CondenseOptions & {
  /** Fetches only this creator's videos. Default: every creator's. */
  creatorId?: number;
};

/** A whole sync: fetches the creators' latest videos, then makes clips from the queued ones. */
export async function sync(
  db: Db,
  { creatorId, ...options }: SyncOptions = {},
): Promise<{ creators: SyncResult; clips: CondenseResult }> {
  return { creators: await syncCreators(db, creatorId), clips: await condenseQueue(db, options) };
}

/**
 * Fetches the latest videos of every creator, or of the one with this ID, and queues the long ones
 * for the condenser. A creator that fails gets a `lastError`; the rest go on.
 */
export async function syncCreators(db: Db, creatorId?: number): Promise<SyncResult> {
  const result: SyncResult = { synced: 0, failed: [] };
  const which = creatorId === undefined ? undefined : eq(creators.id, creatorId);
  for (const creator of db.select().from(creators).where(which).orderBy(creators.id).all()) {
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
    if (isLimitedMode()) {
      const feed = await readFeed(source);
      saveChannel(db, creator.id, feed.channel);
      saveVideos(db, creator.id, feed.videos);
    } else {
      const channel = await resolveChannel(source);
      // Saved first, so that the creator has a name even if listing the videos fails.
      saveChannel(db, creator.id, channel);
      const list = await listVideos(channel);
      saveVideos(db, creator.id, list.videos);
      await deleteGoneVideos(db, creator.id, list);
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
      deleteMisfitClips(tx, video);
    }
  });
}

/** Deletes the saved videos that `list` should have but doesn't, if YouTube can't find them either. */
async function deleteGoneVideos(db: Db, creatorId: number, list: VideoList): Promise<void> {
  const listed = new Set(list.videos.map(({ id }) => id));
  const missing = db
    .select({ id: videos.id })
    .from(videos)
    .where(
      and(
        eq(videos.creatorId, creatorId),
        gte(videos.publishedAt, list.since),
        // Pasted videos aren't from the channel's uploads.
        ne(videos.kind, "embed"),
      ),
    )
    .all()
    .flatMap(({ id }) => (listed.has(id) ? [] : id));
  // The list isn't proof enough: it leaves out unlisted videos, and may not be in order of publishing.
  for (const id of await findGone(missing)) db.delete(videos).where(eq(videos.id, id)).run();
}

/** What to change about a saved video's length. In limited mode it is unknown, so nothing changes. */
function lengthUpdate({ durationSec, kind }: SourceVideo) {
  if (durationSec === null) return {};
  // A long video that is done or failed is only queued again if its length has changed.
  const status = sql`case when ${videos.durationSec} = ${durationSec}
    then coalesce(${videos.condenseStatus}, 'queued') else 'queued' end`;
  return { durationSec, kind, condenseStatus: kind === "long" ? status : null };
}

/** Deletes the clips that end after their video does, or all of them if the video is a Short. */
function deleteMisfitClips(db: Pick<Db, "delete">, { id, durationSec, kind }: SourceVideo): void {
  if (durationSec === null) return;
  const endsTooLate = sql`exists (
    select 1 from json_each(${clips.segmentsJson}) where value ->> 'end' > ${durationSec})`;
  db.delete(clips)
    .where(and(eq(clips.videoId, id), kind === "long" ? endsTooLate : undefined))
    .run();
}
