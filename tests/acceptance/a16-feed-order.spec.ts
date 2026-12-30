import { expect, test } from "./support/app";
import { feedVideos, jumpTo } from "./support/feed";
import { sync } from "./support/pages";

const LECTURE = "Lecture 12: Graph Algorithms";
const THINKING = "The Science of Thinking";
const BLUE = "What If Everything Was Blue?";
const GRAVITY = "Why Gravity is NOT a Force #shorts";
const BIG_O = "Quick concept: Big O notation";
const FACT = "A mind-blowing fact in 90 seconds";

test("A16: newest first, without two clips of one video in a row", async ({ app, page }) => {
  await sync(page);
  await page.goto("/");
  await jumpTo(page, 7);
  await expect(page.getByRole("article")).toHaveCount(12);

  expect(await feedVideos(app, page)).toEqual([
    LECTURE,
    THINKING,
    LECTURE,
    THINKING,
    LECTURE,
    THINKING,
    BLUE,
    // From here on, older Shorts keep the last clips apart.
    GRAVITY,
    BLUE,
    BIG_O,
    BLUE,
    FACT,
  ]);
});

test.describe("with one creator", () => {
  test.use({ seed: ["@veritasium"] });

  test("A16: a clip is as old as its video", async ({ app, page }) => {
    await sync(page);
    // Newer than the long video, but older than the clips that were just made from it.
    const published = Date.parse("2026-11-25T12:00:00Z");
    app.execute(`UPDATE videos SET published_at = ${published} WHERE kind = 'short'`);
    await page.goto("/");
    await expect(page.getByRole("article")).toHaveCount(4);
    expect(await feedVideos(app, page)).toEqual([GRAVITY, THINKING, THINKING, THINKING]);
  });
});

test.describe("with several videos by one creator", () => {
  test.use({ seed: ["@clipschannel", "@veritasium"] });

  test("A16: a creator never has three items in a row", async ({ app, page }) => {
    await sync(page);
    app.execute(`
      DELETE FROM clips WHERE video_id IN (SELECT id FROM videos WHERE title = '${THINKING}')`);
    await page.goto("/");
    await expect(page.getByRole("article")).toHaveCount(4);

    // Without the limit, the second clip about bridges would come before the older Short.
    expect(await feedVideos(app, page)).toEqual([
      "How Bridges Stay Up",
      "Four Minutes in the Workshop",
      GRAVITY,
      "How Bridges Stay Up",
    ]);
  });
});
