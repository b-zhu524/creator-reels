import { describe, expect, test } from "vitest";
import { hasArrived, isPauseKey, keyStep, nextIndex, wheelStep } from "@/lib/feed-steps";

const key = (name: string, changes = {}) => ({
  key: name,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...changes,
});

describe("keyStep", () => {
  test("the up and down arrows move one item", () => {
    expect(keyStep(key("ArrowDown"))).toBe(1);
    expect(keyStep(key("ArrowUp"))).toBe(-1);
  });

  test("other keys and shortcuts don't move", () => {
    expect(keyStep(key("ArrowRight"))).toBe(0);
    expect(keyStep(key(" "))).toBe(0);
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) {
      expect(keyStep(key("ArrowDown", { [modifier]: true })), modifier).toBe(0);
    }
  });
});

describe("isPauseKey", () => {
  test("Space pauses", () => {
    expect(isPauseKey(key(" "))).toBe(true);
  });

  test("other keys and shortcuts don't pause", () => {
    expect(isPauseKey(key("Enter"))).toBe(false);
    expect(isPauseKey(key("ArrowDown"))).toBe(false);
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) {
      expect(isPauseKey(key(" ", { [modifier]: true })), modifier).toBe(false);
    }
  });
});

describe("wheelStep", () => {
  const wheel = (deltaY: number, timeStamp: number) => ({ deltaY, timeStamp });

  /** The steps for these events, each of which knows when the one before it was. */
  const steps = (events: { deltaY: number; timeStamp: number }[]) =>
    events.map((event, index) => wheelStep(event, events[index - 1]?.timeStamp ?? null));

  test("a notch moves one item, either way", () => {
    expect(steps([wheel(100, 5000)])).toEqual([1]);
    expect(steps([wheel(-100, 5000)])).toEqual([-1]);
  });

  test("the first event counts even right after the page opened", () => {
    expect(steps([wheel(100, 10)])).toEqual([1]);
  });

  test("a burst is one turn, however long it lasts", () => {
    const burst = Array.from({ length: 200 }, (_, index) => wheel(40, 5000 + index * 16));
    expect(steps(burst).filter((step) => step !== 0)).toEqual([1]);
  });

  test("a pause starts a new turn", () => {
    expect(steps([wheel(100, 5000), wheel(100, 6000), wheel(-100, 7000)])).toEqual([1, 1, -1]);
  });
});

describe("nextIndex", () => {
  test("moves on from the item on screen", () => {
    expect(nextIndex({ position: 3, target: null, step: 1, count: 10 })).toBe(4);
    expect(nextIndex({ position: 3, target: null, step: -1, count: 10 })).toBe(2);
  });

  test("allows for a position that is a fraction off", () => {
    expect(nextIndex({ position: 2.999, target: null, step: 1, count: 10 })).toBe(4);
  });

  test("a second press while still moving counts from where the first one leads", () => {
    expect(nextIndex({ position: 0.1, target: 1, step: 1, count: 10 })).toBe(2);
    expect(nextIndex({ position: 0.9, target: 1, step: -1, count: 10 })).toBe(0);
  });

  test("stops at the first and the last item", () => {
    expect(nextIndex({ position: 0, target: null, step: -1, count: 10 })).toBe(0);
    expect(nextIndex({ position: 9, target: null, step: 1, count: 10 })).toBe(9);
  });
});

describe("hasArrived", () => {
  test("the feed is at the item, give or take a fraction", () => {
    expect(hasArrived(4, 4)).toBe(true);
    expect(hasArrived(3.999, 4)).toBe(true);
    expect(hasArrived(4.001, 4)).toBe(true);
  });

  test("the feed is still on its way", () => {
    expect(hasArrived(3, 4)).toBe(false);
    expect(hasArrived(3.95, 4)).toBe(false);
    expect(hasArrived(4.05, 4)).toBe(false);
  });
});
