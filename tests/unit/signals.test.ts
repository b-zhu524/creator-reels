import { describe, expect, test } from "vitest";
import { parseChapters } from "@/lib/condense/signals";
import signals from "../fixtures/condense/signals.json";

describe("parseChapters", () => {
  test.each(Object.values(signals))("finds the chapters of $title", ({ description, chapters }) => {
    expect(parseChapters(description)).toEqual(chapters);
  });

  test.each([
    ["0:30 Topic", 30],
    ["00:30 Topic", 30],
    ["01:02:03 Topic", 3723],
    ["1:02:03 Topic", 3723],
    ["75:00 Topic", 4500],
    ["[0:30] Topic", 30],
    ["(0:30) Topic", 30],
    ["[1:02:03] - Topic", 3723],
    ["0:30 - Topic", 30],
    ["0:30 – Topic", 30],
    ["0:30 — Topic", 30],
    ["0:30: Topic", 30],
    ["0:30 | Topic", 30],
    ["- 0:30 Topic", 30],
    ["  • 0:30\tTopic  ", 30],
  ])("reads %j", (line, start) => {
    expect(parseChapters(`0:00 Start\n${line}`)).toEqual([
      { start: 0, title: "Start" },
      { start, title: "Topic" },
    ]);
  });

  test.each([
    "0:30",
    "0:30 -",
    "0:75 Topic",
    "0:5 Topic",
    "1:75:00 Topic",
    "1:02:3 Topic",
    "1:02:03:04 Topic",
    "10:30am Topic",
    "Skip to 0:30 for the topic",
    "2024 Topic",
  ])("does not read %j as a chapter", (line) => {
    expect(parseChapters(`0:00 Start\n${line}\n20:00 End`)).toEqual([
      { start: 0, title: "Start" },
      { start: 1200, title: "End" },
    ]);
  });

  test("keeps punctuation and later timestamps in a title", () => {
    const chapters = parseChapters("0:00 (Re)starting: a - b | c\n1:00 - What happened at 3:15?");
    expect(chapters.map(({ title }) => title)).toEqual([
      "(Re)starting: a - b | c",
      "What happened at 3:15?",
    ]);
  });

  test("finds the list between other text, with Windows line endings", () => {
    const description = "My best video yet!\r\n\r\nChapters:\r\n0:00 One\r\n\r\n1:00 Two\r\n\r\nThanks!";
    expect(parseChapters(description)).toEqual([
      { start: 0, title: "One" },
      { start: 60, title: "Two" },
    ]);
  });

  test("ignores timestamps before 0:00 and any that don't move forward", () => {
    const description =
      "5:00 is my favourite part\n0:00 One\n2:00 Two\n1:00 Typo\n2:00 Again\n3:00 Three";
    expect(parseChapters(description).map(({ title }) => title)).toEqual(["One", "Two", "Three"]);
  });

  test.each([
    ["an empty description", ""],
    ["a single chapter", "0:00 Everything"],
    ["a list that starts after 0:00", "0:10 One\n1:00 Two\n2:00 Three"],
  ])("gives no chapters for %s", (_, description) => {
    expect(parseChapters(description)).toEqual([]);
  });
});
