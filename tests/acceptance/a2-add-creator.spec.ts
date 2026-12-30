import { expect, test } from "./support/app";
import { creatorRow, creatorRows, submitCreator } from "./support/pages";

const CHANNEL_ID = "UCdddddddddddddddddddd04";

const inputs = {
  handle: "@smallchannel",
  "handle URL": "https://www.youtube.com/@smallchannel",
  "channel URL": `https://www.youtube.com/channel/${CHANNEL_ID}`,
  "channel ID": CHANNEL_ID,
};

for (const [kind, input] of Object.entries(inputs)) {
  test(`A2: adds a creator by ${kind}`, async ({ app, page }) => {
    await page.goto("/creators");
    await expect(creatorRows(page)).toHaveCount(3);
    await submitCreator(page, input);

    const row = creatorRow(page, "Fixture Small Channel");
    await expect(row).toBeVisible();
    await expect(row.locator('img[src*="smallchannel"]')).toBeVisible();

    await page.reload();
    await expect(row).toBeVisible();
    await expect(creatorRows(page)).toHaveCount(4);
    const savedValues = app.query("SELECT * FROM creators").flatMap((saved) => Object.values(saved));
    expect(savedValues).toContain(CHANNEL_ID);
  });
}
