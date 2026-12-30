import { expect, test } from "./support/app";
import { clickAndSave, creatorRow, creatorRows, feedItems, sync } from "./support/pages";

test.use({ seed: ["@veritasium", "@Vsauce"] });

test("A3: a removed creator leaves the list for good", async ({ page }) => {
  await sync(page);
  await page.goto("/creators");
  await clickAndSave(page, creatorRow(page, "Vsauce").getByRole("button", { name: "Remove" }));
  await expect(creatorRow(page, "Vsauce")).toHaveCount(0);

  await page.reload();
  await expect(creatorRow(page, "Veritasium")).toBeVisible();
  await expect(creatorRows(page)).toHaveCount(1);
});

test("A3: removing a creator removes their videos from the feed", async ({ page }) => {
  await sync(page);
  await page.goto("/");
  await expect(feedItems(page, "Vsauce")).not.toHaveCount(0);

  await page.goto("/creators");
  await clickAndSave(page, creatorRow(page, "Vsauce").getByRole("button", { name: "Remove" }));
  await expect(creatorRow(page, "Vsauce")).toHaveCount(0);

  await page.goto("/");
  await expect(feedItems(page, "Veritasium")).not.toHaveCount(0);
  await expect(feedItems(page, "Vsauce")).toHaveCount(0);
});
