import { expect, test } from "./support/app";
import { caughtUp, expectOnScreen, hideWatched, jumpTo } from "./support/feed";
import {
  clickAndSave,
  creatorRow,
  creatorRows,
  selectAndSave,
  submitCreator,
  sync,
} from "./support/pages";

// `support/app.ts` fails any test whose pages log an error. This one uses every page once, so that
// each is covered even where other specs only look at a part of it.
test.use({ seed: ["@veritasium", "@Vsauce"] });

test("A22: using every page logs no console errors", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.getByRole("main")).toBeVisible();

  await page.goto("/creators");
  await expect(creatorRows(page)).toHaveCount(2);
  await submitCreator(page, "@this-channel-does-not-exist-404");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/\w/);
  await submitCreator(page, "@smallchannel");
  await expect(creatorRows(page)).toHaveCount(3);
  await sync(page);
  await page.reload();
  const vsauce = creatorRow(page, "Vsauce");
  await selectAndSave(page, vsauce.getByRole("combobox", { name: "Feed mix" }), "Shorts only");
  await clickAndSave(page, vsauce.getByRole("switch", { name: "Muted" }));
  const small = creatorRow(page, "Fixture Small Channel");
  await clickAndSave(page, small.getByRole("button", { name: "Remove" }));
  await expect(creatorRows(page)).toHaveCount(2);

  // What is left is one creator's clip, Short, clip and clip.
  await page.goto("/");
  await expect(page.getByRole("article")).toHaveCount(4);
  await expectOnScreen(page, 0);
  await page.getByRole("button", { name: "Unmute" }).tap();
  await page.keyboard.press("ArrowDown");
  await expectOnScreen(page, 1);
  await jumpTo(page, 3);
  await page.keyboard.press("ArrowDown");
  await expect(caughtUp(page)).toBeInViewport();
  await page
    .getByRole("group", { name: "Filter by creator" })
    .getByRole("button", { name: "Veritasium" })
    .tap();
  await expectOnScreen(page, 0);
  await hideWatched(page).tap();
  await expect(hideWatched(page)).toBeChecked();
});
