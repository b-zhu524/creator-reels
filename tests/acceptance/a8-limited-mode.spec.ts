import { expect, test } from "./support/app";
import { creatorRow, creatorRows, sync } from "./support/pages";

const badge = /limited mode/i;

test.describe("without an API key", () => {
  // Channel IDs, because a handle can't be resolved without the API.
  test.use({
    seed: ["UCaaaaaaaaaaaaaaaaaaaa01", "UCdddddddddddddddddddd04"],
    appEnv: { YOUTUBE_API_KEY: "" },
  });

  test("A8: sync reads the RSS feeds and stores videos to be played whole", async ({ app, page }) => {
    await sync(page);

    const titles = app.query("SELECT title FROM videos").map((video) => video.title);
    const numbered = (name: string, count: number) =>
      Array.from({ length: count }, (_, i) => `${name} ${i + 1}`);
    expect(titles.sort()).toEqual(
      [...numbered("Fixture RSS video", 15), ...numbered("Fixture small-channel video", 3)].sort(),
    );
    expect(app.query("SELECT DISTINCT kind, duration_sec, condense_status FROM videos")).toEqual([
      { kind: "short", duration_sec: null, condense_status: null },
    ]);
  });

  test("A8: /creators shows the limited mode badge", async ({ page }) => {
    await sync(page);
    await page.goto("/creators");
    await expect(creatorRow(page, "Veritasium")).toBeVisible();
    await expect(creatorRow(page, "Fixture Small Channel")).toBeVisible();
    await expect(page.getByText(badge)).toBeVisible();
  });
});

test("A8: there is no badge when an API key is set", async ({ page }) => {
  await page.goto("/creators");
  await expect(creatorRows(page)).toHaveCount(3);
  await expect(page.getByText(badge)).toHaveCount(0);
});
