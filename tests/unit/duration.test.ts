import { expect, test } from "vitest";
import { classifyVideo, parseIsoDuration } from "@/lib/sources/duration";

test.each([
  ["PT45S", 45],
  ["PT4M", 240],
  ["PT2M12S", 132],
  ["PT1H", 3600],
  ["PT1H5S", 3605],
  ["PT1H2M3S", 3723],
  ["PT90M", 5400],
  ["P1D", 86_400],
  ["P1DT2H3M4S", 93_784],
  ["P1W", 604_800],
  ["P0D", 0],
  ["PT0S", 0],
])("%s is %i seconds", (text, seconds) => {
  expect(parseIsoDuration(text)).toBe(seconds);
});

test.each(["", "P", "PT", "P1DT", "1M30S", "P5M", "PT5D", "PT3S2M", "PT-5S", "PT1M30", "1:30", " PT5S", "PT5S\n"])(
  "%j is not a duration",
  (text) => {
    expect(parseIsoDuration(text)).toBeNull();
  },
);

test.each([
  [1, "short"],
  [180, "short"],
  [181, "long"],
  [3080, "long"],
])("a video of %i seconds is %s", (seconds, kind) => {
  expect(classifyVideo(seconds)).toBe(kind);
});

test("a video of unknown length is played whole, like a Short", () => {
  expect(classifyVideo(null)).toBe("short");
});
