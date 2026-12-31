import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { type Db, openDatabase } from "@/lib/db";
import { creators, videos } from "@/lib/db/schema";
import { addPastedVideo } from "@/lib/pasted-videos";

const TIKTOK_URL = "https://www.tiktok.com/@fixture.creator/video/7123456789012345678";
const TIKTOK_TITLE = "A short clip from a fixture TikTok creator";

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-pasted-"));
  db = openDatabase(join(dir, "app.db"));
  for (const id of [1, 2]) {
    db.insert(creators).values({ id, source: `@c${id}`, name: `Creator ${id}` }).run();
  }
});

afterEach(() => {
  db.$client.close();
  rmSync(dir, { recursive: true, force: true });
});

const saved = () => db.select().from(videos).all();

test("saves a video under the creator, dated when it was added", async () => {
  const before = Date.now();
  expect(await addPastedVideo(db, 2, ` ${TIKTOK_URL}?lang=en `)).toEqual({ added: TIKTOK_TITLE });
  expect(saved()).toMatchObject([
    {
      id: "tiktok:7123456789012345678",
      creatorId: 2,
      title: TIKTOK_TITLE,
      kind: "embed",
      durationSec: null,
      condenseStatus: null,
      originalUrl: TIKTOK_URL,
      thumbnailUrl: "https://fixture.invalid/tiktok/7123456789012345678-thumb.jpg",
      watched: false,
    },
  ]);
  expect(saved()[0]!.publishedAt).toBeGreaterThanOrEqual(before);
  expect(saved()[0]!.publishedAt).toBeLessThanOrEqual(Date.now());
});

test.each([1, 2])("a saved video isn't added again, here under creator %i", async (creatorId) => {
  await addPastedVideo(db, 1, TIKTOK_URL);
  const before = saved();
  expect(await addPastedVideo(db, creatorId, `${TIKTOK_URL}?lang=en`)).toEqual({
    error: "This video was already added under Creator 1",
  });
  expect(saved()).toEqual(before);
});

test.each([
  ["", /full URL/],
  ["https://www.youtube.com/shorts/vid00000001", /full URL/],
  ["https://www.tiktok.com/@some.one/video/7000000000000000001", /TikTok.*public/],
])("%j is an error and saves nothing", async (input, message) => {
  expect(await addPastedVideo(db, 1, input)).toEqual({ error: expect.stringMatching(message) });
  expect(saved()).toEqual([]);
});

test("a creator who is gone is an error and saves nothing", async () => {
  expect(await addPastedVideo(db, 99, TIKTOK_URL)).toEqual({
    error: "This creator is no longer in the list",
  });
  expect(saved()).toEqual([]);
});
