import { type App, expect, test } from "./support/app";
import {
  addShorts,
  caughtUp,
  expectOnScreen,
  feedVideos,
  hideWatched,
  jumpTo,
  keepOnlyShorts,
} from "./support/feed";
import { sync } from "./support/pages";
import { waitForVideo } from "./support/youtube";

// The feed is a clip, a Short, and then two more clips of the first one's video.
test.use({ seed: ["@veritasium"] });

const SHORT = "Why Gravity is NOT a Force #shorts";

/** Waits until this many videos and clips are saved as watched. */
async function expectWatched(app: App, expected: { videos: number; clips: number }) {
  const count = (table: string) => app.query(`SELECT id FROM ${table} WHERE watched = 1`).length;
  await expect
    .poll(() => ({ videos: count("videos"), clips: count("clips") }), { timeout: 10_000 })
    .toEqual(expected);
}

test("A18: an item is marked as watched after 2 seconds on screen", async ({ app, page }) => {
  await sync(page);
  await page.goto("/");
  await waitForVideo(page, "vid00000004");
  await page.keyboard.press("ArrowDown");

  // The clip was on screen too briefly to count.
  await expectWatched(app, { videos: 1, clips: 0 });
  expect(app.query("SELECT title FROM videos WHERE watched = 1")).toEqual([{ title: SHORT }]);
  await page.keyboard.press("ArrowUp");
  await expectWatched(app, { videos: 1, clips: 1 });

  // Syncing again doesn't forget what was watched.
  await sync(page);
  await expectWatched(app, { videos: 1, clips: 1 });

  await page.reload();
  const marks = page.getByRole("article").getByText("Watched", { exact: true });
  await expect(marks).toHaveCount(2);
  await expect(marks.first()).toBeInViewport({ ratio: 1 });
  const markOf = (index: number) =>
    page.getByRole("article").nth(index).getByText("Watched", { exact: true });
  await expect(markOf(0)).toHaveCount(1);
  await expect(markOf(1)).toHaveCount(1);
});

test("A18: “Hide watched” filters out watched Shorts and clips", async ({ app, page }) => {
  await sync(page);
  app.execute(`
    UPDATE videos SET watched = 1 WHERE title = '${SHORT}';
    UPDATE clips SET watched = 1 WHERE title = 'The Experiment'`);
  await page.goto("/");
  const items = page.getByRole("article");
  await expect(items).toHaveCount(4);
  await expect(hideWatched(page)).not.toBeChecked();
  await jumpTo(page, 3);

  await hideWatched(page).tap();
  await expect(hideWatched(page)).toBeChecked();
  await expect(items).toHaveCount(2);
  await expect(items.filter({ hasText: SHORT })).toHaveCount(0);
  await expect(items.filter({ hasText: "The Experiment" })).toHaveCount(0);
  await expectOnScreen(page, 0);

  await hideWatched(page).tap();
  await expect(hideWatched(page)).not.toBeChecked();
  await expect(items).toHaveCount(4);
});

test("A18: with everything watched and hidden, the user is caught up", async ({ app, page }) => {
  await sync(page);
  app.execute("UPDATE videos SET watched = 1; UPDATE clips SET watched = 1");
  await page.goto("/");
  await hideWatched(page).tap();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(caughtUp(page)).toBeInViewport();
});

test("A18: watching while “Hide watched” is on doesn't move or skip videos", async ({
  app,
  page,
}) => {
  await sync(page);
  keepOnlyShorts(app);
  const added = addShorts(app, 14);
  await page.goto("/");
  await hideWatched(page).tap();
  await expect(hideWatched(page)).toBeChecked();

  // The feed keeps the videos that were watched since it loaded.
  for (const index of [0, 1, 2]) {
    await jumpTo(page, index);
    await expectWatched(app, { videos: index + 1, clips: 0 });
  }
  await expectOnScreen(page, 2);
  const items = page.getByRole("article");
  await expect(items).toHaveCount(10);

  // It carries on where it left off, although there are fewer unwatched videos now.
  await jumpTo(page, 7);
  await expect(items).toHaveCount(15);
  expect(await feedVideos(app, page)).toEqual([...added, SHORT]);
});
