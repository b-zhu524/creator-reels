import { afterEach, describe, expect, test, vi } from "vitest";
import { fetchNewItems, fetchPage, isPageDue } from "@/lib/feed-pages";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isPageDue", () => {
  test("not while the first of 10 items is on screen", () => {
    expect(isPageDue(0, 10)).toBe(false);
  });

  test("once 5 items or fewer are left", () => {
    expect(isPageDue(3, 10)).toBe(false);
    expect(isPageDue(4, 10)).toBe(true);
    expect(isPageDue(13, 20)).toBe(false);
    expect(isPageDue(14, 20)).toBe(true);
  });

  test("still on the screen after the last item", () => {
    expect(isPageDue(10, 10)).toBe(true);
  });
});

describe("fetchPage", () => {
  const everything = { creatorId: null, hideWatched: false };

  test.each([
    { name: "the first page", cursor: null, filter: {}, query: "" },
    { name: "the page after a cursor", cursor: "a+b&c", filter: {}, query: "cursor=a%2Bb%26c" },
    { name: "one creator", cursor: null, filter: { creatorId: 3 }, query: "creator=3" },
    { name: "unwatched items", cursor: null, filter: { hideWatched: true }, query: "hideWatched=1" },
    {
      name: "a later page of one creator's unwatched items",
      cursor: "abc",
      filter: { creatorId: 3, hideWatched: true },
      query: "cursor=abc&creator=3&hideWatched=1",
    },
  ])("asks for $name", async ({ cursor, filter, query }) => {
    const page = { items: [], nextCursor: null };
    const requested: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      requested.push(url);
      return Response.json(page);
    });
    expect(await fetchPage(cursor, { ...everything, ...filter })).toEqual(page);
    expect(requested).toEqual([`/api/feed?${query}`]);
  });

  test("an error status is an error, not a page", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: "no" }, { status: 500 }));
    await expect(fetchPage("abc", everything)).rejects.toThrow("500");
  });
});

describe("fetchNewItems", () => {
  const query = { creatorId: 3, hideWatched: true, cursor: "abc", known: ["video:a"], insertAt: 1 };

  test("sends what is loaded in the body", async () => {
    const answer = { items: [], nextCursor: null };
    const fetchMock = vi.fn(async () => Response.json(answer));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchNewItems(query)).toEqual(answer);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "/api/feed",
      expect.objectContaining({ method: "POST", body: JSON.stringify(query) }),
    );
  });

  test("an error status is an error", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: "no" }, { status: 500 }));
    await expect(fetchNewItems(query)).rejects.toThrow("500");
  });
});
