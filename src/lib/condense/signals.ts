import type { VideoSignals } from "./types.ts";

type Chapter = VideoSignals["chapters"][number];

/** `1:00`, `75:00` or `1:02:03`, as hours (if any), minutes and seconds. */
const TIME = String.raw`(?:(\d{1,2}):(?=[0-5]\d:))?(\d{1,3}):([0-5]\d)`;

/** An item number: `1. `, `1) ` or `1️⃣` (a digit with a keycap mark). */
const NUMBER = String.raw`\d{1,3}(?:[.)]\s|\uFE0F?\u20E3)`;

/** A line such as `0:00 Title`, `[0:00] Title`, `▶ 0:00 - Title` or `1. 1:02:03 Title`. */
const TIME_FIRST = new RegExp(
  String.raw`^[^\p{L}\p{Nd}]*(?:${NUMBER}[^\p{L}\p{Nd}]*)?${TIME}(?!:?\d)[\])\s\-–—:|]+([^\])\s\-–—:|].*)`,
  "u",
);

/** The time in a line such as `Title 0:00` or `Title - [1:02:03]`, but not the end of `9:00-17:00`. */
const TIME_LAST = new RegExp(
  String.raw`(?<=[\s\-–—:|.(\[])(?<!\d[\-–—:.])${TIME}[\])]?\s*$`,
  "u",
);

/** What can come before the title when the time is last: bullets, symbols and an item number. */
const TITLE_PREFIX = new RegExp(
  String.raw`^[\s\-–—•*→\p{So}\uFE0F\u200D]*(?:\(?${NUMBER}\s*)?`,
  "u",
);

/**
 * The chapters listed in a video's description, or none unless there are at least 2 and the first
 * is at 0:00. A chapter whose time isn't after the previous one's is ignored.
 */
export function parseChapters(description: string): Chapter[] {
  const lines = description.split(/\r?\n/);
  const timeFirst = inOrder(lines.flatMap((line) => parseTimeFirst(line) ?? []));
  return timeFirst.length >= 2 ? timeFirst : findTimeLastList(lines);
}

/**
 * The first list where every line ends with its time. Sentences can end with a time too, so any
 * other line, even a blank one, ends the list.
 */
function findTimeLastList(lines: string[]): Chapter[] {
  let block: Chapter[] = [];
  for (const line of [...lines, ""]) {
    const chapter = parseTimeLast(line);
    if (chapter) {
      block.push(chapter);
      continue;
    }
    const chapters = inOrder(block);
    if (chapters.length >= 2) return chapters;
    block = [];
  }
  return [];
}

/** The chapters from the first one at 0:00 on, without those that don't move forward. */
function inOrder(found: Chapter[]): Chapter[] {
  const chapters: Chapter[] = [];
  for (const chapter of found) {
    const previous = chapters.at(-1);
    if (previous ? chapter.start > previous.start : chapter.start === 0) chapters.push(chapter);
  }
  return chapters;
}

function parseTimeFirst(line: string): Chapter | null {
  const match = TIME_FIRST.exec(line);
  if (!match) return null;
  const [, hours, minutes, seconds, title = ""] = match;
  return { start: toSeconds(hours, minutes, seconds), title: title.trim() };
}

function parseTimeLast(line: string): Chapter | null {
  const match = TIME_LAST.exec(line);
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  const title = line
    .slice(0, match.index)
    .replace(TITLE_PREFIX, "")
    .replace(/[\s\-–—:|.([]+$/, "");
  // A title that ends with a time means the line holds a range, such as `Open 9:00 - 17:00`.
  if (!/\p{L}/u.test(title) || /\d:\d\d$/.test(title)) return null;
  return { start: toSeconds(hours, minutes, seconds), title };
}

function toSeconds(hours = "0", minutes = "0", seconds = "0"): number {
  return (Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds);
}
