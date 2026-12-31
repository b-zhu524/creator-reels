import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ClipEvent } from "@/lib/clip-events";
import { startViewing } from "@/lib/clip-viewing";

const START = 1_700_000_000_000;

beforeEach(() => void vi.useFakeTimers({ now: START }));
afterEach(() => void vi.useRealTimers());

/** A viewing of clip 7, and the events it has recorded so far. */
function view() {
  const events: ClipEvent[] = [];
  const player = { hasFailed: false };
  const viewing = startViewing(7, (event) => events.push(event), () => player.hasFailed);
  return { events, viewing, player };
}

const names = (events: ClipEvent[]) => events.map(({ event }) => event);

test("the impression is recorded once the clip plays, with the time the viewing started", () => {
  const { events, viewing } = view();
  vi.advanceTimersByTime(300);
  expect(events).toEqual([]);
  viewing.addProgress(0, false);
  expect(events).toEqual([{ clipId: 7, event: "impression", valueSec: null, at: START }]);
  viewing.addProgress(0.25, false);
  expect(events).toHaveLength(1);
});

test.each(["swipeAway", "leave"] as const)("a clip that can't be played records nothing (%s)", (end) => {
  const { events, viewing, player } = view();
  viewing.addFeedback("open_full");
  player.hasFailed = true;
  viewing.addFeedback("open_full");
  viewing[end]();
  expect(events).toEqual([]);
});

test("a rating is recorded even if the clip can't be played", () => {
  const { events, viewing, player } = view();
  player.hasFailed = true;
  viewing.addFeedback("thumb_down");
  viewing.leave();
  expect(names(events)).toEqual(["thumb_down"]);
});

test("a clip that plays after a failure counts", () => {
  const { events, viewing, player } = view();
  player.hasFailed = true;
  vi.advanceTimersByTime(5000);
  player.hasFailed = false;
  viewing.addProgress(1, false);
  viewing.swipeAway();
  expect(names(events)).toEqual(["impression", "watch"]);
  expect(events[0]?.at).toBe(START);
});

test("a clip that fails while it plays isn't blamed for how the viewing ends", () => {
  const { events, viewing, player } = view();
  viewing.addProgress(1, false);
  player.hasFailed = true;
  viewing.swipeAway();
  expect(names(events)).toEqual(["impression"]);
});

test("swiping away within 2 seconds is a fast skip", () => {
  const { events, viewing } = view();
  vi.advanceTimersByTime(1999);
  viewing.swipeAway();
  expect(events).toEqual([
    { clipId: 7, event: "impression", valueSec: null, at: START },
    { clipId: 7, event: "watch", valueSec: 0, at: START + 1999 },
    { clipId: 7, event: "skip_fast", valueSec: null, at: START + 1999 },
  ]);
});

test("swiping away later isn't", () => {
  const { events, viewing } = view();
  vi.advanceTimersByTime(2000);
  viewing.swipeAway();
  expect(names(events)).toEqual(["impression", "watch"]);
});

test("leaving is no fast skip, but saves the seconds played", () => {
  const { events, viewing } = view();
  viewing.addProgress(0.25, false);
  viewing.addProgress(0.5, false);
  viewing.leave();
  expect(names(events)).toEqual(["impression", "watch"]);
  expect(events[1]?.valueSec).toBe(0.75);
});

test("the seconds played are never negative, because the server would refuse them", () => {
  const { events, viewing } = view();
  viewing.addProgress(-0.1, false);
  viewing.leave();
  expect(events[1]?.valueSec).toBe(0);
});

test("feedback is recorded when it is given, and doesn't end the viewing", () => {
  const { events, viewing } = view();
  viewing.addProgress(0, false);
  vi.advanceTimersByTime(500);
  viewing.addFeedback("thumb_up");
  viewing.addFeedback("open_full");
  expect(events.slice(1)).toEqual([
    { clipId: 7, event: "thumb_up", valueSec: null, at: START + 500 },
    { clipId: 7, event: "open_full", valueSec: null, at: START + 500 },
  ]);
  viewing.leave();
  expect(names(events)).toEqual(["impression", "thumb_up", "open_full", "watch"]);
});

test("a clip is complete once, and loops each time it plays again after its end", () => {
  const { events, viewing } = view();
  viewing.addProgress(3, true);
  // The player is still jumping back to the start.
  viewing.addProgress(0, false);
  expect(names(events)).toEqual(["impression", "complete"]);
  viewing.addProgress(0.25, false);
  viewing.addProgress(0.25, false);
  expect(names(events)).toEqual(["impression", "complete", "loop"]);
  viewing.addProgress(2.5, true);
  viewing.addProgress(0.5, false);
  viewing.leave();
  expect(names(events)).toEqual(["impression", "complete", "loop", "loop", "watch"]);
  expect(events[4]?.valueSec).toBe(6.5);
});
