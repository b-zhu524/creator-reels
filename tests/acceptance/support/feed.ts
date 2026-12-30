import type { Page } from "@playwright/test";
import { type App, expect } from "./app";
import { playedRuns } from "./youtube";

/** The Shorts of the three default creators, in feed order. */
export const SHORTS = ["vid00000001", "vid00000003", "vid00000002"] as const;

/** Deletes every clip, so that the feed holds nothing but Shorts. */
export const keepOnlyShorts = (app: App): void => app.execute("DELETE FROM clips");

/** The positions in the feed of the items that fill the screen exactly: one, or none mid-scroll. */
const itemsFillingScreen = (page: Page): Promise<number[]> =>
  page.getByRole("article").evaluateAll(
    (items, screen) =>
      items.flatMap((item, index) => {
        const { left, top, width, height } = item.getBoundingClientRect();
        const offsets = [left, top, width - screen.width, height - screen.height];
        return offsets.every((offset) => Math.abs(offset) <= 1) ? [index] : [];
      }),
    { width: 390, height: 844 },
  );

/** Waits until this item (0 is the first) fills the screen, then checks that it stays there. */
export async function expectOnScreen(page: Page, index: number): Promise<void> {
  await expect.poll(() => itemsFillingScreen(page), `item ${index} fills the screen`).toEqual([index]);
  await page.waitForTimeout(600);
  expect(await itemsFillingScreen(page), `item ${index} stays on screen`).toEqual([index]);
}

/** Flicks a finger over most of the screen in 50ms. Swiping up shows the next item. */
export async function swipe(page: Page, direction: "up" | "down"): Promise<void> {
  const [from, to] = direction === "up" ? [700, 150] : [150, 700];
  const steps = 5;
  const startedAt = Date.now() / 1000;
  const client = await page.context().newCDPSession(page);
  // The timestamps set the speed of the flick, however long sending the events takes.
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", step: number, y?: number) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      timestamp: startedAt + step * 0.01,
      touchPoints: y === undefined ? [] : [{ x: 195, y }],
    });

  await touch("touchStart", 0, from);
  for (let step = 1; step <= steps; step++) {
    await touch("touchMove", step, from + ((to - from) * step) / steps);
  }
  await touch("touchEnd", steps);
  await client.detach();
}

/** What is playing right now. */
async function playing(page: Page): Promise<{ videoId: string; muted: boolean }[]> {
  const runs = await playedRuns(page);
  return runs
    .filter((run) => run.stoppedAt === null)
    .map(({ videoId, muted }) => ({ videoId, muted }));
}

/** Waits until this is all that is playing, then checks that it stays that way. */
async function expectPlaying(
  page: Page,
  expected: { videoId: string; muted: boolean }[],
): Promise<void> {
  await expect.poll(() => playing(page)).toEqual(expected);
  await page.waitForTimeout(500);
  expect(await playing(page)).toEqual(expected);
}

export const expectOnlyPlaying = (
  page: Page,
  videoId: string,
  sound: "muted" | "with sound",
): Promise<void> => expectPlaying(page, [{ videoId, muted: sound === "muted" }]);

export const expectNothingPlaying = (page: Page): Promise<void> => expectPlaying(page, []);
