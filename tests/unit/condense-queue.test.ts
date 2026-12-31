import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { condenseQueue } from "@/lib/condense/queue";
import type { ClipStrategy, Reel } from "@/lib/condense/types";
import { type Db, openDatabase } from "@/lib/db";
import { clips, creators, videos } from "@/lib/db/schema";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-condense-"));
  db = openDatabase(join(dir, "app.db"));
  db.insert(creators).values({ id: 1, source: "@someone", name: "Someone" }).run();
  vi.stubEnv("CLIP_STRATEGY", "");
  vi.stubEnv("CONDENSE_MAX_VIDEOS_PER_SYNC", "");
});

afterEach(() => {
  db.$client.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

/** Adds a queued 1000s video. A higher `publishedAt` is newer. */
function addVideo(id: string, publishedAt = 0, description = "") {
  db.insert(videos)
    .values({
      id,
      creatorId: 1,
      title: `Video ${id}`,
      description,
      durationSec: 1000,
      kind: "long",
      condenseStatus: "queued",
      publishedAt,
    })
    .run();
}

const clipRows = () => db.select().from(clips).orderBy(clips.id).all();
const status = (id: string) =>
  db.select().from(videos).where(eq(videos.id, id)).get()?.condenseStatus;

/** Makes one clip per video, titled after the version that made it. */
function fakeStrategy(version: number, generate?: ClipStrategy["generate"]): ClipStrategy {
  const reel: Reel = {
    title: `v${version}`,
    segments: [{ start: 10, end: 40 }],
    strategy: "fake",
    strategyVersion: version,
  };
  return { name: "fake", version, generate: generate ?? (async () => [reel]) };
}

describe("a queued video", () => {
  test("gets the heuristic's clips by default, in the order it returns them", async () => {
    addVideo("a");
    expect(await condenseQueue(db)).toEqual({ condensed: 1, failed: [] });
    expect(status("a")).toBe("done");
    expect(clipRows()).toMatchObject(
      [200, 500, 750].map((start, i) => ({
        videoId: "a",
        title: `Video a · part ${i + 1}`,
        segmentsJson: [{ start, end: start + 45 }],
        strategy: "heuristic",
        strategyVersion: 1,
        watched: false,
      })),
    );
  });

  test("is clipped by the chapters in its description", async () => {
    addVideo("a", 0, "0:00 Intro\n1:00 The good part\n10:00 Outro");
    await condenseQueue(db);
    expect(clipRows()).toMatchObject([
      { title: "The good part", segmentsJson: [{ start: 68, end: 113 }] },
    ]);
  });

  test("gets validated clips, never more than 3", async () => {
    addVideo("a");
    const reel: Reel = {
      title: "Past the end",
      segments: [{ start: 950, end: 2000 }],
      strategy: "mislabelled",
      strategyVersion: 9,
    };
    await condenseQueue(db, { strategy: fakeStrategy(1, async () => Array(5).fill(reel)) });
    expect(clipRows()).toHaveLength(3);
    // Saved under the strategy's own name and version, whatever the reel says.
    expect(clipRows()[0]).toMatchObject({
      segmentsJson: [{ start: 950, end: 1000 }],
      strategy: "fake",
      strategyVersion: 1,
    });
  });
});

describe("a video that has clips", () => {
  beforeEach(async () => {
    addVideo("a");
    await condenseQueue(db, { strategy: fakeStrategy(1) });
  });

  test("is left alone if they are current", async () => {
    const before = clipRows();
    expect(await condenseQueue(db, { strategy: fakeStrategy(1) })).toEqual({
      condensed: 0,
      failed: [],
    });
    expect(clipRows()).toEqual(before);
  });

  test("gets new ones if they are from another version or strategy", async () => {
    await condenseQueue(db, { strategy: fakeStrategy(2) });
    expect(clipRows()).toMatchObject([{ title: "v2", strategyVersion: 2 }]);
    await condenseQueue(db, { strategy: { ...fakeStrategy(2), name: "other" } });
    expect(clipRows()).toMatchObject([{ strategy: "other", strategyVersion: 2 }]);
  });

  test("gets new ones with force", async () => {
    const [before] = clipRows();
    await condenseQueue(db, { strategy: fakeStrategy(1), force: true });
    expect(clipRows()).toHaveLength(1);
    expect(clipRows()[0]?.id).not.toBe(before?.id);
  });

  test("keeps them if making new ones fails", async () => {
    const before = clipRows();
    await condenseQueue(db, { strategy: fakeStrategy(2, async () => []) });
    expect(status("a")).toBe("failed");
    expect(clipRows()).toEqual(before);
  });

  test("isn't touched when CLIP_STRATEGY is unknown, even with force", async () => {
    const before = clipRows();
    vi.stubEnv("CLIP_STRATEGY", "no-such-strategy");
    expect(await condenseQueue(db, { force: true })).toEqual({ condensed: 0, failed: [] });
    expect(status("a")).toBe("done");
    expect(clipRows()).toEqual(before);
  });
});

describe("the cap", () => {
  beforeEach(() => {
    addVideo("old", 1);
    addVideo("new", 3);
    addVideo("middle", 2);
  });

  test("leaves the oldest videos queued for the next sync", async () => {
    vi.stubEnv("CONDENSE_MAX_VIDEOS_PER_SYNC", "2");
    expect(await condenseQueue(db)).toEqual({ condensed: 2, failed: [] });
    expect(["new", "middle", "old"].map(status)).toEqual(["done", "done", "queued"]);
    await condenseQueue(db);
    expect(status("old")).toBe("done");
  });

  test("applies to force too, and the next sync goes on without it", async () => {
    await condenseQueue(db, { strategy: fakeStrategy(1) });
    const old = clipRows().map(({ id }) => id);
    const oldClips = () => clipRows().filter(({ id }) => old.includes(id));
    vi.stubEnv("CONDENSE_MAX_VIDEOS_PER_SYNC", "2");
    await condenseQueue(db, { strategy: fakeStrategy(1), force: true });
    // The video that has to wait still has its clip.
    expect(clipRows()).toHaveLength(3);
    expect(oldClips()).toMatchObject([{ videoId: "old" }]);
    await condenseQueue(db, { strategy: fakeStrategy(1) });
    expect(oldClips()).toEqual([]);
  });

  test.each([
    ["0", 0],
    ["", 3],
    ["lots", 3],
    ["-1", 3],
  ])("%j condenses %i of 3 videos", async (cap, condensed) => {
    vi.stubEnv("CONDENSE_MAX_VIDEOS_PER_SYNC", cap);
    expect(await condenseQueue(db)).toEqual({ condensed, failed: [] });
  });

  test("is 20 by default", async () => {
    for (let i = 0; i < 20; i++) addVideo(`extra${i}`);
    expect(await condenseQueue(db)).toEqual({ condensed: 20, failed: [] });
  });
});

describe("failures", () => {
  const throws = () => {
    throw new Error("broken");
  };
  const noClips = "The strategy made no valid clips";
  test.each<[string, ClipStrategy["generate"], string]>([
    ["throws", throws, "broken"],
    ["rejects", async () => throws(), "broken"],
    ["returns nothing", async () => [], noClips],
    ["returns junk", async () => "junk" as unknown as Reel[], noClips],
    [
      "returns a clip that can't be saved",
      async (input, opts) => {
        const reels = await fakeStrategy(1).generate(input, opts);
        return reels.map((reel) => ({ ...reel, hook: {} as string }));
      },
      // The database driver's own words.
      "parameter values",
    ],
  ])("a strategy that %s fails only that video, with the reason", async (_, broken, reason) => {
    addVideo("bad", 2);
    addVideo("good", 1);
    const works = fakeStrategy(1);
    const strategy = fakeStrategy(1, (input, opts) =>
      input.videoId === "bad" ? broken(input, opts) : works.generate(input, opts),
    );
    expect(await condenseQueue(db, { strategy })).toEqual({
      condensed: 1,
      failed: [{ id: "bad", title: "Video bad", error: expect.stringContaining(reason) }],
    });
    expect([status("bad"), status("good")]).toEqual(["failed", "done"]);
    expect(clipRows()).toMatchObject([{ videoId: "good" }]);
  });

  test("a video that failed with the current strategy is only tried again with force", async () => {
    addVideo("a");
    await condenseQueue(db, { strategy: fakeStrategy(1, async () => []) });
    await condenseQueue(db, { strategy: fakeStrategy(1) });
    expect(status("a")).toBe("failed");
    await condenseQueue(db, { strategy: fakeStrategy(1), force: true });
    expect(status("a")).toBe("done");
  });

  test.each<[string, ClipStrategy]>([
    ["version", fakeStrategy(2)],
    ["strategy", { ...fakeStrategy(1), name: "other" }],
  ])("a failed video is tried once with another %s", async (_, changed) => {
    addVideo("a");
    await condenseQueue(db, { strategy: fakeStrategy(1, async () => []) });
    const broken = { ...changed, generate: async () => [] };
    expect((await condenseQueue(db, { strategy: broken })).failed).toHaveLength(1);
    expect(await condenseQueue(db, { strategy: changed })).toEqual({ condensed: 0, failed: [] });
    await condenseQueue(db, { strategy: fakeStrategy(3) });
    expect(status("a")).toBe("done");
    expect(clipRows()).toMatchObject([{ title: "v3" }]);
  });

  test("a failed video whose clips are current again keeps them", async () => {
    addVideo("a");
    await condenseQueue(db, { strategy: fakeStrategy(1) });
    const before = clipRows();
    await condenseQueue(db, { strategy: fakeStrategy(2, async () => []) });
    await condenseQueue(db, { strategy: fakeStrategy(1) });
    expect(status("a")).toBe("done");
    expect(clipRows()).toEqual(before);
  });

  test("an unknown CLIP_STRATEGY fails the queued videos until it is fixed", async () => {
    vi.stubEnv("CLIP_STRATEGY", "no-such-strategy");
    addVideo("a");
    const error = 'CLIP_STRATEGY names an unknown strategy, "no-such-strategy". Available: heuristic';
    expect(await condenseQueue(db)).toEqual({
      condensed: 0,
      failed: [{ id: "a", title: "Video a", error }],
    });
    expect(status("a")).toBe("failed");
    expect(await condenseQueue(db)).toEqual({ condensed: 0, failed: [] });
    vi.stubEnv("CLIP_STRATEGY", "");
    expect(await condenseQueue(db)).toEqual({ condensed: 1, failed: [] });
    expect(status("a")).toBe("done");
  });

  test("a video removed while it is being condensed is skipped", async () => {
    addVideo("a");
    const works = fakeStrategy(1);
    const strategy = fakeStrategy(1, (input, opts) => {
      db.delete(videos).run();
      return works.generate(input, opts);
    });
    expect(await condenseQueue(db, { strategy })).toEqual({ condensed: 0, failed: [] });
    expect(clipRows()).toEqual([]);
  });
});
