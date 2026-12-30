import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import { expectOnScreen } from "./support/feed";
import { sync } from "./support/pages";

// The feed starts with a clip and then a Short.
test.use({ seed: ["@veritasium"] });

async function expectOverlay(
  page: Page,
  index: number,
  expected: { title: RegExp; date: string; link: string; href: RegExp },
) {
  await expectOnScreen(page, index);
  const item = page.getByRole("article").nth(index);
  const link = item.getByRole("link", { name: expected.link });
  const date = item.locator("time");

  const parts = {
    creator: item.getByText("Veritasium").filter({ visible: true }).first(),
    avatar: item.locator('img[src*="avatars/veritasium"]'),
    title: item.getByText(expected.title).filter({ visible: true }).first(),
    date,
    link,
  };
  for (const [name, part] of Object.entries(parts)) {
    await expect(part, `${name} is on screen`).toBeVisible();
    await expect(part, `${name} is on screen`).toBeInViewport({ ratio: 1 });
  }

  await expect(date).toHaveText(/\d/);
  const posted = new Date((await date.getAttribute("datetime")) ?? "");
  expect(posted.toISOString().slice(0, 10)).toBe(expected.date);

  await expect(link).toHaveAttribute("href", expected.href);
  await expect(link).toHaveAttribute("target", "_blank");
  // Fails if something covers the link, such as the area that pauses the video.
  await link.click({ trial: true });
}

test("A15: the overlay shows who made the video, what it is, when, and where", async ({ page }) => {
  await sync(page);
  await page.goto("/");

  await expectOverlay(page, 0, {
    title: /^(The Problem|Historical Context|The Experiment)$/,
    // Clips have the post date of the video they come from.
    date: "2026-11-20",
    link: "Watch full video",
    href: /^https:\/\/www\.youtube\.com\/watch\?v=vid00000004&t=\d+s?$/,
  });

  await page.keyboard.press("ArrowDown");
  await expectOverlay(page, 1, {
    title: /^Why Gravity is NOT a Force/,
    date: "2026-11-10",
    link: "Watch on YouTube",
    href: /^https:\/\/www\.youtube\.com\/(watch\?v=|shorts\/)vid00000001$/,
  });
});
