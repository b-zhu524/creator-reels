import { expect, test } from "./support/app";
import { condenseStatuses, savedClips } from "./support/clips";
import { sync } from "./support/pages";

test.use({ seed: ["@veritasium", "@Vsauce", "@mitocw", "@clipschannel"] });

test("C4: every saved clip is 20–90s of separate segments inside its video", async ({ app, page }) => {
  await sync(page);

  const clips = savedClips(app);
  expect(new Set(clips.map((clip) => clip.video)).size).toBe(5);
  for (const { title, durationSec, segments } of clips) {
    await test.step(title, () => {
      let total = 0;
      let previousEnd = 0;
      for (const { start, end } of segments.toSorted((a, b) => a.start - b.start)) {
        expect(start).toBeGreaterThanOrEqual(previousEnd);
        expect(end - start).toBeGreaterThanOrEqual(5);
        previousEnd = end;
        total += end - start;
      }
      expect(previousEnd).toBeLessThanOrEqual(durationSec);
      expect(total).toBeGreaterThanOrEqual(20);
      expect(total).toBeLessThanOrEqual(90);
    });
  }
});

test.describe("when the strategy can't make clips", () => {
  test.use({ appEnv: { CLIP_STRATEGY: "no-such-strategy" } });

  test("C4: the videos are marked failed and the sync still succeeds", async ({ app, page }) => {
    await sync(page);

    expect(condenseStatuses(app)).toEqual({ failed: 5 });
    expect(savedClips(app)).toEqual([]);
    expect(app.query("SELECT title FROM videos WHERE kind = 'short'")).toHaveLength(3);
    expect(app.query("SELECT last_error FROM creators WHERE last_error IS NOT NULL")).toEqual([]);
  });
});
