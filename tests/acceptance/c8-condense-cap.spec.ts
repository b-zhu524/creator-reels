import { expect, test } from "./support/app";
import { condenseStatuses, savedClips } from "./support/clips";
import { sync } from "./support/pages";

test.use({ appEnv: { CONDENSE_MAX_VIDEOS_PER_SYNC: "2" } });

test("C8: a sync condenses no more videos than the cap, and the next one continues", async ({
  app,
  page,
}) => {
  const videosWithClips = () => new Set(savedClips(app).map((clip) => clip.video)).size;

  await sync(page);
  expect(condenseStatuses(app)).toEqual({ done: 2, queued: 1 });
  expect(videosWithClips()).toBe(2);

  await sync(page);
  expect(condenseStatuses(app)).toEqual({ done: 3 });
  expect(videosWithClips()).toBe(3);
});
