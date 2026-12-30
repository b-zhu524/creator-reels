import { expect, test } from "./support/app";
import { condenseStatuses, savedClips } from "./support/clips";
import { sync } from "./support/pages";

test("C1: syncing makes 1–3 clips from every long video and none from shorts", async ({ app, page }) => {
  await sync(page);

  const clips = savedClips(app);
  const counts = new Map<string, number>();
  for (const { video } of clips) counts.set(video, (counts.get(video) ?? 0) + 1);
  expect([...counts.keys()]).toEqual([
    "Lecture 12: Graph Algorithms",
    "The Science of Thinking",
    "What If Everything Was Blue?",
  ]);
  expect(Math.max(...counts.values())).toBeLessThanOrEqual(3);

  for (const clip of clips) {
    expect(clip).toMatchObject({ strategy: "heuristic", strategyVersion: 1 });
  }
  expect(condenseStatuses(app)).toEqual({ done: 3 });
});
