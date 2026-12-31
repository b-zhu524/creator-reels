import { and, desc, eq, inArray, isNull, ne, or, type SQL } from "drizzle-orm";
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
  /** Also replaces clips that are current, and tries every failed video again. */
  force?: boolean;
  /** Default: the one `CLIP_STRATEGY` names. */
  strategy?: ClipStrategy;
};

/** How many videos got clips, and how many the strategy couldn't make any for. */
export type CondenseResult = { condensed: number; failed: number };

/**
 * Makes clips for the newest queued videos, up to `CONDENSE_MAX_VIDEOS_PER_SYNC`. Videos whose
 * clips are out of date are queued first, and keep those clips until they get new ones. So are
 * videos that failed, once the strategy or its version has changed.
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
    const reels = strategy ? await generateReels(strategy, toSignals(video)) : [];
    if (reels.length > 0) return replaceClips(db, video.id, reels) ? "condensed" : "gone";
  } catch {
    // The strategy threw, or returned something that can't be saved.
  }
  const failure = {
    condenseStatus: "failed",
    failedStrategy: strategy?.name ?? null,
    failedStrategyVersion: strategy?.version ?? null,
  } as const;
  return updateVideo(db, video.id, failure) ? "failed" : "gone";
}

/**
 * Puts videos back in the queue: all long ones with `force`, otherwise those with outdated clips
 * and those that failed with another strategy or version.
 */
function requeue(db: Db, { name, version }: ClipStrategy, force: boolean): void {
  const queue = (which: SQL | undefined) =>
    db.update(videos).set({ condenseStatus: "queued" }).where(which).run();
  if (force) {
    queue(eq(videos.kind, "long"));
    return;
  }

  const failedWithAnother = and(
    eq(videos.condenseStatus, "failed"),
    or(
      isNull(videos.failedStrategy),
      ne(videos.failedStrategy, name),
      ne(videos.failedStrategyVersion, version),
    ),
  );
  const clipsWhere = (which: SQL | undefined) =>
    db.select({ id: clips.videoId }).from(clips).where(which);
  const current = clipsWhere(and(eq(clips.strategy, name), eq(clips.strategyVersion, version)));
  const outdated = clipsWhere(or(ne(clips.strategy, name), ne(clips.strategyVersion, version)));

  // A video keeps its clips when it fails. After going back to the strategy that made them, they
  // are current again, and new ones would only lose their "watched".
  db.update(videos)
    .set({ condenseStatus: "done" })
    .where(and(failedWithAnother, inArray(videos.id, current)))
    .run();
  queue(or(failedWithAnother, and(eq(videos.condenseStatus, "done"), inArray(videos.id, outdated))));
}

function maxVideos(): number {
  const value = process.env.CONDENSE_MAX_VIDEOS_PER_SYNC ?? "";
  return /^\d+$/.test(value) ? Number(value) : DEFAULT_MAX_VIDEOS;
}

/** The strategy's valid reels for a video, labelled with its own name and version. */
export async function generateReels(strategy: ClipStrategy, signals: VideoSignals): Promise<Reel[]> {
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
    if (!updateVideo(tx, videoId, { condenseStatus: "done" })) return false;
    tx.delete(clips).where(eq(clips.videoId, videoId)).run();
    for (const { title, hook, segments, strategy, strategyVersion, confidence } of reels) {
      const reel = { title, hook, strategy, strategyVersion, confidence };
      tx.insert(clips).values({ ...reel, videoId, segmentsJson: segments }).run();
    }
    return true;
  });
}

/** False if the video is gone. */
function updateVideo(db: Pick<Db, "update">, videoId: string, values: Partial<Video>): boolean {
  return db.update(videos).set(values).where(eq(videos.id, videoId)).run().changes > 0;
}
