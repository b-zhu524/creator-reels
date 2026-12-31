// Decides when a clip's player has to jump. Pure: `SegmentPlayer` reports the time and carries out the jumps.
import type { Segment } from "./condense/types.ts";

/** How often the player's time is checked. */
export const CHECK_MS = 250;
/** A segment is left this early, because the next check could come after its end. */
const LEAD_SEC = 0.3;
/** Players may land slightly before the time they were sent to. */
const EARLY_SEC = 0.5;
/** After this many checks (2 seconds) outside the segment, the jump to it is repeated. */
const MAX_WAITS = 8;

export type Position = {
  /** The segment that is playing, or that the player is jumping to. */
  index: number;
  /** False from a jump until the player reports a time inside the segment. Until then it may report old times. */
  hasArrived: boolean;
  /** Checks since the jump. */
  waits: number;
};

/** The player is told to load the first segment, but isn't there yet. */
export const CLIP_START: Position = { index: 0, hasArrived: false, waits: 0 };

/**
 * Where the clip is now that the player reports this time in the video, and the time to jump to, if any.
 * `isRoundOver` is true once each time the clip reaches its end.
 */
export function followClip(
  segments: Segment[],
  position: Position,
  time: number,
): { position: Position; seekTo?: number; isRoundOver?: boolean } {
  const { index, hasArrived, waits } = position;
  const segment = segments[index];
  if (!segment) return { position };
  if (time >= segment.start - EARLY_SEC && time < segment.end - LEAD_SEC) {
    return { position: { index, hasArrived: true, waits: 0 } };
  }
  if (!hasArrived && waits < MAX_WAITS) {
    return { position: { index, hasArrived, waits: waits + 1 } };
  }
  const target = hasArrived ? (index + 1) % segments.length : index;
  return {
    position: { index: target, hasArrived: false, waits: 0 },
    seekTo: segments[target]?.start,
    isRoundOver: hasArrived && target === 0,
  };
}

/** The length of a whole clip in seconds. */
export function clipLength(segments: Segment[]): number {
  return segments.reduce((total, { start, end }) => total + end - start, 0);
}

/** How many seconds into the clip the player is. */
export function clipTime(segments: Segment[], { index, hasArrived }: Position, time: number): number {
  const played = clipLength(segments.slice(0, index));
  const segment = segments[index];
  if (!segment || !hasArrived) return played;
  return played + Math.min(Math.max(time - segment.start, 0), segment.end - segment.start);
}
