import type { ClipEvent } from "./clip-events.ts";

/** Swiping away sooner than this is a fast skip. */
const FAST_SKIP_MS = 2000;

/** What the user can tell us about a clip with its buttons and its link to the full video. */
export type ClipFeedback = Extract<ClipEvent["event"], "open_full" | "thumb_up" | "thumb_down">;

/** One stretch of time that a clip is the item on screen. */
export type ClipViewing = {
  clipId: number;
  addFeedback: (feedback: ClipFeedback) => void;
  /** Adds seconds of the clip that have just been played, and whether the clip has reached its end with them. */
  addProgress: (seconds: number, isRoundOver: boolean) => void;
  /** Ends the viewing with a move to another item. */
  swipeAway: () => void;
  /** Ends the viewing in any other way, which is no judgement on the clip. */
  leave: () => void;
};

/**
 * Starts a viewing, whose events go to `record`. See CLIPPING.md §4. While `hasFailed` says that the
 * clip can't be played, only ratings are recorded, because the rest would count against its strategy.
 */
export function startViewing(
  clipId: number,
  record: (event: ClipEvent) => void,
  hasFailed: () => boolean,
): ClipViewing {
  const startedAt = Date.now();
  /** What has happened before the clip first played. It is dropped if the clip never can. Null from then on. */
  let waiting: ClipEvent[] | null = [];
  let played = 0;
  let isComplete = false;
  /** Whether the clip has reached its end and hasn't played again since. */
  let isAtEnd = false;
  const newEvent = (event: ClipEvent["event"], valueSec: number | null = null): ClipEvent => ({
    clipId,
    event,
    valueSec,
    at: Date.now(),
  });
  const add = (event: ClipEvent["event"], valueSec?: number) => {
    if (hasFailed()) return;
    if (waiting) waiting.push(newEvent(event, valueSec));
    else record(newEvent(event, valueSec));
  };
  const recordWaiting = () => {
    waiting?.forEach(record);
    waiting = null;
  };
  const leave = () => {
    if (hasFailed()) return;
    recordWaiting();
    // A player can start slightly before the time it was sent to, so the sum can be just below 0.
    add("watch", Math.max(played, 0));
  };

  // Not with `add`, because the clip can still play after a failure.
  waiting.push(newEvent("impression"));
  return {
    clipId,
    addFeedback: (feedback) => {
      // No rate on `/stats` uses the ratings.
      if (feedback === "open_full") add(feedback);
      else record(newEvent(feedback));
    },
    addProgress: (seconds, isRoundOver) => {
      recordWaiting();
      played += seconds;
      if (isAtEnd && seconds > 0) {
        add("loop");
        isAtEnd = false;
      }
      if (!isRoundOver) return;
      if (!isComplete) add("complete");
      isComplete = true;
      isAtEnd = true;
    },
    swipeAway: () => {
      leave();
      if (Date.now() - startedAt < FAST_SKIP_MS) add("skip_fast");
    },
    leave,
  };
}
