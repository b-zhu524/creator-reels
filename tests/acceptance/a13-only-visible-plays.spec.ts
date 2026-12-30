import { expect, test } from "./support/app";
import { SHORTS, expectOnlyPlaying, keepOnlyShorts, swipe } from "./support/feed";
import { sync } from "./support/pages";
import { playedRuns } from "./support/youtube";

test("A13: only the visible video plays, by itself and muted", async ({ app, page }) => {
  await sync(page);
  keepOnlyShorts(app);
  await page.goto("/");

  await expectOnlyPlaying(page, SHORTS[0], "muted");
  const [firstRun] = await playedRuns(page);
  expect(firstRun?.from, "a Short starts at its beginning").toBeLessThan(0.25);

  await page.keyboard.press("ArrowDown");
  await expectOnlyPlaying(page, SHORTS[1], "muted");
  await swipe(page, "up");
  await expectOnlyPlaying(page, SHORTS[2], "muted");
  await swipe(page, "down");
  await expectOnlyPlaying(page, SHORTS[1], "muted");

  // Nothing played before it was on screen, not even for a moment.
  const order = (await playedRuns(page)).map(({ videoId }) => videoId);
  expect(order).toEqual([SHORTS[0], SHORTS[1], SHORTS[2], SHORTS[1]]);
});
