import { describe, expect, test } from "vitest";
import { encodeCursor, type FeedPage, feedPage, fitsFeedMix, newItems, parseCursor } from "@/lib/feed";
import { type FeedItem, itemKey } from "@/lib/feed-item";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-01T12:00:00Z");

/** What a Short and a clip have in common. `age` is in hours. */
const common = (creatorId: number, videoId: string, age: number) => ({
  videoId,
  videoTitle: `Video ${videoId}`,
  publishedAt: NOW - age * HOUR,
  watched: false,
  creator: { id: creatorId, name: `Creator ${creatorId}`, avatarUrl: null },
});

const short = (creatorId: number, videoId: string, age: number): FeedItem => ({
  ...common(creatorId, videoId, age),
  kind: "short",
});

/** One clip per ID, all from the same video. */
const clipsOf = (creatorId: number, videoId: string, age: number, clipIds: number[]): FeedItem[] =>
  clipIds.map((clipId) => ({
    ...common(creatorId, videoId, age),
    kind: "clip",
    clipId,
    title: `Clip ${clipId}`,
    hook: null,
    segments: [{ start: 0, end: 45 }],
  }));

/** Short names for items: the video ID, plus the clip ID for a clip. */
const names = (items: FeedItem[]) =>
  items.map((item) => (item.kind === "clip" ? `${item.videoId}/${item.clipId}` : item.videoId));

const order = (items: FeedItem[]) => names(feedPage(items, null, items.length).items);

/** The next page, with the cursor sent through text as in a URL. */
const nextPage = (items: FeedItem[], page: FeedPage, size?: number) => {
  const cursor = parseCursor(encodeCursor(page.nextCursor!));
  expect(cursor).not.toBeNull();
  return feedPage(items, cursor, size);
};

/** Always the same numbers from 0 to 1, so that a failure can be repeated. */
function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

/** Shorts and clipped videos by a few creators, some published at the same moment. */
function randomFeed(seed: number): FeedItem[] {
  const random = randomNumbers(seed);
  const creatorCount = 1 + Math.floor(random() * 4);
  return Array.from({ length: 30 }, (_, index) => {
    const creatorId = 1 + Math.floor(random() ** 2 * creatorCount);
    const age = Math.floor(random() * 25);
    const clipCount = Math.floor(random() * 4);
    const clipIds = Array.from({ length: clipCount }, (_, clip) => index * 3 + clip + 1);
    return clipCount === 0
      ? [short(creatorId, `v${index}`, age)]
      : clipsOf(creatorId, `v${index}`, age, clipIds);
  }).flat();
}

const SEEDS = Array.from({ length: 50 }, (_, index) => index + 1);

describe("order", () => {
  test("newest first, whatever order the items come in", () => {
    expect(order([short(1, "b", 2), short(2, "c", 3), short(3, "a", 1)])).toEqual(["a", "b", "c"]);
  });

  test("a creator never has three items in a row while others have some left", () => {
    const items = [
      ...["a1", "a2", "a3", "a4", "a5"].map((id, index) => short(1, id, index)),
      short(2, "b1", 10),
      short(2, "b2", 11),
    ];
    expect(order(items)).toEqual(["a1", "a2", "b1", "a3", "a4", "b2", "a5"]);
  });

  test("two clips of one video are kept apart by the next newest item", () => {
    const items = [...clipsOf(1, "a", 1, [1, 2, 3]), short(2, "b", 2), short(3, "c", 3)];
    expect(order(items)).toEqual(["a/1", "b", "a/2", "c", "a/3"]);
  });

  test("when only one creator is left, their items still alternate between videos", () => {
    const items = [...clipsOf(1, "a", 1, [1, 2]), ...clipsOf(1, "b", 2, [3, 4])];
    expect(order(items)).toEqual(["a/1", "b/3", "a/2", "b/4"]);
  });

  test("when only clips of one video are left, they follow each other", () => {
    const items = [short(2, "b", 1), ...clipsOf(1, "a", 2, [1, 2, 3])];
    expect(order(items)).toEqual(["b", "a/1", "a/2", "a/3"]);
  });

  test("clips keep their saved order", () => {
    expect(order(clipsOf(1, "a", 1, [10, 9, 2]))).toEqual(["a/2", "a/9", "a/10"]);
  });

  test("videos of the same age are always in the same order", () => {
    const items = [short(1, "a", 1), short(2, "b", 1), short(3, "c", 1)];
    expect(order(items)).toEqual(["a", "b", "c"]);
    expect(order(items.toReversed())).toEqual(["a", "b", "c"]);
  });

  test.each(SEEDS)("follows the rule at every step (random feed %i)", (seed) => {
    const items = randomFeed(seed);
    const shown = feedPage(items, null, items.length).items;
    expect(names(shown).toSorted()).toEqual(names(items).toSorted());

    shown.forEach((item, index) => {
      const [first, second] = index >= 2 ? shown.slice(index - 2, index) : [];
      const previous = shown[index - 1];
      const fromAnotherVideo = ({ videoId }: FeedItem) => videoId !== previous?.videoId;
      const isAllowed = (other: FeedItem) =>
        fromAnotherVideo(other) &&
        !(first?.creator.id === other.creator.id && second?.creator.id === other.creator.id);
      const left = shown.slice(index);
      const allowed = [left.filter(isAllowed), left.filter(fromAnotherVideo), left].find(
        (choices) => choices.length > 0,
      )!;
      expect(allowed).toContain(item);
      expect(item.publishedAt).toBe(Math.max(...allowed.map(({ publishedAt }) => publishedAt)));
    });
  });
});

describe("pages", () => {
  test("have 10 items, and the last one has no cursor", () => {
    const items = Array.from({ length: 20 }, (_, index) => short(index, `v${index}`, index));
    const first = feedPage(items, null);
    expect(names(first.items)).toEqual(names(items.slice(0, 10)));
    const second = nextPage(items, first);
    expect(names(second.items)).toEqual(names(items.slice(10)));
    expect(second.nextCursor).toBeNull();
  });

  test("a feed without items is one empty page", () => {
    expect(feedPage([], null)).toEqual({ items: [], nextCursor: null });
  });

  test("the rules hold from one page to the next", () => {
    const items = [
      ...["a1", "a2", "a3"].map((id, index) => short(1, id, index)),
      ...clipsOf(2, "b", 5, [1, 2]),
    ];
    const first = feedPage(items, null, 2);
    expect(names(first.items)).toEqual(["a1", "a2"]);
    const second = nextPage(items, first, 1);
    expect(names(second.items)).toEqual(["b/1"]);
    expect(names(nextPage(items, second).items)).toEqual(["a3", "b/2"]);
  });

  test.each(SEEDS)("join up to the whole feed, although watched items go (random feed %i)", (seed) => {
    const items = randomFeed(seed);
    const isWatched = randomNumbers(seed + 1000);
    let left = items;
    let page = feedPage(left, null, 4);
    const shown = [...page.items];
    while (page.nextCursor) {
      const watched = page.items.filter(() => isWatched() < 0.7);
      left = left.filter((item) => !watched.includes(item));
      page = nextPage(left, page, 4);
      shown.push(...page.items);
    }
    expect(names(shown)).toEqual(order(items));
  });

  test("a new video doesn't move or repeat anything", () => {
    const items = [short(1, "a1", 1), short(2, "b1", 2), short(1, "a2", 3), short(2, "b2", 4)];
    const first = feedPage(items, null, 2);
    const synced = [short(1, "new", 0), ...items];
    expect(names(nextPage(synced, first).items)).toEqual(["a2", "b2"]);
  });

  test("carry on after the creator of the last items was removed", () => {
    const items = [short(1, "a1", 1), short(1, "a2", 2), short(2, "b1", 3), short(1, "a3", 4)];
    const first = feedPage(items, null, 2);
    const left = items.filter(({ creator }) => creator.id !== 1);
    expect(names(nextPage(left, first).items)).toEqual(["b1"]);
  });

  test("the cursor stays short enough for a URL in a long feed by one busy creator", () => {
    const items = Array.from({ length: 1500 }, (_, index) =>
      index < 1000
        ? clipsOf(1, `busy${index}`, index, [index * 2, index * 2 + 1])
        : [short(2, `old${index}`, index)],
    ).flat();
    let page = feedPage(items, null, 500);
    while (page.nextCursor) {
      expect(encodeCursor(page.nextCursor).length).toBeLessThan(500);
      page = nextPage(items, page, 500);
    }
  });
});

describe("new items", () => {
  const keys = (items: FeedItem[]) => items.map(itemKey);

  test("none, if everything is loaded", () => {
    const items = [short(1, "a", 1), ...clipsOf(2, "b", 2, [1, 2])];
    expect(newItems(items, { known: keys(items), insertAt: 1, cursor: null })).toEqual([]);
    expect(newItems([], { known: [], insertAt: 0, cursor: null })).toEqual([]);
  });

  test("newer videos and later clips of older ones, newest first", () => {
    const loaded = [short(1, "a", 5), short(2, "b", 6)];
    const items = [...loaded, ...clipsOf(3, "old", 90, [1]), short(4, "new", 1)];
    const added = newItems(items, { known: keys(loaded), insertAt: 2, cursor: null });
    expect(names(added)).toEqual(["new", "old/1"]);
  });

  test("no third in a row by the creator of the two items before them", () => {
    const loaded = [short(1, "a", 5), short(1, "b", 6), short(2, "c", 7)];
    const items = [...loaded, short(1, "new", 1), short(3, "d", 9)];
    const after = (insertAt: number) =>
      names(newItems(items, { known: keys(loaded), insertAt, cursor: null }));
    expect(after(2)).toEqual(["d", "new"]);
    expect(after(3)).toEqual(["new", "d"]);
  });

  test.each(SEEDS)("with the pages still to come, each item is shown once (feed %i)", (seed) => {
    const all = randomFeed(seed);
    const random = randomNumbers(seed + 100);
    const first = feedPage(all.filter(() => random() < 0.7), null);
    const { nextCursor: cursor } = first;
    const added = newItems(all, { known: keys(first.items), insertAt: 1, cursor });
    const shown = [...first.items, ...added];
    for (let page = first; page.nextCursor; ) {
      page = nextPage(all, page);
      shown.push(...page.items);
    }
    expect(keys(shown).toSorted()).toEqual(keys(all).toSorted());
  });
});

describe("a cursor that isn't one of ours is null", () => {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const valid = { last: [[1, "a"]], reached: { 1: [NOW, "a", 0] }, passedOver: ["clip:2"] };

  test("a well-formed one is read", () => {
    expect(parseCursor(encode(valid))).toEqual(valid);
  });

  test.each([
    ["empty", ""],
    ["not JSON", "10"],
    ["null", encode(null)],
    ["a list", encode([])],
    ["without the last items", encode({ ...valid, last: undefined })],
    ["with a broken last item", encode({ ...valid, last: [[1]] })],
    ["with a null position", encode({ ...valid, reached: { 1: null } })],
    ["with a broken position", encode({ ...valid, reached: { 1: ["a", NOW, 0] } })],
    ["without positions",encode({ ...valid, reached: null })],
    ["with a broken key", encode({ ...valid, passedOver: [2] })],
  ])("%s", (_, text) => {
    expect(parseCursor(text)).toBeNull();
  });
});

test("a video and a clip never share a key", () => {
  const items = [short(1, "7", 1), ...clipsOf(1, "a", 1, [7, 8])];
  expect(items.map(itemKey)).toEqual(["video:7", "clip:7", "clip:8"]);
});

test.each([
  ["both", { short: true, clip: true, embed: true }],
  ["shorts", { short: true, clip: false, embed: true }],
  ["clips", { short: false, clip: true, embed: true }],
] as const)("the feed mix %j decides which kinds are in the feed", (mix, expected) => {
  const kinds = ["short", "clip", "embed"] as const;
  expect(Object.fromEntries(kinds.map((kind) => [kind, fitsFeedMix(kind, mix)]))).toEqual(expected);
});
