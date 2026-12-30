import { expect, test } from "./support/app";
import { creatorRows, submitCreator } from "./support/pages";

const badInputs = {
  "an unknown handle": "@this-channel-does-not-exist-404",
  "a non-YouTube URL": "https://vimeo.com/76979871",
};

for (const [kind, input] of Object.entries(badInputs)) {
  test(`A4: ${kind} shows an inline error and saves nothing`, async ({ page }) => {
    await page.goto("/creators");
    await expect(creatorRows(page)).toHaveCount(3);
    await submitCreator(page, input);

    // Scoped to <main> because Next.js adds its own empty alert element to every page.
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(/\w/);
    await expect(creatorRows(page)).toHaveCount(3);

    await page.reload();
    await expect(creatorRows(page)).toHaveCount(3);
  });
}
