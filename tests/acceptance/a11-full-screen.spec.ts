import { expect, test } from "./support/app";
import { expectOnScreen, keepOnlyShorts } from "./support/feed";
import { sync } from "./support/pages";

test("A11: one item fills the screen, and scrolling snaps to the nearest one", async ({ page }) => {
  await sync(page);
  await page.goto("/");
  await expectOnScreen(page, 0);

  /** Scrolls the feed by this share of the screen height and returns its `scroll-snap-type`. */
  const scrollBy = (screens: number) =>
    page
      .getByRole("article")
      .first()
      .evaluate((item, share) => {
        let scroller = item.parentElement;
        while (scroller && getComputedStyle(scroller).scrollSnapType === "none") {
          scroller = scroller.parentElement;
        }
        scroller?.scrollTo({ top: scroller.scrollTop + innerHeight * share, behavior: "instant" });
        return scroller && getComputedStyle(scroller).scrollSnapType;
      }, screens);

  expect(await scrollBy(0.7)).toBe("y mandatory");
  await expectOnScreen(page, 1);
  await scrollBy(0.3);
  await expectOnScreen(page, 1);
});

test("A11: a Short's player is full-screen and vertical", async ({ app, page }) => {
  await sync(page);
  keepOnlyShorts(app);
  await page.goto("/");

  const playerSize = () =>
    page.locator("iframe").evaluateAll((players) => {
      const box = players
        .map((player) => player.getBoundingClientRect())
        .find(({ top, bottom }) => top < innerHeight / 2 && bottom > innerHeight / 2);
      return { width: box?.width ?? 0, height: box?.height ?? 0 };
    });
  await expect.poll(async () => (await playerSize()).width).toBeGreaterThanOrEqual(389);
  // 9:16 at the full width of the screen is 693px tall.
  expect((await playerSize()).height).toBeGreaterThanOrEqual(692);
});
