import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadClipStats } from "@/lib/clip-stats";
import { type Db, getDb } from "@/lib/db";
import { clipEvents } from "@/lib/db/schema";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-clip-stats-"));
  vi.stubEnv("DATABASE_PATH", join(dir, "app.db"));
  db = getDb();
});

afterEach(() => {
  db.$client.close();
  // `getDb` keeps the database it opened, but every test needs a new one.
  delete (globalThis as { creatorReelsDb?: Db }).creatorReelsDb;
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

type NewEvent = typeof clipEvents.$inferInsert;

/** Saves an event of a clip that doesn't exist, as after a sync has replaced it. */
function addEvent(event: Pick<NewEvent, "strategy" | "strategyVersion" | "event"> & Partial<NewEvent>) {
  db.insert(clipEvents)
    .values({ clipId: 99, clipSec: 40, at: 1000, ...event })
    .run();
}

function addEvents(strategy: string, strategyVersion: number, events: NewEvent["event"][]) {
  for (const event of events) addEvent({ strategy, strategyVersion, event });
}

function addWatch(valueSec: number, clipSec: number) {
  addEvent({ strategy: "heuristic", strategyVersion: 1, event: "watch", valueSec, clipSec });
}

test("gives nothing without events", () => {
  expect(loadClipStats(db)).toEqual([]);
});

test("divides each kind of event by the impressions", () => {
  addEvents("heuristic", 1, ["impression", "impression", "impression", "impression"]);
  addEvents("heuristic", 1, ["complete", "complete", "complete", "skip_fast"]);
  addEvents("heuristic", 1, ["open_full", "open_full", "loop", "thumb_up", "thumb_down"]);
  expect(loadClipStats(db)).toEqual([
    {
      strategy: "heuristic",
      version: 1,
      completionRate: 0.75,
      meanWatchFraction: null,
      fastSkipRate: 0.25,
      openFullRate: 0.5,
    },
  ]);
});

test("averages the watched part of each viewing, counting it as at most the whole clip", () => {
  addWatch(10, 40);
  addWatch(50, 20);
  addWatch(0, 30);
  addWatch(15, 20);
  expect(loadClipStats(db)[0]?.meanWatchFraction).toBeCloseTo((0.25 + 1 + 0 + 0.75) / 4);
});

test("has no rates without impressions", () => {
  addEvents("heuristic", 1, ["complete"]);
  expect(loadClipStats(db)).toMatchObject([
    { completionRate: null, fastSkipRate: null, openFullRate: null },
  ]);
});

test("keeps strategies and versions apart, in order", () => {
  addEvents("other", 1, ["impression"]);
  addEvents("heuristic", 10, ["impression", "complete"]);
  addEvents("heuristic", 2, ["impression", "impression", "complete"]);
  const rows = loadClipStats(db).map((row) => [row.strategy, row.version, row.completionRate]);
  expect(rows).toEqual([
    ["heuristic", 2, 0.5],
    ["heuristic", 10, 1],
    ["other", 1, 0],
  ]);
});
