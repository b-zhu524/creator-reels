// Decides what a key press or a turn of the wheel does in the feed. Pure: `useFeedSteps` does the scrolling,
// and `usePauseKey` the pausing.

/** One item on, one item back, or stay. */
export type Step = 1 | -1 | 0;

/** Wheel events closer together than this are one turn. A trackpad sends one every few milliseconds. */
const TURN_GAP_MS = 300;

type Key = Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">;

const isShortcut = ({ altKey, ctrlKey, metaKey, shiftKey }: Key): boolean =>
  altKey || ctrlKey || metaKey || shiftKey;

export function keyStep(press: Key): Step {
  if (isShortcut(press)) return 0;
  if (press.key === "ArrowDown") return 1;
  if (press.key === "ArrowUp") return -1;
  return 0;
}

/** Whether this key pauses or resumes the video. */
export const isPauseKey = (press: Key): boolean => press.key === " " && !isShortcut(press);

/** Only the first event of a turn moves the feed. `previousAt` is the time of the event before, if any. */
export function wheelStep(
  { deltaY, timeStamp }: Pick<WheelEvent, "deltaY" | "timeStamp">,
  previousAt: number | null,
): Step {
  if (previousAt !== null && timeStamp - previousAt < TURN_GAP_MS) return 0;
  return deltaY > 0 ? 1 : deltaY < 0 ? -1 : 0;
}

type Place = {
  /** How far the feed is scrolled, in items. Not a whole number while it moves. */
  position: number;
  /** The item it is moving to, or null if it isn't. */
  target: number | null;
  step: Step;
  count: number;
};

export function nextIndex({ position, target, step, count }: Place): number {
  const from = target ?? Math.round(position);
  return Math.min(Math.max(from + step, 0), count - 1);
}

/** Whether the feed is at this item. Browsers can round the scroll position, so it may be a fraction off. */
export const hasArrived = (position: number, target: number): boolean =>
  Math.abs(position - target) < 0.01;
