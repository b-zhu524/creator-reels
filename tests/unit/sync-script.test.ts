import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "creator-reels-sync-script-"));
  writeFileSync(join(dir, "creators.yaml"), 'creators:\n  - youtube: "@veritasium"\n');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("prints why a video got no clips, and still succeeds", () => {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "scripts/sync.ts"],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_PATH: join(dir, "app.db"),
        CREATORS_FILE: join(dir, "creators.yaml"),
        SOURCES_MODE: "fixture",
        YOUTUBE_API_KEY: "test-key",
        CLIP_STRATEGY: "typo",
        CONDENSE_MAX_VIDEOS_PER_SYNC: "",
      },
    },
  );
  expect(stdout).toBe("Synced 1 of 1 creators\nMade clips from 0 videos\n");
  expect(stderr).toMatch(
    /^Couldn't make clips from ".+": CLIP_STRATEGY names an unknown strategy, "typo"\. Available: heuristic$/m,
  );
  expect(status).toBe(0);
});
