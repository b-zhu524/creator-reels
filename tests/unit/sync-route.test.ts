import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/sync/route";
import { listCreators } from "@/lib/creators";
import { getDb } from "@/lib/db";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-sync-route-"));
  const creatorsFile = join(dir, "creators.yaml");
  writeFileSync(creatorsFile, `creators:\n  - youtube: "@veritasium"\n  - youtube: "@Vsauce"\n`);
  vi.stubEnv("DATABASE_PATH", join(dir, "app.db"));
  vi.stubEnv("CREATORS_FILE", creatorsFile);
  vi.stubEnv("YOUTUBE_API_KEY", "test-key");
});

afterEach(() => {
  getDb().$client.close();
  // Otherwise the next test gets this one's closed database.
  delete (globalThis as { creatorReelsDb?: unknown }).creatorReelsDb;
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const post = (query = "") => POST(new Request(`http://localhost/api/sync${query}`, { method: "POST" }));
const isSynced = () => listCreators(getDb()).map(({ lastSyncAt }) => lastSyncAt !== null);

test("syncs every creator without a parameter", async () => {
  expect((await post()).status).toBe(200);
  expect(isSynced()).toEqual([true, true]);
});

test("syncs only the creator with the given ID", async () => {
  const [, second] = listCreators(getDb());
  expect((await post(`?creator=${second?.id}`)).status).toBe(200);
  expect(isSynced()).toEqual([false, true]);
});

test.each(["", "abc", "1.5", "-1"])("refuses the ID %j and syncs nobody", async (id) => {
  expect((await post(`?creator=${id}`)).status).toBe(400);
  expect(isSynced()).toEqual([false, false]);
});
