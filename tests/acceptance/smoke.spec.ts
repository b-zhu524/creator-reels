import { expect, test } from "@playwright/test";

test("home page loads at the mobile viewport", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.ok()).toBe(true);
  await expect(page).toHaveTitle("CreatorReels");
  expect(page.viewportSize()).toEqual({ width: 390, height: 844 });
});
