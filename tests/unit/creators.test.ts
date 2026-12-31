import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  addCreator,
  type FeedMix,
  listCreators,
  removeCreator,
  setFeedMix,
  setMuted,
} from "@/lib/creators";
import { type Db, openDatabase } from "@/lib/db";
import { clips, creators, videos } from "@/lib/db/schema";
import { sync, syncCreators } from "@/lib/sync";

const VERITASIUM = "UCaaaaaaaaaaaaaaaaaaaa01";
const SMALL = "UCdddddddddddddddddddd04";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-creators-"));
  db = openDatabase(join(dir, "app.db"));
  vi.stubEnv("YOUTUBE_API_KEY", "test-key");
});

afterEach(() => {
  db.$client.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const seed = (source: string) => db.insert(creators).values({ source, name: source }).run();
const names = () => listCreators(db).map(({ name }) => name);

test("lists the creators in the order they were added", async () => {
  seed("@veritasium");
  seed("@Vsauce");
  await addCreator(db, "@smallchannel");
  expect(names()).toEqual(["@veritasium", "@Vsauce", "Fixture Small Channel"]);
});

test.each([
  "@smallchannel",
  "  @smallchannel ",
  "https://www.youtube.com/@smallchannel",
  `https://www.youtube.com/channel/${SMALL}`,
  SMALL,
])("adds the channel behind %j", async (input) => {
  expect(await addCreator(db, input)).toEqual({ added: "Fixture Small Channel", id: expect.any(Number) });
  expect(listCreators(db)).toMatchObject([
    {
      source: input.trim(),
      channelId: SMALL,
      name: "Fixture Small Channel",
      avatarUrl: "https://fixture.invalid/avatars/smallchannel-240.jpg",
      lastSyncAt: null,
      lastError: null,
    },
  ]);
});

test.each([
  ["", /Enter a YouTube handle/],
  ["https://vimeo.com/76979871", /Enter a YouTube handle/],
  ["@this-channel-does-not-exist-404", /no channel @this-channel/],
])("%j is an error and saves nothing", async (input, message) => {
  expect(await addCreator(db, input)).toEqual({ error: expect.stringMatching(message) });
  expect(names()).toEqual([]);
});

describe("a creator who is already in the list isn't added again", () => {
  test.each(["@veritasium", VERITASIUM])("after their first sync, by %s", async (input) => {
    seed("@veritasium");
    await syncCreators(db);
    expect(await addCreator(db, input)).toEqual({ error: "Veritasium is already in the list" });
    expect(names()).toEqual(["Veritasium"]);
  });

  test.each([
    ["@veritasium", "@Veritasium"],
    ["https://www.youtube.com/@veritasium", "@veritasium"],
    [VERITASIUM, "@veritasium"],
  ])("before their first sync, saved as %s and added by %s", async (source, input) => {
    seed(source);
    expect(await addCreator(db, input)).toEqual({ error: "Veritasium is already in the list" });
    expect(names()).toEqual([source]);
  });

  test("when two requests add them at the same moment", async () => {
    const results = await Promise.all([addCreator(db, "@smallchannel"), addCreator(db, SMALL)]);
    expect(results).toContainEqual({ added: "Fixture Small Channel", id: expect.any(Number) });
    expect(results).toContainEqual({ error: "Fixture Small Channel is already in the list" });
    expect(names()).toEqual(["Fixture Small Channel"]);
  });
});

test("in limited mode a channel ID works, and a handle is an error that says what to do", async () => {
  vi.stubEnv("YOUTUBE_API_KEY", "");
  expect(await addCreator(db, "@smallchannel")).toEqual({
    // Doesn't say "limited mode", which only the badge on `/creators` may.
    error: "Can't look up @smallchannel without an API key. Use its channel ID, or set YOUTUBE_API_KEY",
  });
  expect(names()).toEqual([]);
  expect(await addCreator(db, SMALL)).toEqual({ added: "Fixture Small Channel", id: expect.any(Number) });
  expect(listCreators(db)).toMatchObject([{ channelId: SMALL, avatarUrl: null }]);
});

describe("changing a creator", () => {
  beforeEach(() => {
    seed("@veritasium");
    seed("@Vsauce");
  });

  const idOf = (source: string) => listCreators(db).find((saved) => saved.source === source)!.id;
  const settings = () => listCreators(db).map(({ muted, feedMix }) => ({ muted, feedMix }));
  const untouched = { muted: false, feedMix: "both" };

  test("removing one deletes their videos and clips, and nobody else's", async () => {
    await sync(db);
    const videosOf = (id: number) =>
      db.select().from(videos).all().filter(({ creatorId }) => creatorId === id);
    const kept = videosOf(idOf("@veritasium"));
    const keptIds = kept.map(({ id }) => id);
    const allClips = db.select().from(clips).all();
    const keptClips = allClips.filter(({ videoId }) => keptIds.includes(videoId));
    expect(keptClips).not.toHaveLength(0);
    expect(keptClips.length).toBeLessThan(allClips.length);

    removeCreator(db, idOf("@Vsauce"));
    expect(names()).toEqual(["Veritasium"]);
    expect(db.select().from(videos).all()).toEqual(kept);
    expect(db.select().from(clips).all()).toEqual(keptClips);
  });

  test("a removed creator can be added again", async () => {
    await syncCreators(db);
    removeCreator(db, idOf("@Vsauce"));
    expect(await addCreator(db, "@Vsauce")).toEqual({ added: "Vsauce", id: expect.any(Number) });
  });

  test("a new creator can be synced alone, with the ID that adding them returned", async () => {
    const result = await addCreator(db, "@mitocw");
    if (!("id" in result)) throw new Error(result.error);

    const { creators: synced, clips: made } = await sync(db, { creatorId: result.id });
    expect(synced).toEqual({ synced: 1, failed: [] });
    expect(made.condensed).toBeGreaterThan(0);
    const owners = db.select().from(videos).all().map(({ creatorId }) => creatorId);
    expect(new Set(owners)).toEqual(new Set([result.id]));
    expect(listCreators(db).map(({ lastSyncAt }) => lastSyncAt)).toEqual([null, null, expect.any(Number)]);
  });

  test("syncing a creator who is already gone does nothing", async () => {
    const id = idOf("@Vsauce");
    removeCreator(db, id);
    expect((await sync(db, { creatorId: id })).creators).toEqual({ synced: 0, failed: [] });
    expect(db.select().from(videos).all()).toEqual([]);
  });

  test("muting and unmuting changes only that creator", () => {
    setMuted(db, idOf("@Vsauce"), true);
    expect(settings()).toEqual([untouched, { muted: true, feedMix: "both" }]);
    setMuted(db, idOf("@Vsauce"), false);
    expect(settings()).toEqual([untouched, untouched]);
  });

  test("a feed mix is saved for that creator only", () => {
    setFeedMix(db, idOf("@Vsauce"), "clips");
    expect(settings()).toEqual([untouched, { muted: false, feedMix: "clips" }]);
  });

  test("an unknown feed mix is refused", () => {
    expect(() => setFeedMix(db, idOf("@Vsauce"), "nothing" as FeedMix)).toThrow(/Unknown feed mix/);
    expect(settings()).toEqual([untouched, untouched]);
  });

  test("changing a creator who is already gone does nothing", () => {
    const id = idOf("@Vsauce");
    removeCreator(db, id);
    removeCreator(db, id);
    setMuted(db, id, true);
    setFeedMix(db, id, "shorts");
    expect(settings()).toEqual([untouched]);
  });
});
