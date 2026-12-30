import type { Page } from "@playwright/test";
import { type App, expect, test } from "./support/app";
import { keepOneClip } from "./support/clips";
import { clipEvents, expectEvents } from "./support/events";
import { sync } from "./support/pages";
import { playedRuns, waitForPlaybackIn, waitForVideo } from "./support/youtube";

// The feed starts with a clip, because this creator's long video is newer than their Short.
test.use({ seed: ["@veritasium"] });

const CLIP = "The Experiment";
const LONG_VIDEO_ID = "vid00000004";
const SHORT_ID = "vid00000001";

/** How many seconds of the long video have been played so far. */
async function secondsPlayed(page: Page): Promise<number> {
  const runs = (await playedRuns(page)).filter((run) => run.videoId === LONG_VIDEO_ID);
  return runs.reduce((total, run) => total + run.to - run.from, 0);
}

function watchedSeconds(app: App): number {
  const [watch] = clipEvents(app).filter(({ event }) => event === "watch");
  if (watch?.valueSec == null) throw new Error("There is no watch event with a value");
  return watch.valueSec;
}

test("C10: a clip watched to the end and again records its events", async ({ app, page }) => {
  const testStart = Date.now();
  await sync(page);
  keepOneClip(app, CLIP, [
    { start: 300, end: 301.5 },
    { start: 100, end: 101.5 },
  ]);
  // Events must copy these from the clip, not from the strategy the app runs now.
  app.execute("UPDATE clips SET strategy = 'other', strategy_version = 7");

  await page.goto("/");
  // Two segments, played twice, and then the first one again.
  await expect.poll(async () => (await playedRuns(page)).length, { timeout: 15_000 }).toBe(5);
  await waitForPlaybackIn(page, 300.5, 301.5);
  await page.keyboard.press("ArrowDown");
  await waitForVideo(page, SHORT_ID);
  const played = await secondsPlayed(page);

  // The Short that is on screen now isn't a clip, so it adds nothing.
  await expectEvents(app, { impression: 1, complete: 1, loop: 2, watch: 1 });
  // The player can overrun each segment by a little, which the app may or may not count.
  expect(Math.abs(watchedSeconds(app) - played), `${played}s were played`).toBeLessThan(1.5);

  const clipId = String(app.query("SELECT id FROM clips")[0]?.id);
  for (const event of clipEvents(app)) {
    expect(event).toMatchObject({ clipId, strategy: "other", strategyVersion: 7, clipSec: 3 });
    expect(event.at).toBeGreaterThanOrEqual(testStart);
    expect(event.at).toBeLessThanOrEqual(Date.now());
  }
});

test("C10: swiping away within 2s is a fast skip, and only seen clips count", async ({
  app,
  page,
}) => {
  await sync(page);
  await page.goto("/");
  await waitForVideo(page, LONG_VIDEO_ID);
  await page.keyboard.press("ArrowDown");
  await waitForVideo(page, SHORT_ID);
  // The feed holds two more clips further down, which haven't been on screen.
  await expectEvents(app, { impression: 1, watch: 1, skip_fast: 1 });
  expect(watchedSeconds(app)).toBeLessThan(2);

  await page.keyboard.press("ArrowUp");
  await expectEvents(app, { impression: 2, watch: 1, skip_fast: 1 });
  expect(new Set(clipEvents(app).map(({ clipId }) => clipId)).size).toBe(1);
});

test("C10: leaving the page saves how long the clip was watched", async ({ app, page }) => {
  await sync(page);
  keepOneClip(app, CLIP, [{ start: 300, end: 330 }]);
  await page.goto("/");
  await waitForPlaybackIn(page, 302.5, 330);
  const played = await secondsPlayed(page);
  await page.goto("/creators");

  await expectEvents(app, { impression: 1, watch: 1 });
  expect(Math.abs(watchedSeconds(app) - played), `${played}s were played`).toBeLessThan(1);
});

test("C10: “Watch full video” and the thumb buttons are recorded", async ({ app, page }) => {
  await sync(page);
  keepOneClip(app, CLIP, [{ start: 300, end: 330 }]);
  await page.goto("/");
  const card = page.getByRole("article").filter({ hasText: CLIP });
  const count = (name: string) => clipEvents(app).filter(({ event }) => event === name).length;

  await card.getByRole("button", { name: "Thumbs up" }).click();
  await expect.poll(() => count("thumb_up"), { timeout: 10_000 }).toBe(1);
  expect(count("thumb_down")).toBe(0);
  expect(count("open_full")).toBe(0);

  await card.getByRole("button", { name: "Thumbs down" }).click();
  await expect.poll(() => count("thumb_down"), { timeout: 10_000 }).toBe(1);

  await Promise.all([
    page.waitForEvent("popup"),
    card.getByRole("link", { name: "Watch full video" }).click(),
  ]);
  await expect.poll(() => count("open_full"), { timeout: 10_000 }).toBe(1);
  expect(count("thumb_up")).toBe(1);

  // Shorts aren't clips, so there is nothing to rate.
  const short = page.getByRole("article").filter({ hasText: "Why Gravity is NOT a Force" });
  await expect(short).toHaveCount(1);
  await expect(short.getByRole("button", { name: /^Thumbs/ })).toHaveCount(0);
});
