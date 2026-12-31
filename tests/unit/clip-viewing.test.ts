import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ClipEvent } from "@/lib/clip-events";
import { startViewing } from "@/lib/clip-viewing";

const START = 1_700_000_000_000;

beforeEach(() => void vi.useFakeTimers({ now: START }));
afterEach(() => void vi.useRealTimers());

/** The events of a viewing of clip 7 that ends with a swipe after this long. */
function swipeAfter(ms: number): ClipEvent[] {
  const events: ClipEvent[] = [];
  const viewing = startViewing(7, (event) => events.push(event));
  vi.advanceTimersByTime(ms);
  viewing.swipeAway();
  return events;
}

test("a viewing starts with an impression", () => {
  const events: ClipEvent[] = [];
  startViewing(7, (event) => events.push(event));
  expect(events).toEqual([{ clipId: 7, event: "impression", valueSec: null, at: START }]);
});

test("swiping away within 2 seconds is a fast skip", () => {
  expect(swipeAfter(1999)).toEqual([
    { clipId: 7, event: "impression", valueSec: null, at: START },
    { clipId: 7, event: "skip_fast", valueSec: null, at: START + 1999 },
  ]);
});

test("swiping away later isn't", () => {
  expect(swipeAfter(2000).map(({ event }) => event)).toEqual(["impression"]);
});
