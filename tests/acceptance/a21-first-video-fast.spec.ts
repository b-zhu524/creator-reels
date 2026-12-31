import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import { sync } from "./support/pages";

/** Seconds from the start of the page load until a video is playing in the middle of the screen. */
async function secondsToFirstVideo(page: Page): Promise<number> {
  const seconds = await page.waitForFunction(() => {
    const isPlaying = window.fakeYouTubeRuns?.().some((run) => run.stoppedAt === null);
    const isShown = [...document.querySelectorAll("iframe")].some((player) => {
      const { top, bottom } = player.getBoundingClientRect();
      const inMiddle = top < innerHeight / 2 && bottom > innerHeight / 2;
      return inMiddle && player.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    });
    return isPlaying && isShown && performance.now() / 1000;
  });
  return Number(await seconds.jsonValue());
}

test("A21: the first video is visible and playing within 2.5 seconds", async ({ app, page }) => {
  await sync(page);
  // The first visit after a restart is the slowest one.
  await app.restart();
  await page.goto("/", { waitUntil: "commit" });
  expect(await secondsToFirstVideo(page), "on the first visit").toBeLessThan(2.5);

  await page.reload({ waitUntil: "commit" });
  expect(await secondsToFirstVideo(page), "on the next visit").toBeLessThan(2.5);
});
