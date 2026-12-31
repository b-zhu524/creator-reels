import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "@/app/api/clip-events/route";
import { parseClipEvents, saveClipEvents } from "@/lib/clip-events";
import { type Db, getDb } from "@/lib/db";
import { clipEvents, clips, creators, videos } from "@/lib/db/schema";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-clip-events-"));
  vi.stubEnv("DATABASE_PATH", join(dir, "app.db"));
  db = getDb();
  // The ones from creators.yaml.
  db.delete(creators).run();
  db.insert(creators).values({ id: 1, source: "@c1", name: "Creator 1" }).run();
  db.insert(videos)
    .values({ id: "long", creatorId: 1, title: "Video", publishedAt: 1, kind: "long" })
    .run();
  const clip = { videoId: "long", title: "Clip" };
  const segmentsJson = [
    { start: 300, end: 310.5 },
    { start: 100, end: 120 },
  ];
  db.insert(clips)
    .values([
      { ...clip, id: 1, segmentsJson, strategy: "heuristic", strategyVersion: 1 },
      { ...clip, id: 2, segmentsJson: [{ start: 0, end: 45 }], strategy: "other", strategyVersion: 7 },
    ])
    .run();
});

afterEach(() => {
  db.$client.close();
  // `getDb` keeps the database it opened, but every test needs a new one.
  delete (globalThis as { creatorReelsDb?: Db }).creatorReelsDb;
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const saved = () => db.select().from(clipEvents).all();

describe("saveClipEvents", () => {
  test("copies the strategy, its version and the length from each event's clip", () => {
    saveClipEvents(db, [
      { clipId: 1, event: "impression", valueSec: null, at: 1000 },
      { clipId: 2, event: "watch", valueSec: 12.5, at: 2000 },
    ]);
    expect(saved()).toEqual([
      {
        id: 1,
        clipId: 1,
        strategy: "heuristic",
        strategyVersion: 1,
        event: "impression",
        valueSec: null,
        clipSec: 30.5,
        at: 1000,
      },
      {
        id: 2,
        clipId: 2,
        strategy: "other",
        strategyVersion: 7,
        event: "watch",
        valueSec: 12.5,
        clipSec: 45,
        at: 2000,
      },
    ]);
  });

  test("leaves out events of a clip that is gone, and saves the others", () => {
    saveClipEvents(db, [
      { clipId: 99, event: "impression", valueSec: null, at: 1000 },
      { clipId: 1, event: "loop", valueSec: null, at: 2000 },
    ]);
    expect(saved().map(({ clipId, event }) => ({ clipId, event }))).toEqual([
      { clipId: 1, event: "loop" },
    ]);
  });
});

describe("parseClipEvents", () => {
  const event = { clipId: 1, event: "impression", at: 1000 };

  test("reads a batch, with null for a value that isn't given", () => {
    const watch = { clipId: 2, event: "watch", valueSec: 0, at: 2000 };
    expect(parseClipEvents([event, watch])).toEqual([{ ...event, valueSec: null }, watch]);
    expect(parseClipEvents([])).toEqual([]);
  });

  test("keeps only the known fields", () => {
    expect(parseClipEvents([{ ...event, strategy: "made-up", id: 5 }])).toEqual([
      { ...event, valueSec: null },
    ]);
  });

  test.each([
    ["no list", event],
    ["null", null],
    ["an event that isn't an object", [null]],
    ["a clip ID that isn't a whole number", [{ ...event, clipId: 1.5 }]],
    ["a clip ID in quotes", [{ ...event, clipId: "1" }]],
    ["an unknown event", [{ ...event, event: "like" }]],
    ["no time", [{ ...event, at: undefined }]],
    ["a negative time", [{ ...event, at: -1 }]],
    ["a value in quotes", [{ ...event, valueSec: "3" }]],
    ["a negative value", [{ ...event, valueSec: -1 }]],
    ["an endless value", [{ ...event, valueSec: Infinity }]],
    ["a watch event without its seconds", [{ ...event, event: "watch" }]],
    ["one bad event among good ones", [event, { ...event, event: "like" }]],
  ])("gives null for %s", (_, value) => {
    expect(parseClipEvents(value)).toBeNull();
  });
});

describe("POST /api/clip-events", () => {
  const post = (body: string) =>
    POST(new Request("http://localhost/api/clip-events", { method: "POST", body }));
  const impression = { clipId: 1, event: "impression", at: 1000 };

  test("saves the batch", async () => {
    const batch = [impression, { clipId: 1, event: "thumb_up", at: 1500 }];
    expect((await post(JSON.stringify(batch))).status).toBe(204);
    expect(saved().map(({ event, at }) => ({ event, at }))).toEqual([
      { event: "impression", at: 1000 },
      { event: "thumb_up", at: 1500 },
    ]);
  });

  test.each(["", "{", "{}", JSON.stringify([impression, {}])])(
    "answers 400 to the body %j and saves nothing",
    async (body) => {
      expect((await post(body)).status).toBe(400);
      expect(saved()).toEqual([]);
    },
  );
});
