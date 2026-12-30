import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import {
  addShorts,
  caughtUp,
  expectOnScreen,
  expectOnlyPlaying,
  feedVideos,
  hideWatched,
  jumpTo,
  keepOnlyShorts,
} from "./support/feed";
import { clickAndSave, creatorRow, feedItems, sync } from "./support/pages";

const filter = (page: Page) => page.getByRole("group", { name: "Filter by creator" });
const chips = (page: Page) => filter(page).getByRole("button");
const chip = (page: Page, name: string) =>
  filter(page).getByRole("button", { name, exact: true });
const chosenChip = (page: Page) => filter(page).getByRole("button", { pressed: true });

test("A19: a chip shows one creator alone", async ({ page }) => {
  await sync(page);
  await page.goto("/");
  await expect(chips(page)).toHaveCount(4);
  for (const name of ["All", "Veritasium", "Vsauce", "MIT OpenCourseWare"]) {
    await expect(chip(page, name)).toBeVisible();
  }
  await expect(chosenChip(page)).toHaveText("All");
  await jumpTo(page, 3);

  // This creator's Short is the last of 12 items, so it wasn't loaded before.
  await chip(page, "Vsauce").tap();
  await expect(chosenChip(page)).toHaveText("Vsauce");
  await expect(page.getByRole("article")).toHaveCount(4);
  await expect(feedItems(page, "Vsauce")).toHaveCount(4);
  await expectOnScreen(page, 0);

  // Only one chip applies at a time.
  await chip(page, "Veritasium").tap();
  await expect(chosenChip(page)).toHaveText("Veritasium");
  await expect(feedItems(page, "Vsauce")).toHaveCount(0);
  await expect(feedItems(page, "Veritasium")).toHaveCount(4);

  await chip(page, "All").tap();
  await expect(chosenChip(page)).toHaveText("All");
  await expect(page.getByRole("article")).toHaveCount(10);
});

test("A19: the chosen creator's first video plays, and the old one stops", async ({
  app,
  page,
}) => {
  await sync(page);
  keepOnlyShorts(app);
  await page.goto("/");
  await expectOnlyPlaying(page, "vid00000001", "muted");
  await chip(page, "Vsauce").tap();
  await expectOnlyPlaying(page, "vid00000002", "muted");
});

test.describe("with two creators", () => {
  test.use({ seed: ["@veritasium", "@Vsauce"] });

  test("A19: one creator's feed loads more as the user scrolls", async ({ app, page }) => {
    await sync(page);
    keepOnlyShorts(app);
    const added = addShorts(app, 24);
    await page.goto("/");
    await chip(page, "Vsauce").tap();
    await expect(feedItems(page, "Vsauce")).toHaveCount(10);
    await expect(feedItems(page, "Veritasium")).toHaveCount(0);

    await jumpTo(page, 7);
    await expect(page.getByRole("article")).toHaveCount(13);
    // The added Shorts take turns between the creators, starting with Veritasium.
    expect(await feedVideos(app, page)).toEqual([
      ...added.filter((_, index) => index % 2 === 1),
      "A mind-blowing fact in 90 seconds",
    ]);
    await jumpTo(page, 12);
    await page.keyboard.press("ArrowDown");
    await expect(caughtUp(page)).toBeInViewport();
  });

  test("A19: a chip and “Hide watched” work together", async ({ app, page }) => {
    await sync(page);
    app.execute("UPDATE videos SET watched = 1 WHERE kind = 'short'");
    await page.goto("/");
    await chip(page, "Vsauce").tap();
    await expect(feedItems(page, "Vsauce")).toHaveCount(4);
    await hideWatched(page).tap();
    await expect(page.getByRole("article")).toHaveCount(3);
    await expect(feedItems(page, "Vsauce")).toHaveCount(3);
    await expect(chosenChip(page)).toHaveText("Vsauce");

    await chip(page, "All").tap();
    await expect(page.getByRole("article")).toHaveCount(6);
    await expect(hideWatched(page)).toBeChecked();
  });

  test("A19: a muted creator has no chip", async ({ page }) => {
    await sync(page);
    await page.goto("/creators");
    const muted = creatorRow(page, "Vsauce").getByRole("switch", { name: "Muted" });
    await clickAndSave(page, muted);
    await expect(muted).toBeChecked();

    await page.goto("/");
    await expect(chip(page, "Veritasium")).toBeVisible();
    await expect(chips(page)).toHaveCount(2);
  });
});
