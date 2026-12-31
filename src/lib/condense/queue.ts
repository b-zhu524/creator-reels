import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import type { Db } from "../db/index.ts";
import { clips, videos } from "../db/schema.ts";
import { parseChapters } from "./signals.ts";
import { currentStrategy } from "./strategies/index.ts";
import type { ClipStrategy, Reel, VideoSignals } from "./types.ts";
import { validateReels } from "./validate.ts";

type Video = typeof videos.$inferSelect;

const DEFAULT_MAX_VIDEOS = 20;
const MAX_REELS = 3;

export type CondenseOptions = {
  /** Also replaces clips that are current, and tries failed videos again. */
  force?: boolean;
  /** Default: the one `CLIP_STRATEGY` names. */
  strategy?: ClipStrategy;
};

/** How many videos got clips, and how many the strategy couldn't make any for. */
export type CondenseResult = { condensed: number; failed: number };

/**
 * Makes clips for the newest queued videos, up to `CONDENSE_MAX_VIDEOS_PER_SYNC`. Videos whose
 * clips are out of date are queued first, and keep those clips until they get new ones.
 */
export async function condenseQueue(
  db: Db,
  { force = false, strategy = currentStrategy() }: CondenseOptions = {},
): Promise<CondenseResult> {
  // Without a strategy, videos that are done would only turn into failed ones.
  if (strategy) requeue(db, strategy, force);
  const queued = db
    .select()
    .from(videos)
    .where(eq(videos.condenseStatus, "queued"))
    .orderBy(desc(videos.publishedAt), videos.id)
    .limit(maxVideos())
    .all();

  const result: CondenseResult = { condensed: 0, failed: 0 };
  for (const video of queued) {
    const outcome = await condense(db, strategy, video);
    if (outcome !== "gone") result[outcome]++;
  }
  return result;
}

/** "gone" means the user removed the creator while this ran, which isn't a failure. */
async function condense(
  db: Db,
  strategy: ClipStrategy | undefined,
  video: Video,
): Promise<keyof CondenseResult | "gone"> {
  try {
    const reels = strategy ? await generateReels(strategy, video) : [];
    if (reels.length > 0) return replaceClips(db, video.id, reels) ? "condensed" : "gone";
  } catch {
    // The strategy threw, or returned something that can't be saved.
  }
  return setStatus(db, video.id, "failed") ? "failed" : "gone";
}

/** Puts videos back in the queue: all long ones with `force`, otherwise those with outdated clips. */
function requeue(db: Db, { name, version }: ClipStrategy, force: boolean): void {
  const outdated = db
    .select({ id: clips.videoId })
    .from(clips)
    .where(or(ne(clips.strategy, name), ne(clips.strategyVersion, version)));
  db.update(videos)
    .set({ condenseStatus: "queued" })
    .where(
      force
        ? eq(videos.kind, "long")
        : and(eq(videos.condenseStatus, "done"), inArray(videos.id, outdated)),
    )
    .run();
}

function maxVideos(): number {
  const value = process.env.CONDENSE_MAX_VIDEOS_PER_SYNC ?? "";
  return /^\d+$/.test(value) ? Number(value) : DEFAULT_MAX_VIDEOS;
}

/** The strategy's valid reels for a video, labelled with its own name and version. */
async function generateReels(strategy: ClipStrategy, video: Video): Promise<Reel[]> {
  const signals = toSignals(video);
  const reels = await strategy.generate(signals, { maxReels: MAX_REELS });
  return validateReels(reels, signals.durationSec)
    .slice(0, MAX_REELS)
    .map((reel) => ({ ...reel, strategy: strategy.name, strategyVersion: strategy.version }));
}

function toSignals({ id, title, description, durationSec }: Video): VideoSignals {
  return {
    videoId: id,
    title,
    description,
    // Only videos of a known length are queued.
    durationSec: durationSec ?? 0,
    chapters: parseChapters(description),
  };
}

/** Swaps a video's clips for new ones, all or nothing. False if the video is gone. */
function replaceClips(db: Db, videoId: string, reels: Reel[]): boolean {
  return db.transaction((tx) => {
    if (!setStatus(tx, videoId, "done")) return false;
    tx.delete(clips).where(eq(clips.videoId, videoId)).run();
    for (const { title, hook, segments, strategy, strategyVersion, confidence } of reels) {
      const reel = { title, hook, strategy, strategyVersion, confidence };
      tx.insert(clips).values({ ...reel, videoId, segmentsJson: segments }).run();
    }
    return true;
  });
}

/** False if the video is gone. */
function setStatus(db: Pick<Db, "update">, videoId: string, condenseStatus: "done" | "failed"): boolean {
  const { changes } = db.update(videos).set({ condenseStatus }).where(eq(videos.id, videoId)).run();
  return changes > 0;
}
