import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import { creatorRow, feedItems, selectAndSave, sync } from "./support/pages";

// Each of these creators has one Short and one long video, which makes three clips.
test.use({ seed: ["@veritasium", "@Vsauce"] });

const feedMix = (page: Page, creator: string) =>
  creatorRow(page, creator).getByRole("combobox", { name: "Feed mix" });

const chosenMix = (page: Page, creator: string) =>
  feedMix(page, creator).locator("option:checked");

async function expectInFeed(page: Page, creator: string, count: { shorts: number; clips: number }) {
  const items = feedItems(page, creator);
  await expect(items).toHaveCount(count.shorts + count.clips);
  await expect(items.filter({ hasText: "Clip · from" })).toHaveCount(count.clips);
}

test("C9: each creator has a feed mix, and the choice is saved", async ({ page }) => {
  await page.goto("/creators");
  await expect(feedMix(page, "Vsauce").locator("option")).toHaveText([
    "Shorts + clips",
    "Shorts only",
    "Clips only",
  ]);
  await expect(chosenMix(page, "Vsauce")).toHaveText("Shorts + clips");

  for (const choice of ["Shorts only", "Clips only", "Shorts + clips"]) {
    await selectAndSave(page, feedMix(page, "Vsauce"), choice);
    await page.reload();
    await expect(chosenMix(page, "Vsauce")).toHaveText(choice);
    await expect(chosenMix(page, "Veritasium")).toHaveText("Shorts + clips");
  }
});

test("C9: the feed follows each creator's mix", async ({ page }) => {
  await sync(page);
  await page.goto("/");
  await expectInFeed(page, "Veritasium", { shorts: 1, clips: 3 });
  await expectInFeed(page, "Vsauce", { shorts: 1, clips: 3 });

  await page.goto("/creators");
  await selectAndSave(page, feedMix(page, "Veritasium"), "Shorts only");
  await page.goto("/");
  await expectInFeed(page, "Veritasium", { shorts: 1, clips: 0 });
  await expectInFeed(page, "Vsauce", { shorts: 1, clips: 3 });

  await page.goto("/creators");
  await selectAndSave(page, feedMix(page, "Vsauce"), "Clips only");
  await page.goto("/");
  await expectInFeed(page, "Veritasium", { shorts: 1, clips: 0 });
  await expectInFeed(page, "Vsauce", { shorts: 0, clips: 3 });

  // Nothing was deleted: the hidden videos come back.
  await page.goto("/creators");
  await selectAndSave(page, feedMix(page, "Veritasium"), "Shorts + clips");
  await page.goto("/");
  await expectInFeed(page, "Veritasium", { shorts: 1, clips: 3 });
});
