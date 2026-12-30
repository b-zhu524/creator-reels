import { type App, expect, test } from "./support/app";
import { sync } from "./support/pages";

const TITLES = [
  "A mind-blowing fact in 90 seconds",
  "Lecture 12: Graph Algorithms",
  "Quick concept: Big O notation",
  "The Science of Thinking",
  "What If Everything Was Blue?",
  "Why Gravity is NOT a Force #shorts",
];

// A changed rowid means the row was replaced, which would lose data such as "watched".
const savedVideos = (app: App) => app.query("SELECT rowid, title FROM videos ORDER BY title");

test("A6: POST /api/sync saves every creator's videos, and repeating it adds no duplicates", async ({
  app,
  page,
}) => {
  await sync(page);
  const first = savedVideos(app);
  expect(first.map((video) => video.title)).toEqual(TITLES);

  await sync(page);
  expect(savedVideos(app)).toEqual(first);
});

test("A6: pnpm sync saves the same videos, and repeating it adds no duplicates", async ({ app }) => {
  await app.sync();
  const first = savedVideos(app);
  expect(first.map((video) => video.title)).toEqual(TITLES);

  await app.sync();
  expect(savedVideos(app)).toEqual(first);
});
