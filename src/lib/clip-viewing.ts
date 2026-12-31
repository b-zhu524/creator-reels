import type { ClipEvent } from "./clip-events.ts";

/** Swiping away sooner than this is a fast skip. */
const FAST_SKIP_MS = 2000;

/** One stretch of time that a clip is the item on screen. */
export type ClipViewing = {
  clipId: number;
  /** Ends the viewing with a move to another item. Leaving the page is no judgement on the clip. */
  swipeAway: () => void;
};

/** Starts a viewing, whose events go to `record`. See CLIPPING.md §4. */
export function startViewing(clipId: number, record: (event: ClipEvent) => void): ClipViewing {
  const startedAt = Date.now();
  const add = (event: ClipEvent["event"]) =>
    record({ clipId, event, valueSec: null, at: Date.now() });
  add("impression");
  return {
    clipId,
    swipeAway: () => {
      if (Date.now() - startedAt < FAST_SKIP_MS) add("skip_fast");
    },
  };
}
