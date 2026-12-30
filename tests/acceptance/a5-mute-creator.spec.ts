import { expect, test } from "./support/app";
import { clickAndSave, creatorRow, feedItems, sync } from "./support/pages";

test.use({ seed: ["@veritasium", "@Vsauce"] });

test("A5: a muted creator stays in the list and the choice is saved", async ({ page }) => {
  await sync(page);
  await page.goto("/creators");
  const muted = creatorRow(page, "Vsauce").getByRole("switch", { name: "Muted" });
  await expect(muted).not.toBeChecked();
  await clickAndSave(page, muted);
  await expect(muted).toBeChecked();

  await page.reload();
  await expect(muted).toBeChecked();
  await expect(
    creatorRow(page, "Veritasium").getByRole("switch", { name: "Muted" }),
  ).not.toBeChecked();
});

test("A5: muting hides a creator from the feed until they are unmuted", async ({ page }) => {
  await sync(page);
  const muted = creatorRow(page, "Vsauce").getByRole("switch", { name: "Muted" });

  await page.goto("/creators");
  await clickAndSave(page, muted);
  await expect(muted).toBeChecked();
  await page.goto("/");
  await expect(feedItems(page, "Veritasium")).not.toHaveCount(0);
  await expect(feedItems(page, "Vsauce")).toHaveCount(0);

  await page.goto("/creators");
  await clickAndSave(page, muted);
  await expect(muted).not.toBeChecked();
  await page.goto("/");
  await expect(feedItems(page, "Vsauce")).not.toHaveCount(0);
});
