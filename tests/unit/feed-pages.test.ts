import { afterEach, describe, expect, test, vi } from "vitest";
import { fetchPage, isPageDue } from "@/lib/feed-pages";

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
  test("asks for the page after the cursor", async () => {
    const page = { items: [], nextCursor: null };
    const requested: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      requested.push(url);
      return Response.json(page);
    });
    expect(await fetchPage("a+b&c")).toEqual(page);
    expect(requested).toEqual(["/api/feed?cursor=a%2Bb%26c"]);
  });

  test("an error status is an error, not a page", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: "no" }, { status: 500 }));
    await expect(fetchPage("abc")).rejects.toThrow("500");
  });
});
