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
    ["▶ 0:30 Topic", 30],
    ["▶️0:30 Topic", 30],
    ["→ [0:30] Topic", 30],
    ["👩‍🔬 1:02:03 - Topic", 3723],
    ["1. 0:30 Topic", 30],
    ["12) 0:30 Topic", 30],
    ["(2) 0:30 Topic", 30],
    ["- 2. (0:30) Topic", 30],
    ["2️⃣ 0:30 Topic", 30],
    ["② 0:30 Topic", 30],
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
    "2 0:30 Topic",
    "2.0:30 Topic",
    "2024. 0:30 Topic",
    "▶ Skip to 0:30 for the topic",
    "Topic 0:30",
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
    ["Topic 1:00", 60],
    ["Topic 1:02:03", 3723],
    ["Topic - 1:00", 60],
    ["Topic: 1:00", 60],
    ["Topic (1:00)", 60],
    ["Topic [1:00]  ", 60],
    ["Topic ..... 1:00", 60],
    ["▶️ Topic 1:00", 60],
    ["- Topic | 1:00", 60],
    ["2. Topic 1:00", 60],
    ["2️⃣ Topic 1:00", 60],
  ])("reads %j in a list with the time at the end of every line", (line, start) => {
    expect(parseChapters(`Chapters:\nStart 0:00\n${line}\nEnd 2:00:00`)).toEqual([
      { start: 0, title: "Start" },
      { start, title: "Topic" },
      { start: 7200, title: "End" },
    ]);
  });

  test.each([
    "",
    "1:00",
    "2. 1:00",
    "Topic",
    "Topic1:00",
    "Topic 1:75",
    "Topic 1:02:03:04",
    "Topic 0:30 - 1:00",
    "Open 9:00-17:00",
    "Topic 1:00 is my favourite",
  ])("ends a list with the time at the end of every line at %j", (line) => {
    expect(parseChapters(`One 0:00\nTwo 0:20\n${line}\nThree 20:00`)).toEqual([
      { start: 0, title: "One" },
      { start: 20, title: "Two" },
    ]);
  });

  test("keeps punctuation and numbers in a title before its time", () => {
    const chapters = parseChapters('(Re)starting 0:00\n"Why?" 1:00\nTop 5 2:00\n3 mistakes 3:00');
    expect(chapters.map(({ title }) => title)).toEqual([
      "(Re)starting",
      '"Why?"',
      "Top 5",
      "3 mistakes",
    ]);
  });

  test("skips a time at the end of a line that doesn't move forward", () => {
    const chapters = parseChapters("One 0:00\nTwo 2:00\nTypo 1:00\nThree 3:00");
    expect(chapters.map(({ title }) => title)).toEqual(["One", "Two", "Three"]);
  });

  test("doesn't take prose around a list for chapters", () => {
    const description =
      "The clock runs down to 0:00\n\nOne 0:00\nTwo 1:00\n\nNew videos every Friday at 18:00";
    expect(parseChapters(description).map(({ title }) => title)).toEqual(["One", "Two"]);
  });

  test("prefers a list with the times at the start of the lines", () => {
    const description = "Doors 0:00\nShow 9:00\n\n0:00 One\n1:00 Two";
    expect(parseChapters(description).map(({ title }) => title)).toEqual(["One", "Two"]);
  });

  test.each([
    ["an empty description", ""],
    ["a single chapter", "0:00 Everything"],
    ["a list that starts after 0:00", "0:10 One\n1:00 Two\n2:00 Three"],
    ["a single chapter with its time at the end", "Everything 0:00"],
    ["song lengths", "First song 3:45\nSecond song 4:10\nThird song 5:02"],
    ["a schedule", "Live 23:00 - 0:00\nRerun 1:00 - 2:00"],
  ])("gives no chapters for %s", (_, description) => {
    expect(parseChapters(description)).toEqual([]);
  });
});
