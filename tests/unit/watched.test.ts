import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "@/app/api/watched/route";
import { type Db, getDb } from "@/lib/db";
import { clips, creators, videos } from "@/lib/db/schema";
import { markWatched, parseWatchedRef } from "@/lib/watched";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-watched-"));
  vi.stubEnv("DATABASE_PATH", join(dir, "app.db"));
  db = getDb();
  // The ones from creators.yaml.
  db.delete(creators).run();
  db.insert(creators).values({ id: 1, source: "@c1", name: "Creator 1" }).run();
  const video = { creatorId: 1, title: "Video", publishedAt: 1 };
  db.insert(videos)
    .values([
      { ...video, id: "short", kind: "short" },
      { ...video, id: "long", kind: "long" },
    ])
    .run();
  const clip = { videoId: "long", title: "Clip", segmentsJson: [], strategy: "s", strategyVersion: 1 };
  db.insert(clips)
    .values([
      { ...clip, id: 1 },
      { ...clip, id: 2 },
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

/** The IDs of everything that is marked as watched. */
function watched() {
  const watchedVideos = db.select().from(videos).where(eq(videos.watched, true)).all();
  const watchedClips = db.select().from(clips).where(eq(clips.watched, true)).all();
  return { videos: watchedVideos.map(({ id }) => id), clips: watchedClips.map(({ id }) => id) };
}

describe("markWatched", () => {
  test("marks a Short", () => {
    markWatched(db, { videoId: "short" });
    expect(watched()).toEqual({ videos: ["short"], clips: [] });
  });

  test("marks a clip, but not its video or the video's other clips", () => {
    markWatched(db, { clipId: 2 });
    expect(watched()).toEqual({ videos: [], clips: [2] });
  });

  test("changes nothing for an item that is gone", () => {
    markWatched(db, { clipId: 99 });
    markWatched(db, { videoId: "gone" });
    expect(watched()).toEqual({ videos: [], clips: [] });
  });
});

describe("parseWatchedRef", () => {
  test("reads a clip or a video", () => {
    expect(parseWatchedRef({ clipId: 2 })).toEqual({ clipId: 2 });
    expect(parseWatchedRef({ videoId: "short" })).toEqual({ videoId: "short" });
  });

  test.each([null, "short", 2, [], {}, { clipId: "2" }, { clipId: 1.5 }, { videoId: 2 }])(
    "gives null for %j",
    (value) => {
      expect(parseWatchedRef(value)).toBeNull();
    },
  );
});

describe("POST /api/watched", () => {
  const post = (body: string) =>
    POST(new Request("http://localhost/api/watched", { method: "POST", body }));

  test("saves the item", async () => {
    expect((await post(JSON.stringify({ clipId: 1 }))).status).toBe(204);
    expect(watched()).toEqual({ videos: [], clips: [1] });
  });

  test.each(["", "{", "{}"])("answers 400 to the body %j", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(watched()).toEqual({ videos: [], clips: [] });
  });
});
