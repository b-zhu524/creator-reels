import { describe, expect, test } from "vitest";
import signals from "../fixtures/condense/signals.json";

// CLIPPING.md §2.A.2: chapters are dropped by title or by length.
const DROPPED_TITLE =
  /intro|outro|sponsor|ad\b|advert|subscribe|patreon|merch|credits|end ?screen|housekeeping/i;
const MIN_CHAPTER_SEC = 20;

const { vid00000007: formats, vid00000008: titles, vid00000009: lengths, vid00000010: noChapters } =
  signals;

function withLengths(video: { durationSec: number; chapters: { start: number; title: string }[] }) {
  return video.chapters.map(({ start, title }, i) => ({
    title,
    length: (video.chapters[i + 1]?.start ?? video.durationSec) - start,
  }));
}

function timestamp(totalSec: number) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor(totalSec / 60) % 60;
  const seconds = pad(totalSec % 60);
  return hours > 0 ? `${hours}:${pad(minutes)}:${seconds}` : `${minutes}:${seconds}`;
}

describe("condenser fixtures", () => {
  test("chapters match the description line by line and stay inside the video", () => {
    for (const [id, video] of Object.entries(signals)) {
      expect(video.videoId).toBe(id);
      if (video.chapters.length === 0) continue;

      const lines = video.description.split("\n");
      expect(lines).toHaveLength(video.chapters.length);
      expect(video.chapters[0]?.start).toBe(0);
      video.chapters.forEach(({ start, title }, i) => {
        expect(lines[i]?.match(/[\d:]+/)?.[0]).toBe(timestamp(start));
        expect(lines[i]?.endsWith(` ${title}`)).toBe(true);
      });
      for (const { length } of withLengths(video)) expect(length).toBeGreaterThan(0);
    }
  });

  test("timestamps cover plain, bracketed, dashed and hour-long formats", () => {
    expect(formats.description).toMatch(/^0:00 \w/);
    expect(formats.description).toMatch(/^\[12:34\] \w/m);
    expect(formats.description).toMatch(/^1:02:03 - \w/m);
  });

  test("intro, sponsor and outro chapters are long enough that only their title drops them", () => {
    const chapters = withLengths(titles);
    for (const { length } of chapters) expect(length).toBeGreaterThanOrEqual(MIN_CHAPTER_SEC);
    expect(chapters.filter(({ title }) => !DROPPED_TITLE.test(title)).map((c) => c.title)).toEqual([
      "The Setup",
      "The Core Idea",
    ]);
  });

  test("short chapters have ordinary titles, so only their length drops them", () => {
    const short = withLengths(lengths).filter(({ length }) => length < MIN_CHAPTER_SEC);
    expect(short.map((c) => c.title)).toEqual(["Quick Note", "A Blip"]);
    for (const { title } of short) expect(title).not.toMatch(DROPPED_TITLE);
  });

  test("one usable chapter is too short for the full 8s lead-in and 45s clip", () => {
    const conclusion = withLengths(lengths).at(-1);
    expect(conclusion?.title).toBe("The Conclusion");
    expect(conclusion?.length).toBeGreaterThanOrEqual(MIN_CHAPTER_SEC);
    expect(conclusion?.length).toBeLessThan(45);
  });

  test("the no-chapter video is 4 minutes long with no timestamps in its description", () => {
    expect(noChapters.durationSec).toBe(240);
    expect(noChapters.chapters).toEqual([]);
    expect(noChapters.description).not.toMatch(/\d:\d\d/);
  });
});
