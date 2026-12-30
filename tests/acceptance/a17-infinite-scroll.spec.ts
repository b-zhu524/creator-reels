import { expect, test } from "./support/app";
import { addShorts, caughtUp, feedVideos, jumpTo, keepOnlyShorts } from "./support/feed";
import { sync } from "./support/pages";

test.describe("with 22 videos", () => {
  test.use({ seed: ["@veritasium", "@Vsauce"] });

  test("A17: the next 10 videos load before the user reaches the end", async ({ app, page }) => {
    await sync(page);
    keepOnlyShorts(app);
    const added = addShorts(app, 20);
    await page.goto("/");
    const items = page.getByRole("article");
    await expect(items).toHaveCount(10);
    await page.waitForTimeout(500);
    await expect(items, "nothing more loads until it is needed").toHaveCount(10);

    await jumpTo(page, 7);
    await expect(items).toHaveCount(20);
    await expect(caughtUp(page)).not.toBeInViewport();

    await jumpTo(page, 17);
    await expect(items).toHaveCount(22);
    await expect(caughtUp(page)).not.toBeInViewport();
    expect(await feedVideos(app, page)).toEqual([
      ...added,
      "Why Gravity is NOT a Force #shorts",
      "A mind-blowing fact in 90 seconds",
    ]);

    await jumpTo(page, 21);
    await page.keyboard.press("ArrowDown");
    await expect(caughtUp(page)).toBeInViewport();
    await expect(items).toHaveCount(22);
  });
});

test.describe("with fewer than 10 videos", () => {
  test.use({ seed: ["@veritasium"] });

  test("A17: the end of a short feed says so too", async ({ page }) => {
    await sync(page);
    await page.goto("/");
    await expect(page.getByRole("article")).toHaveCount(4);
    await expect(caughtUp(page)).not.toBeInViewport();
    await jumpTo(page, 3);
    await page.keyboard.press("ArrowDown");
    await expect(caughtUp(page)).toBeInViewport();
  });
});
