import type { Page } from "@playwright/test";
import { test } from "./support/app";
import { expectOnScreen, swipe } from "./support/feed";
import { sync } from "./support/pages";

test.beforeEach(async ({ page }) => {
  await sync(page);
  await page.goto("/");
  await expectOnScreen(page, 0);
});

test("A12: a swipe moves exactly one item", async ({ page }) => {
  await swipe(page, "up");
  await expectOnScreen(page, 1);
  await swipe(page, "up");
  await expectOnScreen(page, 2);
  await swipe(page, "down");
  await expectOnScreen(page, 1);
});

test("A12: an arrow key moves exactly one item", async ({ page }) => {
  await page.keyboard.press("ArrowUp");
  await expectOnScreen(page, 0);
  await page.keyboard.press("ArrowDown");
  await expectOnScreen(page, 1);
  await page.keyboard.press("ArrowDown");
  await expectOnScreen(page, 2);
  await page.keyboard.press("ArrowUp");
  await expectOnScreen(page, 1);
});

/** Turns the wheel, then waits long enough for the next turn to count as a new one. */
async function turnWheel(page: Page, deltas: number[]) {
  await page.mouse.move(195, 422);
  for (const delta of deltas) {
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(15);
  }
  await page.waitForTimeout(1000);
}

test("A12: a notch of the mouse wheel moves exactly one item", async ({ page }) => {
  await turnWheel(page, [100]);
  await expectOnScreen(page, 1);
  await turnWheel(page, [100]);
  await expectOnScreen(page, 2);
  await turnWheel(page, [-100]);
  await expectOnScreen(page, 1);
});

test("A12: a trackpad's burst of wheel events moves exactly one item", async ({ page }) => {
  // Speeds up, then dies down, and adds up to more than one screen.
  const burst = [5, 20, 60, 120, 160, 160, 140, 120, 90, 60, 40, 25, 15, 8, 4, 2, 1];
  await turnWheel(page, burst);
  await expectOnScreen(page, 1);
  await turnWheel(page, burst);
  await expectOnScreen(page, 2);
  await turnWheel(
    page,
    burst.map((delta) => -delta),
  );
  await expectOnScreen(page, 1);
});
