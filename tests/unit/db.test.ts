import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { type Db, getDb, openDatabase } from "@/lib/db";
import { clipEvents, clips, creators, videos } from "@/lib/db/schema";

let dir: string;
let path: string;
let opened: Db[];

function open(): Db {
  const db = openDatabase(path);
  opened.push(db);
  return db;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-db-"));
  path = join(dir, "new-folder", "app.db");
  opened = [];
});

afterEach(() => {
  for (const db of opened) db.$client.close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

/** Saves a creator with one long video and one clip of it. */
function addClip(db: Db) {
  const creator = db.insert(creators).values({ source: "@someone", name: "Someone" }).returning().get();
  const video = db
    .insert(videos)
    .values({ id: "vid1", creatorId: creator.id, title: "A video", kind: "long", publishedAt: 1000 })
    .returning()
    .get();
  const clip = db
    .insert(clips)
    .values({
      videoId: video.id,
      title: "A clip",
      segmentsJson: [{ start: 1.5, end: 40 }],
      strategy: "heuristic",
      strategyVersion: 1,
    })
    .returning()
    .get();
  return { creator, video, clip };
}

describe("openDatabase", () => {
  test("creates the file and its folder, and keeps the data when opened again", () => {
    addClip(open());
    expect(open().select().from(videos).all()).toHaveLength(1);
  });

  test("works when several processes open a new database at the same moment", async () => {
    const script = `
      import { openDatabase } from "./src/lib/db/index.ts";
      while (Date.now() < Number(process.argv[1])) {}
      openDatabase(process.argv[2]).$client.close();`;
    const startAt = String(Date.now() + 1500);
    const args = ["--experimental-strip-types", "--input-type=module", "-e", script, startAt, path];
    await Promise.all(Array.from({ length: 6 }, () => promisify(execFile)(process.execPath, args)));

    expect(open().select().from(creators).all()).toEqual([]);
  });
});

test("getDb opens DATABASE_PATH once, seeded from creators.yaml by default", () => {
  vi.stubEnv("DATABASE_PATH", path);
  const db = getDb();
  opened.push(db);
  expect(db.$client.name).toBe(path);
  expect(getDb()).toBe(db);
  expect(db.select().from(creators).all()).not.toEqual([]);
});

describe("schema", () => {
  test("new rows get the documented defaults", () => {
    const { creator, video, clip } = addClip(open());
    expect(creator).toMatchObject({ channelId: null, muted: false, feedMix: "both", lastError: null });
    expect(video).toMatchObject({ durationSec: null, condenseStatus: null, watched: false });
    expect(clip).toMatchObject({ watched: false, segmentsJson: [{ start: 1.5, end: 40 }] });
  });

  test("the same channel can't be saved twice, but several creators can lack a channel", () => {
    const db = open();
    const add = (source: string, channelId: string | null) =>
      db.insert(creators).values({ source, name: source, channelId }).run();
    add("@a", null);
    add("@b", null);
    add("@c", "UC1");
    expect(() => add("@d", "UC1")).toThrow(/UNIQUE/);
  });

  test("removing a creator removes their videos and clips, but clip events stay", () => {
    const db = open();
    const { creator, clip } = addClip(db);
    const { strategy, strategyVersion } = clip;
    db.insert(clipEvents)
      .values({ clipId: clip.id, strategy, strategyVersion, event: "impression", clipSec: 38.5, at: 2000 })
      .run();

    db.delete(creators).where(eq(creators.id, creator.id)).run();

    expect(db.select().from(videos).all()).toEqual([]);
    expect(db.select().from(clips).all()).toEqual([]);
    expect(db.select().from(clipEvents).all()).toHaveLength(1);
  });

  test("a new clip never gets the ID of a deleted one, which old events still use", () => {
    const db = open();
    const { clip } = addClip(db);
    db.delete(clips).run();
    const replacement = db.insert(clips).values({ ...clip, id: undefined }).returning().get();
    expect(replacement.id).toBeGreaterThan(clip.id);
  });
});
