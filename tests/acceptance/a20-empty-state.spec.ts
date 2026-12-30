import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import { caughtUp } from "./support/feed";
import { clickAndSave, creatorRows } from "./support/pages";

const emptyState = (page: Page) => page.getByRole("heading", { name: "No creators yet" });

test.describe("with an empty creators.yaml", () => {
  test.use({ seed: [] });

  test("A20: without creators, the feed links to /creators", async ({ page }) => {
    await page.goto("/");
    await expect(emptyState(page)).toBeInViewport();
    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(caughtUp(page)).toHaveCount(0);

    await page.getByRole("link", { name: "Add creators" }).tap();
    await expect(page).toHaveURL("/creators");
    await expect(page.getByRole("textbox", { name: "YouTube channel" })).toBeVisible();
  });
});

test.describe("with one creator", () => {
  test.use({ seed: ["@veritasium"] });

  test("A20: the empty state appears once the last creator is removed", async ({ page }) => {
    // Nothing has been synced, but that isn't the same as having no creators.
    await page.goto("/");
    await expect(caughtUp(page)).toBeInViewport();
    await expect(emptyState(page)).toHaveCount(0);

    await page.goto("/creators");
    await clickAndSave(page, creatorRows(page).getByRole("button", { name: "Remove" }));
    await expect(creatorRows(page)).toHaveCount(0);
    await page.goto("/");
    await expect(emptyState(page)).toBeInViewport();
  });
});
