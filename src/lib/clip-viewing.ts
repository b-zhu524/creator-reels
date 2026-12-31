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

/** Starts a viewing, whose events go to `record`. See CLIPPING.md §4. */
export function startViewing(clipId: number, record: (event: ClipEvent) => void): ClipViewing {
  const startedAt = Date.now();
  let played = 0;
  let isComplete = false;
  /** Whether the clip has reached its end and hasn't played again since. */
  let isAtEnd = false;
  const add = (event: ClipEvent["event"], valueSec: number | null = null) =>
    record({ clipId, event, valueSec, at: Date.now() });
  // A player can start slightly before the time it was sent to, so the sum can be just below 0.
  const leave = () => add("watch", Math.max(played, 0));

  add("impression");
  return {
    clipId,
    addFeedback: (feedback) => add(feedback),
    addProgress: (seconds, isRoundOver) => {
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
