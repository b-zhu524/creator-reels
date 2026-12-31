import type { Reel, Segment } from "./types.ts";

const MIN_SEGMENT_SEC = 5;
const MIN_REEL_SEC = 20;
const MAX_REEL_SEC = 90;

/**
 * Turns a strategy's output into reels that are safe to save (SPEC C4), and drops what can't be
 * fixed. Never throws, whatever the strategy returned. Segments keep their array order.
 */
export function validateReels(reels: unknown, durationSec: number): Reel[] {
  if (!Array.isArray(reels)) return [];
  return reels.filter(isReel).flatMap((reel) => {
    const inside = reel.segments.filter(isSegment).flatMap((s) => clamp(s, durationSec));
    const longEnough = mergeOverlaps(inside).filter((s) => length(s) >= MIN_SEGMENT_SEC);
    const segments = cutToMaxLength(longEnough);
    const total = segments.reduce((sum, s) => sum + length(s), 0);
    return total >= MIN_REEL_SEC ? [{ ...reel, segments }] : [];
  });
}

/** Checks everything a reel can't do without, except what is inside its segments. */
function isReel(value: unknown): value is Reel {
  const reel = value as Partial<Reel> | null | undefined;
  return (
    typeof reel?.title === "string" &&
    reel.title.trim() !== "" &&
    typeof reel.strategy === "string" &&
    typeof reel.strategyVersion === "number" &&
    Array.isArray(reel.segments)
  );
}

function isSegment(value: unknown): value is Segment {
  const segment = value as Partial<Segment> | null | undefined;
  return typeof segment?.start === "number" && typeof segment.end === "number";
}

function length({ start, end }: Segment): number {
  return end - start;
}

/** The part of a segment that is inside the video, if any. NaN times leave nothing. */
function clamp(segment: Segment, durationSec: number): Segment[] {
  const start = Math.max(0, segment.start);
  const end = Math.min(durationSec, segment.end);
  return end > start ? [{ ...segment, start, end }] : [];
}

/** Joins overlapping segments into the one that plays first. */
function mergeOverlaps(segments: Segment[]): Segment[] {
  return segments.reduce<Segment[]>((merged, segment) => {
    const overlapping = merged.filter((m) => m.start < segment.end && segment.start < m.end);
    const [first] = overlapping;
    if (!first) return [...merged, segment];
    const joined = {
      ...first,
      start: Math.min(segment.start, ...overlapping.map((m) => m.start)),
      end: Math.max(segment.end, ...overlapping.map((m) => m.end)),
    };
    return merged
      .filter((m) => m === first || !overlapping.includes(m))
      .map((m) => (m === first ? joined : m));
  }, []);
}

/** Cuts off what plays after the longest a reel may be. */
function cutToMaxLength(segments: Segment[]): Segment[] {
  let left = MAX_REEL_SEC;
  return segments.flatMap((segment) => {
    const end = Math.min(segment.end, segment.start + left);
    left -= end - segment.start;
    return end - segment.start >= MIN_SEGMENT_SEC ? [{ ...segment, end }] : [];
  });
}
