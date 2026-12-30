import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import { keepOneClip } from "./support/clips";
import { sync } from "./support/pages";
import { playedRuns, waitForPlaybackIn } from "./support/youtube";

// This creator has no Shorts, so the one clip a test keeps is the whole feed.
test.use({ seed: ["@clipschannel"] });

const CLIP = "The Main Explanation";
const VIDEO_ID = "vid00000051";

/** Waits for this many finished runs, then checks each against the segment it should have played. */
async function expectPlayed(page: Page, segments: { start: number; end: number }[]) {
  const finishedRuns = async () =>
    (await playedRuns(page)).filter((run) => run.stoppedAt !== null).length;
  await expect.poll(finishedRuns, { timeout: 20_000 }).toBeGreaterThanOrEqual(segments.length);

  const runs = await playedRuns(page);
  let previousStop: number | null = null;
  for (const [i, { start, end }] of segments.entries()) {
    const run = runs[i];
    if (!run) throw new Error(`Run ${i + 1} is missing`);
    const label = `run ${i + 1} should play ${start}–${end}`;
    expect(run.videoId, label).toBe(VIDEO_ID);
    expect(Math.abs(run.from - start), `${label}: start`).toBeLessThan(0.25);
    // The app checks the time every 250ms, so it can't stop exactly at the end.
    expect(run.to, `${label}: end`).toBeGreaterThan(end - 0.5);
    expect(run.to, `${label}: end`).toBeLessThan(end + 0.75);
    if (previousStop !== null) {
      expect(run.startedAt - previousStop, `${label}: gap in ms`).toBeLessThan(500);
    }
    previousStop = run.stoppedAt;
  }
}

test("C6: segments play in array order, nothing else plays, and the clip loops", async ({
  app,
  page,
}) => {
  const first = { start: 300, end: 303 };
  const second = { start: 100, end: 102 };
  const third = { start: 200, end: 202 };
  await sync(page);
  keepOneClip(app, CLIP, [first, second, third]);

  await page.goto("/");
  await expectPlayed(page, [first, second, third, first, second]);
});

test("C6: a clip with one segment loops inside it", async ({ app, page }) => {
  const segment = { start: 300, end: 302 };
  await sync(page);
  keepOneClip(app, CLIP, [segment]);

  await page.goto("/");
  await expectPlayed(page, [segment, segment, segment]);
});

test("C6: a caption shows only while its segment plays", async ({ app, page }) => {
  await sync(page);
  keepOneClip(app, CLIP, [
    { start: 300, end: 304 },
    { start: 100, end: 104, caption: "Here is the twist" },
  ]);
  const caption = page.getByText("Here is the twist");

  await page.goto("/");
  await waitForPlaybackIn(page, 300.5, 302);
  await expect(caption).toBeHidden({ timeout: 1000 });
  await waitForPlaybackIn(page, 100.5, 102);
  await expect(caption).toBeVisible({ timeout: 1000 });
  await waitForPlaybackIn(page, 300.5, 302);
  await expect(caption).toBeHidden({ timeout: 1000 });
});
