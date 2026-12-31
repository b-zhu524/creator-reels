import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { addCreator, listCreators } from "@/lib/creators";
import { type Db, openDatabase } from "@/lib/db";
import { creators } from "@/lib/db/schema";
import { syncCreators } from "@/lib/sync";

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
  expect(await addCreator(db, input)).toEqual({ added: "Fixture Small Channel" });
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
    expect(results).toContainEqual({ added: "Fixture Small Channel" });
    expect(results).toContainEqual({ error: "Fixture Small Channel is already in the list" });
    expect(names()).toEqual(["Fixture Small Channel"]);
  });
});

test("in limited mode a channel ID works, and a handle is an error that says what to do", async () => {
  vi.stubEnv("YOUTUBE_API_KEY", "");
  expect(await addCreator(db, "@smallchannel")).toEqual({
    error: expect.stringContaining("limited mode"),
  });
  expect(names()).toEqual([]);
  expect(await addCreator(db, SMALL)).toEqual({ added: "Fixture Small Channel" });
  expect(listCreators(db)).toMatchObject([{ channelId: SMALL, avatarUrl: null }]);
});
