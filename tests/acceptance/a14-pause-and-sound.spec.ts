import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import {
  SHORTS,
  expectNothingPlaying,
  expectOnlyPlaying,
  keepOnlyShorts,
} from "./support/feed";
import { sync } from "./support/pages";
import { playedRuns } from "./support/youtube";

test.beforeEach(async ({ app, page }) => {
  await sync(page);
  keepOnlyShorts(app);
  await page.goto("/");
  await expectOnlyPlaying(page, SHORTS[0], "muted");
});

const tapVideo = (page: Page) => page.touchscreen.tap(195, 422);

const soundButton = (page: Page, name: "Mute" | "Unmute") =>
  page.getByRole("button", { name, exact: true });

test("A14: a tap pauses the video, and another resumes it", async ({ page }) => {
  await tapVideo(page);
  await expectNothingPlaying(page);
  await tapVideo(page);
  await expectOnlyPlaying(page, SHORTS[0], "muted");

  const [before, after] = await playedRuns(page);
  if (!before || !after) throw new Error("The video should have played twice");
  expect(Math.abs(after.from - before.to), "resumes where it was paused").toBeLessThan(0.5);
});

test("A14: the next video plays even if the last one was paused", async ({ page }) => {
  await tapVideo(page);
  await expectNothingPlaying(page);
  await page.keyboard.press("ArrowDown");
  await expectOnlyPlaying(page, SHORTS[1], "muted");
});

test("A14: the sound button works on every video", async ({ page }) => {
  await soundButton(page, "Unmute").tap();
  await expectOnlyPlaying(page, SHORTS[0], "with sound");
  await page.keyboard.press("ArrowDown");
  await expectOnlyPlaying(page, SHORTS[1], "with sound");

  await soundButton(page, "Mute").tap();
  await expectOnlyPlaying(page, SHORTS[1], "muted");
  await page.keyboard.press("ArrowUp");
  await expectOnlyPlaying(page, SHORTS[0], "muted");
  await expect(soundButton(page, "Unmute")).toHaveCount(1);
  await expect(soundButton(page, "Mute")).toHaveCount(0);
});

test("A14: the sound choice is remembered", async ({ page }) => {
  await soundButton(page, "Unmute").tap();
  await expectOnlyPlaying(page, SHORTS[0], "with sound");

  // Browsers block autoplay with sound, so the first video has to start muted.
  await page.reload();
  await expectOnlyPlaying(page, SHORTS[0], "muted");
  await page.keyboard.press("ArrowDown");
  await expectOnlyPlaying(page, SHORTS[1], "with sound");

  await soundButton(page, "Mute").tap();
  await expectOnlyPlaying(page, SHORTS[1], "muted");
  await page.reload();
  await expectOnlyPlaying(page, SHORTS[0], "muted");
  await page.keyboard.press("ArrowDown");
  await expectOnlyPlaying(page, SHORTS[1], "muted");
});
