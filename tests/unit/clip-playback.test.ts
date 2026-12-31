import { describe, expect, test } from "vitest";
import { CLIP_START, type Position, clipLength, clipTime, followClip } from "@/lib/clip-playback";

const SEGMENTS = [
  { start: 300, end: 310 },
  { start: 100, end: 105 },
  { start: 200, end: 206 },
];

/** Reports these times to `followClip` one after the other. Returns every jump, the last position, and the rounds ended. */
function follow(times: number[], segments = SEGMENTS) {
  const jumps: number[] = [];
  let rounds = 0;
  let position: Position = CLIP_START;
  for (const time of times) {
    const next = followClip(segments, position, time);
    position = next.position;
    if (next.seekTo !== undefined) jumps.push(next.seekTo);
    if (next.isRoundOver) rounds += 1;
  }
  return { jumps, position, rounds };
}

describe("followClip", () => {
  test("stays in a segment until just before its end", () => {
    expect(follow([300, 305, 309.6]).jumps).toEqual([]);
    expect(follow([300, 305, 309.8]).jumps).toEqual([100]);
  });

  test("plays the segments in array order, then starts again", () => {
    const { jumps, position } = follow([300, 309.9, 100, 104.9, 200, 205.9, 300]);
    expect(jumps).toEqual([100, 200, 300]);
    expect(position.index).toBe(0);
  });

  test("loops a single segment, with one jump per round", () => {
    const { jumps } = follow([300, 309.8, 309.9, 300, 309.8], [{ start: 300, end: 310 }]);
    expect(jumps).toEqual([300, 300]);
  });

  test("doesn't skip a segment while the player still reports the time before the jump", () => {
    const { jumps, position } = follow([300, 309.8, 309.9, 309.9, 100.1]);
    expect(jumps).toEqual([100]);
    expect(position.index).toBe(1);
  });

  test("jumps to the same segment again if the player never gets there", () => {
    const { jumps, position } = follow([300, 309.8, ...Array<number>(9).fill(311)]);
    expect(jumps).toEqual([100, 100]);
    expect(position.index).toBe(1);
  });

  test("moves on when the video ends before the segment does", () => {
    expect(follow([300, 305, Infinity]).jumps).toEqual([100]);
  });

  test("a round is over at the end of the last segment, not of the others", () => {
    expect(follow([300, 309.8, 100, 104.8, 200, 205]).rounds).toBe(0);
    expect(follow([300, 309.8, 100, 104.8, 200, 205.8]).rounds).toBe(1);
    expect(follow([300, 309.8, 300, 309.8], [{ start: 300, end: 310 }]).rounds).toBe(2);
  });

  test("repeating a lost jump to the first segment doesn't end another round", () => {
    const times = [300, ...Array<number>(10).fill(309.8)];
    const { jumps, rounds } = follow(times, [{ start: 300, end: 310 }]);
    expect(jumps).toEqual([300, 300]);
    expect(rounds).toBe(1);
  });
});

test("clipLength adds up the segments", () => {
  expect(clipLength(SEGMENTS)).toBe(21);
});

describe("clipTime", () => {
  const at = (index: number, hasArrived = true): Position => ({ index, hasArrived, waits: 0 });

  test("counts the segments already played, not the time in the video", () => {
    expect(clipTime(SEGMENTS, at(0), 303)).toBe(3);
    expect(clipTime(SEGMENTS, at(1), 102)).toBe(12);
    expect(clipTime(SEGMENTS, at(2), 204)).toBe(19);
  });

  test("stays inside the segment", () => {
    expect(clipTime(SEGMENTS, at(1), 99.8)).toBe(10);
    expect(clipTime(SEGMENTS, at(1), Infinity)).toBe(15);
  });

  test("is the start of a segment that the player is still jumping to", () => {
    expect(clipTime(SEGMENTS, at(1, false), 309.9)).toBe(10);
  });
});
