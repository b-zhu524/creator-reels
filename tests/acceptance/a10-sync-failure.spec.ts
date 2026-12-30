import { expect, test } from "./support/app";
import { creatorRow, sync } from "./support/pages";

// The failing channel is first and in the middle of the list, so stopping early would show.
test.use({ seed: ["@failingchannel", "@Vsauce", "@this-channel-does-not-exist-404", "@veritasium"] });

test("A10: one creator's failure is recorded and doesn't stop the others", async ({ app, page }) => {
  await sync(page);

  expect(app.query("SELECT title FROM videos ORDER BY title")).toEqual([
    { title: "A mind-blowing fact in 90 seconds" },
    { title: "The Science of Thinking" },
    { title: "What If Everything Was Blue?" },
    { title: "Why Gravity is NOT a Force #shorts" },
  ]);
  const errors = app.query("SELECT last_error FROM creators").map((creator) => creator.last_error);
  expect(errors.filter((error) => error === null)).toHaveLength(2);
  expect(errors.filter((error) => typeof error === "string" && error !== "")).toHaveLength(2);
});

test("A10: /creators shows the error on the creators that failed", async ({ page }) => {
  await sync(page);
  await page.goto("/creators");

  const error = /sync failed/i;
  await expect(creatorRow(page, "Fixture Failing Channel")).toContainText(error);
  await expect(creatorRow(page, "@this-channel-does-not-exist-404")).toContainText(error);
  for (const name of ["Vsauce", "Veritasium"]) {
    await expect(creatorRow(page, name)).toBeVisible();
    await expect(creatorRow(page, name)).not.toContainText(error);
  }
});
