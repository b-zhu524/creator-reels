import { describe, expect, test } from "vitest";
import type { Segment } from "@/lib/condense/types";
import { validateReels } from "@/lib/condense/validate";

const DURATION = 600;

type Pair = [start: number, end: number];

function reel(...segments: Segment[]) {
  return { title: "A reel", segments, strategy: "test", strategyVersion: 1 };
}

/** The segments left of a reel with these segments, or null if the reel is dropped. */
function validate(...pairs: Pair[]) {
  const [valid] = validateReels([reel(...pairs.map(([start, end]) => ({ start, end })))], DURATION);
  return valid ? valid.segments.map(({ start, end }) => [start, end]) : null;
}

describe("validateReels", () => {
  test("leaves valid reels as they are", () => {
    const reels = [
      {
        ...reel({ start: 300, end: 330, role: "hook", caption: "Look!" }, { start: 10, end: 40 }),
        hook: "You won't believe it",
        confidence: 0.8,
      },
      reel({ start: 0, end: 45 }),
    ];
    expect(validateReels(reels, DURATION)).toEqual(reels);
  });

  test("clamps segments to the video", () => {
    expect(validate([-10, 30], [570, 700])).toEqual([
      [0, 30],
      [570, 600],
    ]);
  });

  test("drops segments that are outside the video, empty or backwards", () => {
    expect(validate([-50, -10], [600, 650], [50, 50], [90, 60], [100, 130])).toEqual([[100, 130]]);
  });

  test.each<{ name: string; from: Pair[]; to: Pair[] }>([
    { name: "a partial overlap", from: [[100, 120], [110, 140]], to: [[100, 140]] },
    { name: "a segment inside another", from: [[100, 140], [110, 120]], to: [[100, 140]] },
    { name: "the same segment twice", from: [[100, 140], [100, 140]], to: [[100, 140]] },
    {
      name: "a segment that joins two others",
      from: [[100, 120], [130, 150], [115, 135]],
      to: [[100, 150]],
    },
    {
      name: "an overlap around another segment",
      from: [[300, 320], [10, 30], [310, 330]],
      to: [[300, 330], [10, 30]],
    },
    {
      name: "pieces that are too short alone",
      from: [[100, 104], [103, 107], [200, 220]],
      to: [[100, 107], [200, 220]],
    },
  ])("merges $name", ({ from, to }) => {
    expect(validate(...from)).toEqual(to);
  });

  test("gives a merged segment the role and caption of the one that plays first", () => {
    const [valid] = validateReels(
      [
        reel(
          { start: 110, end: 140, role: "hook", caption: "First" },
          { start: 100, end: 120, role: "point", caption: "Second" },
        ),
      ],
      DURATION,
    );
    expect(valid?.segments).toEqual([{ start: 100, end: 140, role: "hook", caption: "First" }]);
  });

  test("keeps segments that only touch separate", () => {
    expect(validate([100, 120], [120, 140])).toEqual([
      [100, 120],
      [120, 140],
    ]);
  });

  test("drops segments under 5s", () => {
    expect(validate([10, 14.9], [100, 130], [200, 205])).toEqual([
      [100, 130],
      [200, 205],
    ]);
  });

  test("drops reels under 20s", () => {
    expect(validate([100, 119.9])).toBeNull();
    expect(validate([100, 120])).toEqual([[100, 120]]);
    expect(validate([100, 118], [200, 204])).toBeNull();
  });

  test.each<{ name: string; from: Pair[]; to: Pair[] }>([
    { name: "one long segment", from: [[100, 300]], to: [[100, 190]] },
    {
      name: "the segment that crosses 90s",
      from: [[300, 360], [100, 160]],
      to: [[300, 360], [100, 130]],
    },
    {
      name: "everything after 90s",
      from: [[300, 390], [100, 160], [10, 20]],
      to: [[300, 390]],
    },
    { name: "a remainder under 5s", from: [[300, 386], [100, 160]], to: [[300, 386]] },
    {
      name: "nothing at exactly 90s",
      from: [[300, 360], [100, 130]],
      to: [[300, 360], [100, 130]],
    },
  ])("cuts reels to 90s of playing time: $name", ({ from, to }) => {
    expect(validate(...from)).toEqual(to);
  });

  test("doesn't change its input", () => {
    const reels = [reel({ start: -10, end: 60 }, { start: 50, end: 200 })];
    const before = structuredClone(reels);
    validateReels(reels, DURATION);
    expect(reels).toEqual(before);
  });

  test.each([undefined, null, "junk", 42, {}])("gives no reels for %j", (junk) => {
    expect(validateReels(junk, DURATION)).toEqual([]);
  });

  test("drops malformed reels and keeps the others", () => {
    const good = reel({ start: 0, end: 45 });
    const junk = [
      null,
      "junk",
      {},
      { ...good, title: undefined },
      { ...good, title: "  " },
      { ...good, segments: undefined },
      { ...good, segments: "junk" },
      { ...good, segments: [] },
      { ...good, strategy: undefined },
      { ...good, strategyVersion: "1" },
    ];
    expect(validateReels([...junk, good], DURATION)).toEqual([good]);
  });

  test("drops malformed segments and keeps the others", () => {
    const good = { start: 0, end: 45 };
    const junk = [
      null,
      "junk",
      {},
      { start: 100 },
      { start: "100", end: "130" },
      { start: NaN, end: 130 },
    ];
    expect(validateReels([{ ...reel(), segments: [...junk, good] }], DURATION)).toEqual([
      reel(good),
    ]);
  });

  test.each([0, -1, NaN])("gives no reels for a video of %d seconds", (durationSec) => {
    expect(validateReels([reel({ start: 0, end: 45 })], durationSec)).toEqual([]);
  });
});
