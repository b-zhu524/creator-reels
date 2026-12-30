import { expect, test } from "./support/app";
import { clipTimes } from "./support/clips";
import { sync } from "./support/pages";

test.use({ seed: ["@Vsauce", "@clipschannel"] });

test("C3: a video under 6 minutes without chapters gets one clip at 20%", async ({ app, page }) => {
  await sync(page);

  const times = clipTimes(app, "Four Minutes in the Workshop").map(([, ...time]) => time);
  expect(times).toEqual([[48, 93]]);
});

test("C3: a longer video without chapters gets clips at 20%, 50% and 75%", async ({ app, page }) => {
  await sync(page);

  const clips = clipTimes(app, "What If Everything Was Blue?");
  expect(clips.map(([title]) => title)).toEqual([
    "What If Everything Was Blue? · part 1",
    "What If Everything Was Blue? · part 2",
    "What If Everything Was Blue? · part 3",
  ]);
  // 50% and 75% of 1335s aren't whole seconds, and rounding them is fine.
  [267, 667.5, 1001.25].forEach((expectedStart, i) => {
    const [, start = NaN, end = NaN] = clips[i] ?? [];
    expect(Math.abs(start - expectedStart)).toBeLessThan(1);
    expect(end - start).toBe(45);
  });
});
