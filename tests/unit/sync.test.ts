import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Segment } from "@/lib/condense/types";
import { type Db, openDatabase } from "@/lib/db";
import { clips, creators, videos } from "@/lib/db/schema";
import { syncCreators } from "@/lib/sync";

const VERITASIUM = "UCaaaaaaaaaaaaaaaaaaaa01";
const UNKNOWN = "@this-channel-does-not-exist-404";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-sync-"));
  db = openDatabase(join(dir, "app.db"));
  vi.stubEnv("YOUTUBE_API_KEY", "test-key");
});

afterEach(() => {
  db.$client.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function addCreators(...sources: string[]) {
  for (const source of sources) db.insert(creators).values({ source, name: source }).run();
}

const creatorRows = () => db.select().from(creators).orderBy(creators.id).all();
const videoRows = () => db.select().from(videos).orderBy(videos.id).all();
const videoRow = (id: string) => db.select().from(videos).where(eq(videos.id, id)).get();

describe("with an API key", () => {
  test("saves the channel and its videos, and queues the long ones", async () => {
    addCreators("@veritasium");
    const before = Date.now();
    expect(await syncCreators(db)).toEqual({ synced: 1, failed: [] });

    const [creator] = creatorRows();
    expect(creator).toMatchObject({
      source: "@veritasium",
      channelId: VERITASIUM,
      name: "Veritasium",
      avatarUrl: "https://fixture.invalid/avatars/veritasium-240.jpg",
      lastError: null,
    });
    expect(creator?.lastSyncAt).toBeGreaterThanOrEqual(before);
    expect(videoRows()).toMatchObject([
      { id: "vid00000001", creatorId: creator?.id, durationSec: 98, kind: "short", condenseStatus: null },
      { id: "vid00000004", creatorId: creator?.id, durationSec: 1122, kind: "long", condenseStatus: "queued" },
    ]);
  });

  test("syncing again refreshes the text but keeps the state of a video", async () => {
    addCreators("@veritasium");
    await syncCreators(db);
    const original = videoRow("vid00000004");
    db.update(videos).set({ title: "Old title", watched: true, condenseStatus: "done" }).run();

    await syncCreators(db);
    expect(videoRows()).toHaveLength(2);
    expect(videoRow("vid00000004")).toEqual({ ...original, watched: true, condenseStatus: "done" });
  });

  test("a video saved in limited mode gets its length, and is queued if it is long", async () => {
    addCreators("@veritasium");
    await syncCreators(db);
    const complete = videoRows();
    db.update(videos).set({ durationSec: null, kind: "short", condenseStatus: null }).run();

    await syncCreators(db);
    expect(videoRows()).toEqual(complete);
  });

  test("a creator who changes their handle is still found", async () => {
    addCreators("@veritasium");
    await syncCreators(db);
    db.update(creators).set({ source: UNKNOWN }).run();
    expect(await syncCreators(db)).toEqual({ synced: 1, failed: [] });
  });
});

describe("a saved video whose length has changed", () => {
  const SHORT = "vid00000001"; // 98s
  const LONG = "vid00000004"; // 1122s

  beforeEach(async () => {
    addCreators("@veritasium");
    await syncCreators(db);
  });

  /** Makes a video look as it did before its length changed. */
  function setOld(id: string, old: Partial<typeof videos.$inferInsert>) {
    db.update(videos).set(old).where(eq(videos.id, id)).run();
  }

  function addClip(videoId: string, ...segmentsJson: Segment[]) {
    const strategy = { strategy: "heuristic", strategyVersion: 1 };
    db.insert(clips).values({ videoId, title: "Clip", segmentsJson, ...strategy }).run();
  }

  const clipSegments = () =>
    db.select().from(clips).orderBy(clips.id).all().map((clip) => clip.segmentsJson);

  test("is queued again, without the clips that end after it does", async () => {
    setOld(LONG, { durationSec: 2000, condenseStatus: "done" });
    addClip(LONG, { start: 1077, end: 1122 });
    addClip(LONG, { start: 1077.5, end: 1122.5 });
    addClip(LONG, { start: 1500, end: 1545 });
    // Segments play in array order, so the last one isn't always the latest.
    addClip(LONG, { start: 1110, end: 1130 }, { start: 100, end: 130 });

    await syncCreators(db);
    expect(videoRow(LONG)).toMatchObject({ durationSec: 1122, kind: "long", condenseStatus: "queued" });
    expect(clipSegments()).toEqual([[{ start: 1077, end: 1122 }]]);
  });

  test.each(["done", "failed"] as const)("is queued again if it is longer and was %s", async (old) => {
    setOld(LONG, { durationSec: 600, condenseStatus: old });
    addClip(LONG, { start: 100, end: 145 });

    await syncCreators(db);
    expect(videoRow(LONG)).toMatchObject({ durationSec: 1122, condenseStatus: "queued" });
    expect(clipSegments()).toEqual([[{ start: 100, end: 145 }]]);
  });

  test("loses all its clips if it is now a Short, and other videos keep theirs", async () => {
    setOld(SHORT, { durationSec: 500, kind: "long", condenseStatus: "done" });
    addClip(SHORT, { start: 10, end: 55 });
    addClip(SHORT, { start: 250, end: 295 });
    setOld(LONG, { condenseStatus: "done" });
    addClip(LONG, { start: 200, end: 245 });

    await syncCreators(db);
    expect(videoRow(SHORT)).toMatchObject({ durationSec: 98, kind: "short", condenseStatus: null });
    expect(videoRow(LONG)?.condenseStatus).toBe("done");
    expect(clipSegments()).toEqual([[{ start: 200, end: 245 }]]);
  });

  test("is queued if it was a Short and is now long", async () => {
    setOld(LONG, { durationSec: 90, kind: "short", condenseStatus: null });
    await syncCreators(db);
    expect(videoRow(LONG)).toMatchObject({ durationSec: 1122, kind: "long", condenseStatus: "queued" });
  });
});

describe("a saved video that isn't in YouTube's list", () => {
  const SHORT = "vid00000001";
  const LONG = "vid00000004"; // Published 10 days after the Short.
  const HOUR = 60 * 60 * 1000;

  beforeEach(async () => {
    addCreators("@veritasium");
    await syncCreators(db);
  });

  function saved(id: string) {
    const video = videoRow(id);
    if (!video) throw new Error(`${id} isn't saved`);
    return video;
  }

  /** Saves a copy of the Short that YouTube's fixtures don't know. */
  function addVideo(id: string, changes: Partial<typeof videos.$inferInsert> = {}) {
    db.insert(videos).values({ ...saved(SHORT), id, ...changes }).run();
  }

  /** Answers the requests that follow finding the channel: the list, its videos, the missing ones. */
  function stubApi(...responses: Response[]) {
    const channel = {
      id: VERITASIUM,
      snippet: { title: "Veritasium" },
      contentDetails: { relatedPlaylists: { uploads: "UU1" } },
    };
    const answers = [Response.json({ items: [channel] }), ...responses];
    vi.stubEnv("SOURCES_MODE", "");
    vi.stubGlobal("fetch", async () => answers.shift() ?? Response.error());
  }

  const list = (ids: string[], nextPageToken?: string) =>
    Response.json({ nextPageToken, items: ids.map((videoId) => ({ contentDetails: { videoId } })) });

  const detail = (id: string, publishedAt: number, duration = "PT1M") => ({
    id,
    snippet: { title: id, description: "", publishedAt: new Date(publishedAt) },
    contentDetails: { duration },
  });
  const details = (...ids: string[]) =>
    Response.json({ items: ids.map((id) => detail(id, saved(id).publishedAt)) });

  test("is deleted with its clips if it is gone", async () => {
    addVideo("gone", { kind: "long", durationSec: 600, condenseStatus: "done" });
    const segmentsJson = [{ start: 100, end: 145 }];
    const clip = { title: "Clip", segmentsJson, strategy: "heuristic", strategyVersion: 1 };
    db.insert(clips).values([{ ...clip, videoId: "gone" }, { ...clip, videoId: LONG }]).run();

    expect(await syncCreators(db)).toEqual({ synced: 1, failed: [] });
    expect(videoRows().map(({ id }) => id)).toEqual([SHORT, LONG]);
    expect(db.select().from(clips).all()).toMatchObject([{ videoId: LONG }]);
  });

  test("stays if it was pasted", async () => {
    addVideo("pasted", { kind: "embed", durationSec: null });
    await syncCreators(db);
    expect(videoRow("pasted")).toBeDefined();
  });

  test("stays if it is another creator's", async () => {
    addCreators("@failingchannel");
    addVideo("theirs", { creatorId: creatorRows()[1]?.id });
    await syncCreators(db);
    expect(videoRow("theirs")).toBeDefined();
  });

  test("stays if it is older than a list with more pages", async () => {
    addVideo("older", { publishedAt: saved(LONG).publishedAt - HOUR });
    addVideo("newer", { publishedAt: saved(LONG).publishedAt + HOUR });
    // 50 long videos, so that the sync doesn't go on to the next page.
    const { publishedAt } = saved(LONG);
    const listed = Array.from({ length: 50 }, (_, i) => detail(i ? `new${i}` : LONG, publishedAt, "PT10M"));
    stubApi(list([LONG], "more"), Response.json({ items: listed }), details());

    expect(await syncCreators(db)).toEqual({ synced: 1, failed: [] });
    expect(videoRow("older")).toBeDefined();
    expect(videoRow(SHORT)).toBeDefined();
    expect(videoRow("newer")).toBeUndefined();
  });

  test("stays if YouTube still finds it by its ID", async () => {
    addVideo("unlisted");
    stubApi(list([LONG, SHORT]), details(LONG, SHORT), details("unlisted"));
    expect(await syncCreators(db)).toEqual({ synced: 1, failed: [] });
    expect(videoRow("unlisted")).toBeDefined();
  });

  test("stays if looking it up fails, which is reported", async () => {
    addVideo("unsure");
    stubApi(list([LONG, SHORT]), details(LONG, SHORT), new Response("Oops", { status: 500 }));
    expect(await syncCreators(db)).toMatchObject({ synced: 0, failed: [{ name: "Veritasium" }] });
    expect(videoRow("unsure")).toBeDefined();
  });

  test("stays in limited mode, where the list says less", async () => {
    addVideo("unsure");
    vi.stubEnv("YOUTUBE_API_KEY", "");
    await syncCreators(db);
    expect(videoRow("unsure")).toBeDefined();
  });
});

describe("without an API key", () => {
  beforeEach(() => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
  });

  test("saves the videos in the feed to be played whole", async () => {
    addCreators(VERITASIUM);
    await syncCreators(db);
    expect(creatorRows()).toMatchObject([{ name: "Veritasium", channelId: VERITASIUM, avatarUrl: null }]);
    expect(videoRows()).toHaveLength(15);
    for (const video of videoRows()) {
      expect(video).toMatchObject({ durationSec: null, kind: "short", condenseStatus: null });
    }
  });

  test("keeps what only a sync with a key can know", async () => {
    addCreators("@veritasium");
    const known = { durationSec: 500, kind: "long", condenseStatus: "done" } as const;
    // The handle can't be looked up here, but the ID from an earlier sync can.
    db.update(creators).set({ channelId: VERITASIUM, avatarUrl: "https://example.com/a.jpg" }).run();
    await syncCreators(db);
    const original = videoRows();
    db.update(videos).set({ ...known, title: "Old title" }).run();

    await syncCreators(db);
    expect(videoRows()).toEqual(original.map((video) => ({ ...video, ...known })));
    expect(creatorRows()).toMatchObject([{ avatarUrl: "https://example.com/a.jpg", lastError: null }]);
  });
});

describe("failures", () => {
  test("are recorded per creator and don't stop the others", async () => {
    addCreators("@failingchannel", "@Vsauce", UNKNOWN, "@veritasium");
    const result = await syncCreators(db);

    expect(result.synced).toBe(2);
    expect(result.failed.map(({ name }) => name)).toEqual(["Fixture Failing Channel", UNKNOWN]);
    const [failing, vsauce, unknown, veritasium] = creatorRows();
    // Its channel was found, and only listing its videos failed.
    expect(failing).toMatchObject({ name: "Fixture Failing Channel", lastError: result.failed[0]?.error });
    expect(unknown).toMatchObject({ name: UNKNOWN, channelId: null, lastError: result.failed[1]?.error });
    expect(unknown?.lastError).toContain(UNKNOWN);
    expect(unknown?.lastSyncAt).not.toBeNull();
    expect([vsauce?.lastError, veritasium?.lastError]).toEqual([null, null]);
    expect(new Set(videoRows().map((video) => video.creatorId))).toEqual(
      new Set([vsauce?.id, veritasium?.id]),
    );
  });

  test("are cleared by the next sync that works", async () => {
    addCreators("@veritasium");
    db.update(creators).set({ lastError: "It broke" }).run();
    await syncCreators(db);
    expect(creatorRows()).toMatchObject([{ lastError: null }]);
  });

  test("a channel that is in the list twice is an error on the second entry", async () => {
    addCreators("@veritasium", VERITASIUM);
    const { synced, failed } = await syncCreators(db);
    expect(synced).toBe(1);
    expect(failed).toEqual([{ name: VERITASIUM, error: expect.stringMatching(/already.*Veritasium/) }]);
    expect(videoRows()).toHaveLength(2);
  });
});
