import type { ClipStrategy, Reel, VideoSignals } from "../types.ts";

// The v1 algorithm from CLIPPING.md §2. A change to what it returns needs a new version.
const NAME = "heuristic";
const VERSION = 1;

const CLIP_LEN = 45;
const MAX_REELS = 3;
const LEAD_IN = 8;
const MIN_CHAPTER_SEC = 20;
const SKIPPED_TITLE =
  /intro|outro|sponsor|ad\b|advert|subscribe|patreon|merch|credits|end ?screen|housekeeping/i;

/** Without usable chapters, videos shorter than this get one clip instead of three. */
const SHORT_VIDEO_SEC = 6 * 60;

type Chapter = { title: string; start: number; end: number };

/** Clips the longest chapters, or fixed positions if there are no usable chapters. */
export const heuristic: ClipStrategy = {
  name: NAME,
  version: VERSION,
  async generate(input, opts) {
    const maxReels = Math.min(opts.maxReels, MAX_REELS);
    const chapters = usableChapters(input);
    return chapters.length > 0
      ? longest(chapters, maxReels).map(chapterReel)
      : windowReels(input).slice(0, maxReels);
  },
};

/** The chapters worth clipping. None if the video has fewer than 2 chapters to begin with. */
function usableChapters({ chapters, durationSec }: VideoSignals): Chapter[] {
  const inside = chapters.filter(({ start }) => start < durationSec);
  if (inside.length < 2) return [];
  return inside
    .map(({ title, start }, i) => ({ title, start, end: inside[i + 1]?.start ?? durationSec }))
    .filter((c) => !SKIPPED_TITLE.test(c.title) && length(c) >= MIN_CHAPTER_SEC);
}

/** The longest chapters, in video-time order. The earlier of two equally long ones wins. */
function longest(chapters: Chapter[], count: number): Chapter[] {
  return [...chapters]
    .sort((a, b) => length(b) - length(a) || a.start - b.start)
    .slice(0, count)
    .sort((a, b) => a.start - b.start);
}

function length({ start, end }: Chapter): number {
  return end - start;
}

/** Starts a little into the chapter, to skip the "so, next…". */
function chapterReel(chapter: Chapter): Reel {
  const start = chapter.start + Math.min(LEAD_IN, length(chapter) / 10);
  return reel(chapter.title, start, Math.min(start + CLIP_LEN, chapter.end));
}

function windowReels({ title, durationSec }: VideoSignals): Reel[] {
  const windowAt = (percent: number, reelTitle: string) => {
    const start = (durationSec * percent) / 100;
    return reel(reelTitle, start, start + CLIP_LEN);
  };
  if (durationSec < SHORT_VIDEO_SEC) return [windowAt(20, title)];
  return [20, 50, 75].map((percent, i) => windowAt(percent, `${title} · part ${i + 1}`));
}

function reel(title: string, start: number, end: number): Reel {
  return { title, segments: [{ start, end }], strategy: NAME, strategyVersion: VERSION };
}
