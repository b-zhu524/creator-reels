import { describe, expect, test } from "vitest";
import { heuristic } from "@/lib/condense/strategies/heuristic";
import type { VideoSignals } from "@/lib/condense/types";
import { validateReels } from "@/lib/condense/validate";
import signals from "../fixtures/condense/signals.json";

type Chapter = [start: number, title: string];

function video(durationSec: number, ...chapters: Chapter[]): VideoSignals {
  return {
    videoId: "vid",
    title: "My Video",
    description: "",
    durationSec,
    chapters: chapters.map(([start, title]) => ({ start, title })),
  };
}

/** The strategy's reels as [title, start, end]. Fails on a reel that isn't a single segment. */
async function clips(input: VideoSignals, maxReels = 3) {
  const reels = await heuristic.generate(input, { maxReels });
  return reels.map(({ title, segments }) => {
    expect(segments).toHaveLength(1);
    return [title, segments[0]?.start, segments[0]?.end];
  });
}

async function titles(input: VideoSignals, maxReels?: number) {
  return (await clips(input, maxReels)).map(([title]) => title);
}

describe("heuristic", () => {
  test("labels reels with its name and version, and leaves the optional fields out", async () => {
    expect(heuristic).toMatchObject({ name: "heuristic", version: 1 });
    expect(await heuristic.generate(video(240), { maxReels: 3 })).toStrictEqual([
      {
        title: "My Video",
        segments: [{ start: 48, end: 93 }],
        strategy: "heuristic",
        strategyVersion: 1,
      },
    ]);
  });

  test("gives the expected clips for the fixtures, and all of them are valid", async () => {
    const expected = {
      vid00000007: [
        ["Deep Dive", 762, 807],
        ["The Big Reveal", 3731, 3776],
        ["Wrap Up", 4548, 4593],
      ],
      vid00000008: [
        ["The Setup", 53, 98],
        ["The Core Idea", 623, 668],
      ],
      vid00000009: [
        ["The Main Explanation", 48, 93],
        ["The Conclusion", 919, 955],
      ],
      vid00000010: [["Three Short Stories From the Lab", 48, 93]],
    };
    for (const [id, input] of Object.entries(signals)) {
      expect(await clips(input)).toEqual(expected[id as keyof typeof expected]);
      const reels = await heuristic.generate(input, { maxReels: 3 });
      expect(validateReels(reels, input.durationSec)).toEqual(reels);
    }
  });
});

describe("heuristic with chapters", () => {
  test.each([
    "Intro",
    "OUTRO",
    "Our Sponsor",
    "Ad",
    "Ad: Brilliant",
    "Advertisement",
    "Please subscribe",
    "Patreon shoutouts",
    "New merch",
    "Credits",
    "End screen",
    "Endscreen",
    "Housekeeping",
    // The pattern also matches inside words. PROGRESS.md asks about it (T4, run-12).
    "The Long Road",
  ])("skips a chapter called %j", async (title) => {
    expect(await titles(video(1000, [0, "First"], [100, title], [900, "Last"]))).toEqual([
      "First",
      "Last",
    ]);
  });

  test("keeps a title that only looks like an ad", async () => {
    expect(await titles(video(1000, [0, "Adding Numbers"], [500, "Trade-offs"]))).toEqual([
      "Adding Numbers",
      "Trade-offs",
    ]);
  });

  test("skips chapters under 20s, but not one of exactly 20s", async () => {
    const input = video(119, [0, "Long"], [80, "Exactly 20s"], [100, "Only 19s"]);
    expect(await titles(input)).toEqual(["Long", "Exactly 20s"]);
  });

  test("picks the 3 longest chapters and returns them in video-time order", async () => {
    const input = video(1000, [0, "100s"], [100, "200s"], [300, "50s"], [350, "400s"], [750, "250s"]);
    expect(await titles(input)).toEqual(["200s", "400s", "250s"]);
  });

  test("prefers the earlier of equally long chapters", async () => {
    const input = video(500, [0, "A"], [100, "B"], [200, "C"], [300, "D"], [400, "E"]);
    expect(await titles(input)).toEqual(["A", "B", "C"]);
  });

  test.each([
    { name: "8s into a long chapter", length: 200, start: 8, end: 53 },
    { name: "8s into a chapter of 80s", length: 80, start: 8, end: 53 },
    { name: "10% into a shorter one", length: 60, start: 6, end: 51 },
    { name: "10% into a short one, and ends with it", length: 40, start: 4, end: 40 },
  ])("starts $name", async ({ length, start, end }) => {
    const input = video(length + 300, [0, "Topic"], [length, "Next"]);
    expect((await clips(input))[0]).toEqual(["Topic", start, end]);
  });

  test("makes one reel if only one chapter is usable", async () => {
    expect(await clips(video(1000, [0, "Intro"], [30, "Topic"]))).toEqual([["Topic", 38, 83]]);
  });

  test("ignores chapters that start at or after the video's end", async () => {
    const input = video(600, [0, "A"], [300, "B"], [600, "C"], [900, "D"]);
    expect(await clips(input)).toEqual([
      ["A", 8, 53],
      ["B", 308, 353],
    ]);
  });

  test("makes no more than maxReels, and never more than 3", async () => {
    const input = video(1000, [0, "A"], [100, "B"], [300, "C"], [600, "D"]);
    expect(await titles(input, 1)).toEqual(["D"]);
    expect(await titles(input, 5)).toEqual(["B", "C", "D"]);
  });
});

describe("heuristic without usable chapters", () => {
  const PARTS = [
    ["My Video · part 1", 200, 245],
    ["My Video · part 2", 500, 545],
    ["My Video · part 3", 750, 795],
  ];

  test("makes one clip at 20% of a video under 6 minutes", async () => {
    expect(await clips(video(355))).toEqual([["My Video", 71, 116]]);
  });

  test("makes three clips at 20%, 50% and 75% from 6 minutes on", async () => {
    expect(await clips(video(360))).toEqual([
      ["My Video · part 1", 72, 117],
      ["My Video · part 2", 180, 225],
      ["My Video · part 3", 270, 315],
    ]);
    expect(await clips(video(1000))).toEqual(PARTS);
  });

  test.each<{ name: string; chapters: Chapter[] }>([
    { name: "a single chapter", chapters: [[0, "Topic"]] },
    { name: "one chapter inside the video", chapters: [[0, "Topic"], [1000, "Too late"]] },
    { name: "only skipped chapters", chapters: [[0, "Intro"], [30, "Sponsor"], [990, "Short"]] },
  ])("treats $name as no chapters", async ({ chapters }) => {
    expect(await clips(video(1000, ...chapters))).toEqual(PARTS);
  });

  test("makes no more than maxReels, and never more than 3", async () => {
    expect(await clips(video(1000), 2)).toEqual(PARTS.slice(0, 2));
    expect(await clips(video(1000), 5)).toEqual(PARTS);
  });
});
