import { expect, test } from "vitest";
import { parseChannelRef } from "@/lib/sources/channel-ref";

const ID = "UCdddddddddddddddddddd04";

test.each([
  ["@smallchannel", { handle: "@smallchannel" }],
  ["  @small.channel-1_a ", { handle: "@small.channel-1_a" }],
  ["https://www.youtube.com/@smallchannel", { handle: "@smallchannel" }],
  ["https://m.youtube.com/@smallchannel/shorts?view=0", { handle: "@smallchannel" }],
  ["youtube.com/@smallchannel/", { handle: "@smallchannel" }],
  ["https://www.youtube.com/@%E6%97%A5%E6%9C%AC", { handle: "@日本" }],
  [ID, { id: ID }],
  [`https://www.youtube.com/channel/${ID}`, { id: ID }],
  [`http://youtube.com/channel/${ID}/videos`, { id: ID }],
])("%j names a channel", (input, ref) => {
  expect(parseChannelRef(input)).toEqual(ref);
});

test.each([
  "",
  "@",
  "@two words",
  "smallchannel",
  "UCtooshort",
  "https://vimeo.com/76979871",
  "https://vimeo.com/@smallchannel",
  "https://notyoutube.com/@smallchannel",
  "https://youtube.com.example.com/@smallchannel",
  "https://www.youtube.com/",
  "https://www.youtube.com/watch?v=vid00000001",
  "https://www.youtube.com/channel/UCtooshort",
  "https://www.youtube.com/@%E0%A4%A",
  "ftp://www.youtube.com/@smallchannel",
])("%j doesn't name a channel", (input) => {
  expect(parseChannelRef(input)).toBeNull();
});
