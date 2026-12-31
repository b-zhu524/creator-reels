import type { VideoSignals } from "./types.ts";

type Chapter = VideoSignals["chapters"][number];

/** A line such as `0:00 Title`, `[0:00] Title`, `- 0:00 - Title` or `1:02:03 Title`. */
const CHAPTER_LINE =
  /^[\s\-–—•*]*[[(]?(?:(\d{1,2}):(?=[0-5]\d:))?(\d{1,3}):([0-5]\d)(?!:?\d)[\])\s\-–—:|]+([^\])\s\-–—:|].*)/;

/**
 * The chapters listed in a video's description, or none unless there are at least 2 and the first
 * is at 0:00. A line whose time isn't after the previous chapter's is ignored.
 */
export function parseChapters(description: string): Chapter[] {
  const chapters: Chapter[] = [];
  for (const line of description.split(/\r?\n/)) {
    const chapter = parseLine(line);
    if (!chapter) continue;
    const previous = chapters.at(-1);
    if (previous ? chapter.start > previous.start : chapter.start === 0) chapters.push(chapter);
  }
  return chapters.length >= 2 ? chapters : [];
}

function parseLine(line: string): Chapter | null {
  const match = CHAPTER_LINE.exec(line);
  if (!match) return null;
  const [, hours = "0", minutes, seconds, title = ""] = match;
  return {
    start: (Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds),
    title: title.trim(),
  };
}
