import { expect, test } from "./support/app";
import { sync } from "./support/pages";

// With a cap of 0 nothing is condensed during the sync, so queued videos stay queued.
test.use({ appEnv: { CONDENSE_MAX_VIDEOS_PER_SYNC: "0" } });

test("A7: videos are stored as short or long, and long ones are queued", async ({ app, page }) => {
  await sync(page);

  const videos = app.query("SELECT duration_sec, kind, condense_status FROM videos ORDER BY duration_sec");
  expect(videos).toEqual([
    { duration_sec: 89, kind: "short", condense_status: null },
    { duration_sec: 98, kind: "short", condense_status: null },
    { duration_sec: 132, kind: "short", condense_status: null },
    { duration_sec: 1122, kind: "long", condense_status: "queued" },
    { duration_sec: 1335, kind: "long", condense_status: "queued" },
    { duration_sec: 3080, kind: "long", condense_status: "queued" },
  ]);
});
