import { generateReels } from "./queue.ts";
import type { ClipStrategy, Reel, VideoSignals } from "./types.ts";

// The offline eval from CLIPPING.md §5. Changing how it scores makes earlier results incomparable.

/** A hit covers at least this share of the reel or of the moment, whichever is shorter. */
const HIT_SHARE = 0.5;
/** Segments further than this from every good moment all count as equally wrong. */
const MAX_BOUNDARY_ERROR_SEC = 60;

type Range = { start: number; end: number };

export type GoldenVideo = {
  signals: VideoSignals;
  /** The moments a human marked as good. */
  good: Range[];
};

export type EvalResult = {
  /** The share of reels that hit a good moment. */
  hitRate: number;
  /** The share of good moments that a reel hit. */
  coverage: number;
  /** How far segments start and end from the closest good moment, on average. */
  boundaryErrorSec: number;
  /** 0 to 1, higher is better. */
  score: number;
};

/** Scores the reels that sync would save for these videos. Every reel and moment weighs the same. */
export async function evaluate(strategy: ClipStrategy, videos: GoldenVideo[]): Promise<EvalResult> {
  const reelHits: boolean[] = [];
  const momentHits: boolean[] = [];
  const errors: number[] = [];
  for (const { signals, good } of videos) {
    const reels = await generateReels(strategy, signals);
    reelHits.push(...reels.map((reel) => good.some((moment) => hits(reel, moment))));
    momentHits.push(...good.map((moment) => reels.some((reel) => hits(reel, moment))));
    errors.push(...reels.flatMap((reel) => reel.segments.map((s) => boundaryError(s, good))));
  }
  const hitRate = mean(reelHits.map(Number)) ?? 0;
  const coverage = mean(momentHits.map(Number)) ?? 0;
  const boundaryErrorSec = mean(errors) ?? MAX_BOUNDARY_ERROR_SEC;
  const boundaryScore = 1 - boundaryErrorSec / MAX_BOUNDARY_ERROR_SEC;
  const score = 0.5 * hitRate + 0.3 * coverage + 0.2 * boundaryScore;
  return { hitRate, coverage, boundaryErrorSec, score };
}

function hits({ segments }: Reel, moment: Range): boolean {
  const shared = sum(segments.map((segment) => overlap(segment, moment)));
  const shorter = Math.min(sum(segments.map(length)), length(moment));
  return shared >= HIT_SHARE * shorter;
}

function overlap(a: Range, b: Range): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

/** How far a segment's start and end are from those of the closest moment, on average. */
function boundaryError(segment: Range, good: Range[]): number {
  const distances = good.map(
    ({ start, end }) => (Math.abs(segment.start - start) + Math.abs(segment.end - end)) / 2,
  );
  return Math.min(MAX_BOUNDARY_ERROR_SEC, ...distances);
}

function length({ start, end }: Range): number {
  return end - start;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function mean(values: number[]): number | undefined {
  return values.length > 0 ? sum(values) / values.length : undefined;
}

/** Reads a golden file: one JSON object per line. Throws on a mistake, naming the line it is on. */
export function parseGolden(text: string): GoldenVideo[] {
  const seen = new Set<string>();
  const videos = text.split("\n").flatMap((line, i) => {
    if (line.trim() === "") return [];
    try {
      const video = toGoldenVideo(JSON.parse(line));
      const { videoId } = video.signals;
      if (seen.has(videoId)) throw new Error(`${videoId} is listed twice`);
      seen.add(videoId);
      return [video];
    } catch (error) {
      throw new Error(`Golden set, line ${i + 1}: ${error instanceof Error ? error.message : error}`);
    }
  });
  if (videos.length === 0) throw new Error("The golden set has no videos");
  return videos;
}

function toGoldenVideo(value: unknown): GoldenVideo {
  const { videoId, title, description, durationSec, chapters, good } = (value ?? {}) as Record<
    string,
    unknown
  >;
  if (typeof videoId !== "string" || videoId === "") throw new Error("videoId is missing");
  if (typeof durationSec !== "number") throw new Error("durationSec must be a number");
  if (!Array.isArray(chapters) || !chapters.every(isChapter)) {
    throw new Error("chapters must be a list of {start, title}");
  }
  if (!Array.isArray(good) || good.length === 0 || !good.every((m) => isMoment(m, durationSec))) {
    throw new Error("good must be a list of {start, end} in seconds, inside the video");
  }
  const signals = {
    videoId,
    // Optional, since CLIPPING.md §5 doesn't list them. Reels need a title, though.
    title: typeof title === "string" && title ? title : videoId,
    description: typeof description === "string" ? description : "",
    durationSec,
    chapters,
  };
  return { signals, good };
}

function isChapter(value: unknown): value is VideoSignals["chapters"][number] {
  const chapter = value as Partial<VideoSignals["chapters"][number]> | null;
  return typeof chapter?.start === "number" && typeof chapter.title === "string";
}

function isMoment(value: unknown, durationSec: number): value is Range {
  const { start, end } = (value ?? {}) as Partial<Range>;
  if (typeof start !== "number" || typeof end !== "number") return false;
  return start >= 0 && start < end && end <= durationSec;
}
