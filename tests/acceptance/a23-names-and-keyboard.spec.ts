import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./support/app";
import { clipEvents } from "./support/events";
import {
  SHORTS,
  expectNothingPlaying,
  expectOnScreen,
  expectOnlyPlaying,
  hideWatched,
} from "./support/feed";
import { creatorRows, sync } from "./support/pages";

// The feed is a clip, a Short, and then two more clips of the first one's video.
test.use({ seed: ["@veritasium"] });

const CLIP_VIDEO = "vid00000004";

const INTERACTIVE_ROLES = [
  "button",
  "checkbox",
  "combobox",
  "link",
  "radio",
  "searchbox",
  "slider",
  "switch",
  "tab",
  "textbox",
] as const;

async function expectNamedControls(page: Page) {
  const html = (controls: Locator) =>
    controls.evaluateAll((found) => found.map((control) => control.outerHTML));
  for (const role of INTERACTIVE_ROLES) {
    const all = await html(page.getByRole(role));
    const named = await html(page.getByRole(role, { name: /\S/ }));
    expect(named, `every ${role} has a name`).toEqual(all);
  }
}

/**
 * Presses Tab until this control has the focus. On the way, the focus may only stop at controls
 * of the item on screen (0 is the first) and at those that belong to no item.
 */
async function tabTo(page: Page, control: Locator, itemOnScreen: number) {
  for (let presses = 0; presses < 30; presses++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const focused = document.activeElement;
      const item = focused?.closest("article");
      return {
        isPlayer: focused?.tagName === "IFRAME",
        item: item ? [...document.querySelectorAll("article")].indexOf(item) : null,
      };
    });
    expect(stop.isPlayer, "the focus stays out of the players").toBe(false);
    if (stop.item !== null) expect(stop.item, "the focus stays on screen").toBe(itemOnScreen);
    if (await control.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`Tab doesn't reach ${control}`);
}

test("A23: every control has an accessible name", async ({ page }) => {
  await sync(page);
  await page.goto("/");
  await expect(page.getByRole("article")).toHaveCount(4);
  await expectNamedControls(page);

  await page.goto("/creators");
  await expect(creatorRows(page)).toHaveCount(1);
  await expectNamedControls(page);

  await page.goto("/stats");
  await expect(page.getByRole("main")).toContainText("No clip feedback yet");
  await expectNamedControls(page);
});

test("A23: Space pauses and resumes, and the sound button works from the keyboard", async ({
  page,
}) => {
  await sync(page);
  await page.goto("/");
  await expectOnlyPlaying(page, CLIP_VIDEO, "muted");

  await page.keyboard.press("Space");
  await expectNothingPlaying(page);
  await page.keyboard.press("Space");
  await expectOnlyPlaying(page, CLIP_VIDEO, "muted");
  await expectOnScreen(page, 0);

  // A key pressed on a button uses that button and doesn't pause the video too.
  const sound = page.getByRole("button", { name: /^(Mute|Unmute)$/ });
  await tabTo(page, sound, 0);
  await page.keyboard.press("Space");
  await expectOnlyPlaying(page, CLIP_VIDEO, "with sound");
  await page.keyboard.press("Enter");
  await expectOnlyPlaying(page, CLIP_VIDEO, "muted");

  // The arrow keys still work while a button has the focus.
  await page.keyboard.press("ArrowDown");
  await expectOnScreen(page, 1);
  await expectOnlyPlaying(page, SHORTS[0], "muted");
});

test("A23: Tab reaches the controls of the item on screen", async ({ app, page }) => {
  await sync(page);
  await page.goto("/");
  await expectOnScreen(page, 0);
  const item = (index: number) => page.getByRole("article").nth(index);

  await tabTo(page, item(0).getByRole("link", { name: "Watch full video" }), 0);
  await tabTo(page, item(0).getByRole("button", { name: "Thumbs down" }), 0);
  await tabTo(page, item(0).getByRole("button", { name: "Thumbs up" }), 0);
  await page.keyboard.press("Enter");
  const thumbs = () =>
    clipEvents(app)
      .map(({ event }) => event)
      .filter((event) => event.startsWith("thumb"));
  await expect.poll(thumbs, { timeout: 10_000 }).toEqual(["thumb_up"]);
  await expectOnScreen(page, 0);

  // The button that has the focus goes off screen here.
  await page.keyboard.press("ArrowDown");
  await expectOnScreen(page, 1);
  await tabTo(page, item(1).getByRole("link", { name: "Watch on YouTube" }), 1);
  await expectOnScreen(page, 1);
  await page.keyboard.press("ArrowUp");
  await expectOnScreen(page, 0);
});

test("A23: the filters work from the keyboard", async ({ page }) => {
  await sync(page);
  await page.goto("/");
  await expectOnScreen(page, 0);
  await page.keyboard.press("ArrowDown");
  await expectOnScreen(page, 1);

  const chip = page
    .getByRole("group", { name: "Filter by creator" })
    .getByRole("button", { name: "Veritasium" });
  await tabTo(page, chip, 1);
  await page.keyboard.press("Enter");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expectOnScreen(page, 0);

  await tabTo(page, hideWatched(page), 0);
  await page.keyboard.press("Space");
  await expect(hideWatched(page)).toBeChecked();
  await expectOnScreen(page, 0);
  await page.keyboard.press("ArrowDown");
  await expectOnScreen(page, 1);
});
