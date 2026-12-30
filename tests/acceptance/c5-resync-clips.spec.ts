import { type App, expect, test } from "./support/app";
import { savedClips } from "./support/clips";

const EDITED = "Edited by the test";
const OUTDATED_VIDEO = "The Science of Thinking";

// A clip that still has the edited title was left alone. One without it was generated again.
const editTitles = (app: App) => app.execute(`UPDATE clips SET title = '${EDITED}'`);

test("C5: syncing again keeps the clips, and --force replaces them", async ({ app }) => {
  await app.sync();
  const generated = savedClips(app);
  expect(generated).not.toHaveLength(0);

  editTitles(app);
  await app.sync();
  expect(savedClips(app)).toEqual(generated.map((clip) => ({ ...clip, title: EDITED })));

  await app.sync("--force");
  expect(savedClips(app)).toEqual(generated);
});

test("C5: syncing again replaces only clips from another strategy version", async ({ app }) => {
  await app.sync();
  const generated = savedClips(app);
  expect(generated.map((clip) => clip.video)).toContain(OUTDATED_VIDEO);

  editTitles(app);
  app.execute(`
    UPDATE clips SET strategy_version = 0
    WHERE video_id = (SELECT id FROM videos WHERE title = '${OUTDATED_VIDEO}')`);
  await app.sync();
  expect(savedClips(app)).toEqual(
    generated.map((clip) => (clip.video === OUTDATED_VIDEO ? clip : { ...clip, title: EDITED })),
  );
});
