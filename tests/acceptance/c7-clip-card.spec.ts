import { expect, test } from "./support/app";
import { keepOneClip, savedClips } from "./support/clips";
import { sync } from "./support/pages";
import { waitForPlaybackIn } from "./support/youtube";

test.describe("with Shorts and clips in the feed", () => {
  test.use({ seed: ["@veritasium"] });

  test("C7: clips have a badge naming their video, and Shorts don't", async ({ app, page }) => {
    await sync(page);
    await page.goto("/");
    const card = (title: string) => page.getByRole("article").filter({ hasText: title });

    const clips = savedClips(app);
    expect(clips).toHaveLength(3);
    for (const { title } of clips) {
      await expect(card(title)).toContainText("Clip · from The Science of Thinking");
    }
    await expect(card("Why Gravity is NOT a Force")).toHaveCount(1);
    await expect(card("Why Gravity is NOT a Force")).not.toContainText("Clip · from");
  });
});

test.describe("with one clip in the feed", () => {
  test.use({ seed: ["@clipschannel"] });

  test("C7: the progress bar follows clip time, not video time", async ({ app, page }) => {
    await sync(page);
    keepOneClip(app, "The Main Explanation", [
      { start: 300, end: 304 },
      { start: 100, end: 104 },
    ]);
    await page.goto("/");
    const bar = page.getByRole("progressbar", { name: "Clip progress" });
    await expect(bar).toBeVisible();

    // [video time, seconds of the 8s clip played by then]
    const moments = [
      [301, 1],
      [303, 3],
      [101, 5],
      [103, 7],
      [301, 1],
    ] as const;
    for (const [videoTime, clipTime] of moments) {
      await waitForPlaybackIn(page, videoTime, videoTime + 0.5);
      const progress = await bar.evaluate(
        (element) =>
          Number(element.getAttribute("aria-valuenow")) /
          Number(element.getAttribute("aria-valuemax")),
      );
      // Allows the bar to be about a second off.
      expect(Math.abs(progress - clipTime / 8), `progress at ${videoTime}s`).toBeLessThan(0.13);
    }
  });

  test("C7: “Watch full video” opens YouTube where the clip starts", async ({ app, page }) => {
    await sync(page);
    // The clip starts at its first segment, which isn't the earliest one.
    keepOneClip(app, "The Main Explanation", [
      { start: 300.5, end: 330 },
      { start: 100, end: 130 },
    ]);
    await page.goto("/");

    const [opened] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByRole("link", { name: "Watch full video" }).click(),
    ]);
    await opened.waitForURL(/youtube\.com/);
    const url = new URL(opened.url());
    expect(url.origin + url.pathname).toBe("https://www.youtube.com/watch");
    expect(url.searchParams.get("v")).toBe("vid00000051");
    expect(url.searchParams.get("t")).toMatch(/^300s?$/);
  });
});
