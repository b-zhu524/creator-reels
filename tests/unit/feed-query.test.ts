import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/feed/route";
import { type Db, getDb } from "@/lib/db";
import { clips, creators, videos } from "@/lib/db/schema";
import type { FeedItem } from "@/lib/feed-item";
import { type FeedResponse, loadFeed, parseFeedQuery } from "@/lib/feed-query";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-feed-"));
  vi.stubEnv("DATABASE_PATH", join(dir, "app.db"));
  db = getDb();
  // The ones from creators.yaml.
  db.delete(creators).run();
  addCreator(1);
  addCreator(2);
});

afterEach(() => {
  db.$client.close();
  // `getDb` keeps the database it opened, but every test needs a new one.
  delete (globalThis as { creatorReelsDb?: Db }).creatorReelsDb;
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

function addCreator(id: number) {
  const avatarUrl = `https://fixture.invalid/${id}.jpg`;
  db.insert(creators).values({ id, source: `@c${id}`, name: `Creator ${id}`, avatarUrl }).run();
}

type VideoValues = Partial<typeof videos.$inferInsert>;

/** A Short unless `values` says otherwise. A higher `publishedAt` is newer. */
function addVideo(id: string, creatorId: number, publishedAt: number, values: VideoValues = {}) {
  db.insert(videos)
    .values({ id, creatorId, title: `Video ${id}`, kind: "short", publishedAt, ...values })
    .run();
}

const SEGMENTS = [
  { start: 60, end: 80, caption: "First" },
  { start: 10, end: 30 },
];

/** A long video with one clip per ID. */
function addClips(videoId: string, creatorId: number, publishedAt: number, clipIds: number[]) {
  addVideo(videoId, creatorId, publishedAt, { kind: "long", condenseStatus: "done" });
  for (const id of clipIds) {
    db.insert(clips)
      .values({
        id,
        videoId,
        title: `Clip ${id}`,
        segmentsJson: SEGMENTS,
        strategy: "heuristic",
        strategyVersion: 1,
      })
      .run();
  }
}

/** Short names for items: the video ID, plus the clip ID for a clip. */
const names = (items: FeedItem[]) =>
  items.map((item) => (item.kind === "clip" ? `${item.videoId}/${item.clipId}` : item.videoId));

const EVERYTHING = { cursor: null, creatorId: null, hideWatched: false };
const load = (query = {}) => names(loadFeed(db, { ...EVERYTHING, ...query }).items);

test("an item holds what its card needs, and nothing else", () => {
  addVideo("s", 1, 2000, { watched: true, description: "Long text" });
  addClips("l", 2, 1000, [7]);
  expect(loadFeed(db, EVERYTHING)).toEqual({
    items: [
      {
        kind: "short",
        videoId: "s",
        videoTitle: "Video s",
        publishedAt: 2000,
        watched: true,
        creator: { id: 1, name: "Creator 1", avatarUrl: "https://fixture.invalid/1.jpg" },
      },
      {
        kind: "clip",
        clipId: 7,
        title: "Clip 7",
        hook: null,
        segments: SEGMENTS,
        videoId: "l",
        videoTitle: "Video l",
        publishedAt: 1000,
        watched: false,
        creator: { id: 2, name: "Creator 2", avatarUrl: "https://fixture.invalid/2.jpg" },
      },
    ],
    nextCursor: null,
  });
});

test("a pasted video's item also has its URL and its image", () => {
  const originalUrl = "https://www.tiktok.com/@a/video/1";
  const thumbnailUrl = "https://fixture.invalid/thumb.jpg";
  addVideo("tiktok:1", 1, 2, { kind: "embed", originalUrl, thumbnailUrl });
  addVideo("instagram:a", 2, 1, { kind: "embed" });
  expect(loadFeed(db, EVERYTHING).items).toMatchObject([
    { kind: "embed", videoId: "tiktok:1", originalUrl, imageUrl: thumbnailUrl },
    { kind: "embed", videoId: "instagram:a", originalUrl: null, imageUrl: null },
  ]);
});

describe("what is in the feed", () => {
  test("no long video without clips", () => {
    addVideo("queued", 1, 3, { kind: "long", condenseStatus: "queued" });
    addVideo("failed", 1, 2, { kind: "long", condenseStatus: "failed" });
    addVideo("s", 1, 1);
    expect(load()).toEqual(["s"]);
  });

  test("the clips a video still has while it waits to be condensed again", () => {
    addClips("l", 1, 1, [1]);
    db.update(videos).set({ condenseStatus: "queued" }).run();
    expect(load()).toEqual(["l/1"]);
  });

  test("no muted creators, even if one is chosen", () => {
    addVideo("a", 1, 2);
    addVideo("b", 2, 1);
    db.update(creators).set({ muted: true }).where(eq(creators.id, 1)).run();
    expect(load()).toEqual(["b"]);
    expect(load({ creatorId: 1 })).toEqual([]);
  });

  test.each([
    ["both", ["s1", "l1/1", "e1", "s2"]],
    ["shorts", ["s1", "e1", "s2"]],
    ["clips", ["l1/1", "e1", "s2"]],
  ] as const)("each creator's own feed mix (%s)", (feedMix, expected) => {
    addVideo("s1", 1, 4);
    addClips("l1", 1, 3, [1]);
    addVideo("e1", 1, 2, { kind: "embed" });
    addVideo("s2", 2, 1);
    db.update(creators).set({ feedMix }).where(eq(creators.id, 1)).run();
    expect(load().toSorted()).toEqual(expected.toSorted());
  });

  test("only the chosen creator", () => {
    addVideo("a", 1, 3);
    addVideo("b", 2, 2);
    addClips("l", 1, 1, [1]);
    expect(load({ creatorId: 1 })).toEqual(["a", "l/1"]);
    expect(load({ creatorId: 99 })).toEqual([]);
  });

  test("no watched items if they are hidden, but the other clips of a watched clip's video", () => {
    addVideo("seen", 1, 4, { watched: true });
    addVideo("s", 1, 3);
    addClips("l", 2, 2, [1, 2]);
    addVideo("pasted", 2, 1, { kind: "embed", watched: true });
    db.update(clips).set({ watched: true }).where(eq(clips.id, 1)).run();
    expect(load()).toHaveLength(5);
    expect(load({ hideWatched: true })).toEqual(["s", "l/2"]);
    expect(load({ hideWatched: true, creatorId: 2 })).toEqual(["l/2"]);
  });
});

describe("why there is nothing to show", () => {
  const reason = (query = {}) => loadFeed(db, { ...EVERYTHING, ...query }).emptyReason;
  const change = (id: number, values: Partial<typeof creators.$inferInsert>) =>
    db.update(creators).set(values).where(eq(creators.id, id)).run();

  test("every creator is muted, whether synced or not", () => {
    addVideo("a", 1, 1);
    change(1, { muted: true, lastSyncAt: 1 });
    change(2, { muted: true });
    expect(reason()).toBe("all-muted");
    expect(reason({ hideWatched: true })).toBe("all-muted");
  });

  test("no creator has been synced yet, leaving out muted ones", () => {
    expect(reason()).toBe("never-synced");
    change(1, { muted: true, lastSyncAt: 1 });
    expect(reason()).toBe("never-synced");
  });

  test("the chosen creator hasn't been synced yet, but another one has", () => {
    change(1, { lastSyncAt: 1 });
    expect(reason({ creatorId: 2 })).toBe("never-synced");
    expect(reason({ creatorId: 1 })).toBeUndefined();
    expect(reason()).toBeUndefined();
  });

  test("neither, if only the chosen creator is muted or everyone was removed", () => {
    change(1, { muted: true });
    expect(reason({ creatorId: 1 })).toBeUndefined();
    db.delete(creators).run();
    expect(reason()).toBeUndefined();
  });

  test("neither, if everything is watched and hidden", () => {
    addVideo("a", 1, 1, { watched: true });
    change(1, { lastSyncAt: 1 });
    expect(reason({ hideWatched: true })).toBeUndefined();
  });

  test("none with something to show, or on a later page", () => {
    addVideo("a", 1, 1);
    expect(reason()).toBeUndefined();
    db.delete(videos).run();
    expect(reason({ cursor: { last: [[1, "a"]], reached: {}, passedOver: [] } })).toBeUndefined();
  });
});

describe("parameters", () => {
  const parse = (search: string) => parseFeedQuery(new URLSearchParams(search));

  test("are all optional", () => {
    expect(parse("")).toEqual(EVERYTHING);
  });

  test("are read together", () => {
    expect(parse("creator=2&hideWatched=1")).toEqual({
      cursor: null,
      creatorId: 2,
      hideWatched: true,
    });
    expect(parse("hideWatched=0")).toEqual(EVERYTHING);
  });

  test.each([
    ["cursor=", /cursor/],
    ["cursor=10", /cursor/],
    ["creator=", /creator/],
    ["creator=@c1", /creator/],
    ["creator=1.5", /creator/],
    ["hideWatched=yes", /hideWatched/],
  ])("%j is an error", (search, message) => {
    expect(parse(search)).toEqual({ error: expect.stringMatching(message) });
  });
});

describe("GET /api/feed", () => {
  const get = (params: Record<string, string> = {}) =>
    GET(new Request(`http://localhost/api/feed?${new URLSearchParams(params)}`));

  test("gives 10 items at a time, and skips none that were watched in between", async () => {
    const ids = Array.from({ length: 25 }, (_, index) => `v${index + 10}`);
    ids.forEach((id, index) => addVideo(id, 1 + (index % 2), 1000 - index));

    const shown: string[][] = [];
    let cursor: string | null = null;
    do {
      const params: Record<string, string> = { hideWatched: "1" };
      if (cursor !== null) params.cursor = cursor;
      const response = await get(params);
      expect(response.status).toBe(200);
      const page = (await response.json()) as FeedResponse;
      shown.push(names(page.items));
      for (const { videoId } of page.items) {
        db.update(videos).set({ watched: true }).where(eq(videos.id, videoId)).run();
      }
      cursor = page.nextCursor;
    } while (cursor !== null);

    expect(shown.map((page) => page.length)).toEqual([10, 10, 5]);
    expect(shown.flat()).toEqual(ids);
  });

  test("answers a parameter it can't read with a 400 that says which", async () => {
    const response = await get({ cursor: "broken" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: expect.stringMatching(/cursor/) });
  });
});

describe("POST /api/feed", () => {
  const NOTHING_LOADED = { ...EVERYTHING, known: [], insertAt: 0 };
  const post = (body: unknown) =>
    POST(new Request("http://localhost/api/feed", { method: "POST", body: JSON.stringify(body) }));
  const look = async (query: object = {}) => {
    const response = await post({ ...NOTHING_LOADED, ...query });
    expect(response.status).toBe(200);
    return (await response.json()) as FeedResponse;
  };

  test("gives only what isn't loaded, all at once", async () => {
    addVideo("old", 1, 1);
    for (let index = 10; index < 25; index++) addVideo(`v${index}`, 1 + (index % 2), index);
    const { items } = await look({ known: ["video:old"], insertAt: 1 });
    expect(items).toHaveLength(15);
    expect(names(items)).not.toContain("old");
  });

  test("leaves out what the cursor still brings", async () => {
    for (let index = 10; index < 25; index++) addVideo(`v${index}`, 1, index);
    const first = loadFeed(db, EVERYTHING);
    addVideo("new", 1, 99);
    const known = first.items.map(({ videoId }) => `video:${videoId}`);
    const { items } = await look({ known, insertAt: 1, cursor: first.nextCursor });
    expect(names(items)).toEqual(["new"]);
  });

  test("keeps to the filter", async () => {
    addVideo("a", 1, 3);
    addVideo("b", 2, 2);
    addVideo("seen", 1, 1, { watched: true });
    expect(names((await look({ creatorId: 1 })).items)).toEqual(["a", "seen"]);
    expect(names((await look({ creatorId: 1, hideWatched: true })).items)).toEqual(["a"]);
  });

  test("counts the hidden items on screen for the order", async () => {
    addVideo("a", 1, 1, { watched: true });
    addVideo("b", 1, 2, { watched: true });
    addVideo("new", 1, 9);
    addVideo("other", 2, 8);
    const known = ["video:b", "video:a"];
    const { items } = await look({ hideWatched: true, known, insertAt: 2 });
    expect(names(items)).toEqual(["other", "new"]);
  });

  test("says why there is still nothing, but only if nothing is loaded", async () => {
    expect((await look()).emptyReason).toBe("never-synced");
    expect((await look({ known: ["video:gone"], insertAt: 1 })).emptyReason).toBeUndefined();
    addVideo("a", 1, 1);
    expect((await look()).emptyReason).toBeUndefined();
  });

  test.each([
    ["no object", null],
    ["no known items", { ...NOTHING_LOADED, known: undefined }],
    ["known items that aren't text", { ...NOTHING_LOADED, known: [1] }],
    ["a position outside the known items", { ...NOTHING_LOADED, insertAt: 1 }],
    ["a broken cursor", { ...NOTHING_LOADED, cursor: "broken" }],
    ["a creator that isn't an ID", { ...NOTHING_LOADED, creatorId: "1" }],
    ["a switch that is neither on nor off", { ...NOTHING_LOADED, hideWatched: 1 }],
  ])("answers %s with a 400", async (_, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: expect.any(String) });
  });
});
