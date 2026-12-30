import { expect, test } from "./support/app";
import { clipTimes } from "./support/clips";
import { sync } from "./support/pages";

test.use({ seed: ["@veritasium", "@mitocw", "@clipschannel"] });

test("C2: clips are the 3 longest usable chapters, in video-time order", async ({ app, page }) => {
  await sync(page);

  expect(clipTimes(app, "The Science of Thinking")).toEqual([
    ["The Problem", 113, 158],
    ["Historical Context", 388, 433],
    ["The Experiment", 673, 718],
  ]);
  // Longest first, these would be Depth-First, Breadth-First, Applications.
  expect(clipTimes(app, "Lecture 12: Graph Algorithms")).toEqual([
    ["Breadth-First Search", 773, 818],
    ["Depth-First Search", 1508, 1553],
    ["Applications", 2303, 2348],
  ]);
});

test("C2: intros and chapters under 20s are skipped, and a clip ends with its chapter", async ({
  app,
  page,
}) => {
  await sync(page);

  // The last chapter is 40s long, so its lead-in is 10% (4s) and only 36s are left to play.
  expect(clipTimes(app, "How Bridges Stay Up")).toEqual([
    ["The Main Explanation", 48, 93],
    ["The Conclusion", 919, 955],
  ]);
});
