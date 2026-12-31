import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { evaluate, type GoldenVideo, parseGolden } from "@/lib/condense/eval";
import { heuristic } from "@/lib/condense/strategies/heuristic";
import type { ClipStrategy } from "@/lib/condense/types";

type Range = [start: number, end: number];

const toRange = ([start, end]: Range) => ({ start, end });

function golden(...good: Range[]): GoldenVideo {
  const signals = { videoId: "vid", title: "Video", description: "", durationSec: 1000, chapters: [] };
  return { signals, good: good.map(toRange) };
}

/** Returns the same reels for every video. Each reel is a list of segments. */
function fakeStrategy(...reels: Range[][]): ClipStrategy {
  const label = { title: "Reel", strategy: "fake", strategyVersion: 1 };
  return {
    name: "fake",
    version: 1,
    generate: async () => reels.map((segments) => ({ ...label, segments: segments.map(toRange) })),
  };
}

describe("evaluate", () => {
  test("scores the heuristic on the sample file as worked out by hand", async () => {
    const sample = parseGolden(readFileSync("eval/golden.sample.jsonl", "utf8"));
    expect(sample).toHaveLength(3);
    const result = await evaluate(heuristic, sample);
    // 4 of the 7 reels hit a moment, and 4 of the 8 moments are hit.
    expect(result.hitRate).toBeCloseTo(4 / 7);
    expect(result.coverage).toBeCloseTo(4 / 8);
    // Two reels are nowhere near a moment, and count as 60s off.
    const boundaryError = (2.5 + 14.5 + 60 + 7.5 + 7.5 + 60 + 29.5) / 7;
    expect(result.boundaryErrorSec).toBeCloseTo(boundaryError);
    expect(result.score).toBeCloseTo(0.5 * (4 / 7) + 0.3 * 0.5 + 0.2 * (1 - boundaryError / 60));
  });

  test("gives a perfect strategy a score of 1", async () => {
    const result = await evaluate(fakeStrategy([[100, 140]], [[500, 530]]), [
      golden([100, 140], [500, 530]),
    ]);
    expect(result).toEqual({ hitRate: 1, coverage: 1, boundaryErrorSec: 0, score: 1 });
  });

  test("gives a strategy without reels a score of 0", async () => {
    const result = await evaluate(fakeStrategy(), [golden([100, 140])]);
    expect(result).toEqual({ hitRate: 0, coverage: 0, boundaryErrorSec: 60, score: 0 });
  });

  test.each<[string, Range, Range, number]>([
    ["exactly half of a reel and a moment of the same length", [100, 140], [120, 160], 1],
    ["just under half", [100, 140], [121, 161], 0],
    ["a short moment inside a longer reel", [100, 180], [130, 140], 1],
    ["a reel inside a much longer moment", [300, 330], [100, 700], 1],
    ["only touching", [100, 140], [140, 180], 0],
  ])("hit rate with %s", async (_name, reel, moment, hitRate) => {
    expect(await evaluate(fakeStrategy([reel]), [golden(moment)])).toMatchObject({
      hitRate,
      coverage: hitRate,
    });
  });

  test("adds up a reel's segments within one moment", async () => {
    const reel: Range[] = [[100, 112], [120, 132]];
    expect(await evaluate(fakeStrategy(reel), [golden([100, 140])])).toMatchObject({ hitRate: 1 });
  });

  test("counts a moment that two reels hit once", async () => {
    const result = await evaluate(fakeStrategy([[100, 140]], [[102, 142]]), [
      golden([100, 140], [500, 530]),
    ]);
    expect(result).toMatchObject({ hitRate: 1, coverage: 0.5, boundaryErrorSec: 1 });
  });

  test("doesn't match reels with moments of another video", async () => {
    const result = await evaluate(fakeStrategy([[100, 140]]), [golden([100, 140]), golden([500, 540])]);
    expect(result).toMatchObject({ hitRate: 0.5, coverage: 0.5, boundaryErrorSec: 30 });
  });

  test("scores what sync would save: valid reels only, and at most 3", async () => {
    const tooShort: Range[] = [[500, 510]];
    const pastTheEnd: Range[] = [[960, 1040]];
    const strategy = fakeStrategy(tooShort, pastTheEnd, [[100, 140]], [[200, 240]], [[300, 340]]);
    const result = await evaluate(strategy, [golden([960, 1000], [100, 140], [200, 240], [300, 340])]);
    expect(result).toMatchObject({ hitRate: 1, coverage: 0.75, boundaryErrorSec: 0 });
  });
});

describe("parseGolden", () => {
  const video = { videoId: "a", durationSec: 100, chapters: [], good: [{ start: 10, end: 20 }] };
  const line = (changes: object) => JSON.stringify({ ...video, ...changes });

  test("reads one video per line, and skips empty lines", () => {
    const chapters = [{ start: 0, title: "Start" }];
    const text = `${line({ title: "A", description: "About A", chapters })}\n\n${line({ videoId: "b" })}\n`;
    expect(parseGolden(text)).toEqual([
      {
        signals: { videoId: "a", title: "A", description: "About A", durationSec: 100, chapters },
        good: video.good,
      },
      {
        signals: { videoId: "b", title: "b", description: "", durationSec: 100, chapters: [] },
        good: video.good,
      },
    ]);
  });

  test.each([
    ["broken JSON", "{"],
    ["null", "null"],
    ["no video ID", line({ videoId: undefined })],
    ["no duration", line({ durationSec: undefined })],
    ["no chapter list", line({ chapters: undefined })],
    ["a chapter without a title", line({ chapters: [{ start: 0 }] })],
    ["no good moments", line({ good: [] })],
    ["a moment that ends before it starts", line({ good: [{ start: 20, end: 10 }] })],
    ["a moment past the video's end", line({ good: [{ start: 90, end: 110 }] })],
    ["a time written as text", line({ good: [{ start: "0:10", end: 20 }] })],
  ])("names the line with %s", (_name, bad) => {
    expect(() => parseGolden(`${line({})}\n${bad}`)).toThrow(/line 2/);
  });

  test("rejects a file without videos, and a video that is listed twice", () => {
    expect(() => parseGolden("\n")).toThrow(/no videos/);
    expect(() => parseGolden(`${line({})}\n${line({})}`)).toThrow(/line 2.*twice/);
  });
});
