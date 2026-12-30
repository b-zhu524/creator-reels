import type { Page } from "@playwright/test";
import { type App, expect, test } from "./support/app";
import { sync } from "./support/pages";

test.use({ seed: ["@veritasium"] });

type Feedback = {
  /** How many events of each kind. */
  events: Record<string, number>;
  /** One watch event each: seconds watched, and the clip's length. */
  watched: [valueSec: number, clipSec: number][];
};

function addFeedback(app: App, strategy: string, version: number, { events, watched }: Feedback) {
  const rows = [
    ...Object.entries(events).flatMap(([event, count]) =>
      Array.from({ length: count }, () => `'${event}', NULL, 40`),
    ),
    ...watched.map(([valueSec, clipSec]) => `'watch', ${valueSec}, ${clipSec}`),
  ];
  for (const row of rows) {
    app.execute(`
      INSERT INTO clip_events (clip_id, strategy, strategy_version, event, value_sec, clip_sec, at)
      SELECT id, '${strategy}', ${version}, ${row}, ${Date.now()} FROM clips LIMIT 1`);
  }
}

/** The stats table as one object per row, keyed by column header. */
async function statsRows(page: Page): Promise<Record<string, string>[]> {
  const [headers = [], ...rows] = await page
    .getByRole("table")
    .locator("tr")
    .evaluateAll((all) =>
      all.map((row) => [...row.children].map((cell) => cell.textContent?.trim() ?? "")),
    );
  return rows.map((cells) => Object.fromEntries(headers.map((name, i) => [name, cells[i] ?? ""])));
}

test("C11: /stats compares strategies and versions, including replaced clips", async ({
  app,
  page,
}) => {
  await sync(page);
  addFeedback(app, "heuristic", 1, {
    events: { impression: 4, complete: 3, loop: 5, skip_fast: 1, open_full: 2 },
    // 25%, 100%, 100% (watched 2.5 times) and 15%.
    watched: [[10, 40], [20, 20], [50, 20], [6, 40]],
  });
  addFeedback(app, "heuristic", 2, {
    events: { impression: 5, complete: 1, skip_fast: 2, thumb_up: 1 },
    watched: [[5, 50]],
  });
  addFeedback(app, "llm-metadata", 1, {
    events: { impression: 2, complete: 2, open_full: 1 },
    watched: [[30, 40]],
  });
  // Replaces every clip. What people did with the old ones must still count.
  await app.sync("--force");

  await page.goto("/stats");
  await expect(page.getByRole("table")).toBeVisible();
  const rows = await statsRows(page);
  expect(rows).toHaveLength(3);
  const expected = [
    ["heuristic", "1", "75%", "60%", "25%", "50%"],
    ["heuristic", "2", "20%", "10%", "40%", "0%"],
    ["llm-metadata", "1", "100%", "75%", "0%", "50%"],
  ] as const;
  for (const [strategy, version, completion, watched, fastSkip, openFull] of expected) {
    expect(rows).toContainEqual(
      expect.objectContaining({
        Strategy: strategy,
        Version: version,
        "Completion rate": completion,
        "Mean watch fraction": watched,
        "Fast-skip rate": fastSkip,
        "Open-full rate": openFull,
      }),
    );
  }
});

test("C11: /stats opens before there is any feedback", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.getByRole("main")).toContainText("No clip feedback yet");
});
