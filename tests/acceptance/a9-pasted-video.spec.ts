import { expect, test } from "./support/app";
import { clickAndSave, creatorRow, sync } from "./support/pages";

test.use({ seed: ["@veritasium", "@Vsauce"] });

const posts = {
  TikTok: {
    url: "https://www.tiktok.com/@fixture.creator/video/7123456789012345678",
    title: "A short clip from a fixture TikTok creator",
  },
  Instagram: {
    url: "https://www.instagram.com/reel/CFixtureReel01/",
    title: "A short clip from a fixture Instagram creator",
  },
};

for (const [platform, { url, title }] of Object.entries(posts)) {
  test(`A9: a pasted ${platform} URL appears in the feed under its creator`, async ({ app, page }) => {
    await sync(page);
    await page.goto("/creators");
    const row = creatorRow(page, "Vsauce");
    await row.getByRole("textbox", { name: "TikTok or Instagram URL" }).fill(url);
    await clickAndSave(page, row.getByRole("button", { name: "Add video" }));

    // A later sync must leave the pasted video alone.
    await sync(page);
    const saved = app.query("SELECT title FROM videos WHERE kind = 'embed'");
    expect(saved).toEqual([{ title }]);

    await page.goto("/");
    const item = page.getByRole("article").filter({ hasText: title });
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("Vsauce");
    const link = item.getByRole("link", { name: `Watch on ${platform}` });
    await expect(link).toHaveAttribute("href", url);
  });
}
