import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { type Channel, findGone, listVideos,resolveChannel } from "@/lib/sources/youtube";

const KEY = "secret-test-key";

beforeEach(() => {
  vi.stubEnv("YOUTUBE_API_KEY", KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("with fixtures", () => {
  const smallChannel: Channel = {
    id: "UCdddddddddddddddddddd04",
    name: "Fixture Small Channel",
    avatarUrl: "https://fixture.invalid/avatars/smallchannel-240.jpg",
    uploadsPlaylistId: "UUdddddddddddddddddddd04",
  };

  test.each(["@smallchannel", "@SmallChannel", "https://www.youtube.com/@smallchannel", smallChannel.id])(
    "%s resolves to its channel",
    async (source) => {
      expect(await resolveChannel(source)).toEqual(smallChannel);
    },
  );

  test("lists videos with their length, kind and full description", async () => {
    const { videos } = await listVideos(await resolveChannel("@veritasium"));
    expect(videos).toEqual([
      {
        id: "vid00000004",
        title: "The Science of Thinking",
        description: expect.stringMatching(/^0:00 Intro\n[^]*17:50 Sponsor: Brilliant$/),
        durationSec: 1122,
        kind: "long",
        publishedAt: Date.UTC(2026, 10, 20, 15),
      },
      expect.objectContaining({ id: "vid00000001", durationSec: 98, kind: "short" }),
    ]);
  });

  test("a channel without uploads has no videos", async () => {
    expect(await listVideos(smallChannel)).toEqual({ videos: [], since: 0 });
  });

  test("an unknown channel is an error that names it", async () => {
    const handle = "@this-channel-does-not-exist-404";
    await expect(resolveChannel(handle)).rejects.toThrow(handle);
    await expect(resolveChannel("UCzzzzzzzzzzzzzzzzzzzz99")).rejects.toThrow("UCzzzzzzzzzzzzzzzzzzzz99");
  });

  test("input that can't be a channel is an error", async () => {
    await expect(resolveChannel("https://vimeo.com/76979871")).rejects.toThrow(/handle/);
  });

  test("a channel can resolve even though listing its videos fails", async () => {
    const channel = await resolveChannel("@failingchannel");
    expect(channel.name).toBe("Fixture Failing Channel");
    await expect(listVideos(channel)).rejects.toThrow(/request's playlistId parameter cannot be found/);
  });

  test("a missing API key is an error", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
    await expect(resolveChannel("@veritasium")).rejects.toThrow("YOUTUBE_API_KEY");
  });
});

describe("with the real API", () => {
  const channel: Channel = { id: "UC1", name: "One", avatarUrl: null, uploadsPlaylistId: "UU1" };

  /** Answers each request with the next response, and returns the URLs that were requested. */
  function stubApi(...responses: Response[]): URL[] {
    const requested: URL[] = [];
    vi.stubEnv("SOURCES_MODE", "");
    vi.stubGlobal("fetch", async (url: URL) => {
      requested.push(url);
      return responses.shift() ?? Response.error();
    });
    return requested;
  }

  const uploads = (...ids: string[]) =>
    Response.json({ items: ids.map((videoId) => ({ contentDetails: { videoId } })) });
  const page = (nextPageToken: string, videoId: string) =>
    Response.json({ nextPageToken, items: [{ contentDetails: { videoId } }] });
  /** Answers as a channel that always has another page, with one video of this length on each. */
  function stubEndlessApi(duration: string): URL[] {
    return stubApi(
      ...Array.from({ length: 25 }, (_, i) => [
        page(`p${i}`, `v${i}`),
        Response.json({ items: [video(`v${i}`, duration)] }),
      ]).flat(),
    );
  }
  const video = (id: string, duration?: string) => ({
    id,
    snippet: { title: id, description: "", publishedAt: "2026-11-20T15:00:00Z" },
    contentDetails: { duration },
  });

  test("asks for a channel by handle, and accepts an answer without items", async () => {
    const requested = stubApi(Response.json({ pageInfo: { totalResults: 0 } }));
    await expect(resolveChannel("@nobody")).rejects.toThrow("@nobody");
    expect(requested.map(({ origin, pathname }) => origin + pathname)).toEqual([
      "https://www.googleapis.com/youtube/v3/channels",
    ]);
    expect(Object.fromEntries(requested[0]?.searchParams ?? [])).toEqual({
      part: "snippet,contentDetails",
      forHandle: "@nobody",
      key: KEY,
    });
  });

  test("lists the latest uploads, then looks them all up in one request", async () => {
    const requested = stubApi(
      uploads("a", "b"),
      Response.json({ items: [video("a", "PT3M"), video("b", "PT3M1S")] }),
    );
    const { videos } = await listVideos(channel);
    expect(videos.map(({ id, kind }) => [id, kind])).toEqual([["a", "short"], ["b", "long"]]);
    expect(requested.map((url) => url.pathname.split("/").at(-1))).toEqual(["playlistItems", "videos"]);
    expect(requested[0]?.searchParams.get("playlistId")).toBe("UU1");
    expect(requested[0]?.searchParams.get("maxResults")).toBe("50");
    expect(requested[1]?.searchParams.get("id")).toBe("a,b");
  });

  test("leaves out live and upcoming videos, which have no length yet", async () => {
    stubApi(
      uploads("live", "upcoming", "done"),
      Response.json({ items: [video("live", "P0D"), video("upcoming"), video("done", "PT1M")] }),
    );
    expect((await listVideos(channel)).videos.map(({ id }) => id)).toEqual(["done"]);
  });

  describe("the time span that a list covers", () => {
    const published = (id: string, publishedAt: string) => ({
      ...video(id, "PT1M"),
      snippet: { title: id, description: "", publishedAt },
    });
    const found = () =>
      Response.json({
        items: [published("a", "2026-11-20T00:00:00Z"), published("b", "2026-11-10T00:00:00Z")],
      });

    test("starts at its oldest video if it stops before the last page", async () => {
      const longOnes = Array.from({ length: 49 }, (_, index) => video(`v${index}`, "PT10M"));
      const oldest = { ...published("old", "2026-11-10T00:00:00Z"), contentDetails: { duration: "PT10M" } };
      stubApi(page("more", "a"), Response.json({ items: [...longOnes, oldest] }));
      expect((await listVideos(channel)).since).toBe(Date.UTC(2026, 10, 10));
    });

    test("is all time if there are no more pages", async () => {
      stubApi(uploads("a", "b"), found());
      expect((await listVideos(channel)).since).toBe(0);
    });

    test("is empty if there are more pages but none so far has a usable video", async () => {
      stubEndlessApi("P0D");
      expect((await listVideos(channel)).since).toBe(Infinity);
    });
  });

  describe("going back to older uploads", () => {
    test("goes on until 50 videos are long, not counting Shorts", async () => {
      const lengths = (prefix: string, long: number) =>
        Response.json({
          items: Array.from({ length: 50 }, (_, i) => video(`${prefix}${i}`, i < long ? "PT10M" : "PT1M")),
        });
      const requested = stubApi(
        page("p2", "a"), lengths("a", 0),
        page("p3", "b"), lengths("b", 49),
        page("p4", "c"), lengths("c", 1),
      );
      expect((await listVideos(channel)).videos).toHaveLength(150);
      const lists = requested.filter((url) => url.pathname.endsWith("playlistItems"));
      expect(lists.map((url) => url.searchParams.get("pageToken"))).toEqual([null, "p2", "p3"]);
    });

    test("stops at the last page", async () => {
      const requested = stubApi(
        page("p2", "a"), Response.json({ items: [video("a", "PT10M")] }),
        uploads("b"), Response.json({ items: [video("b", "PT10M")] }),
      );
      const { videos, since } = await listVideos(channel);
      expect(videos.map(({ id }) => id)).toEqual(["a", "b"]);
      expect(since).toBe(0);
      expect(requested).toHaveLength(4);
    });

    test("gives up after 20 pages", async () => {
      const requested = stubEndlessApi("PT1M");
      expect((await listVideos(channel)).videos).toHaveLength(20);
      expect(requested).toHaveLength(40);
    });
  });

  test("finds the videos that are gone, looking up 50 per request", async () => {
    const ids = Array.from({ length: 51 }, (_, index) => `v${index}`);
    const requested = stubApi(
      // Videos without a length, as when live, aren't gone.
      Response.json({ items: ids.slice(2, 50).map((id) => video(id, "P0D")) }),
      Response.json({}),
    );
    expect(await findGone(ids)).toEqual(["v0", "v1", "v50"]);
    expect(requested.map((url) => url.searchParams.get("id")?.split(",").length)).toEqual([50, 1]);
  });

  test("looks up nothing if there is nothing to look up", async () => {
    const requested = stubApi();
    expect(await findGone([])).toEqual([]);
    expect(requested).toEqual([]);
  });

  test.each([
    ["an API error", Response.json({ error: { message: "Quota <b>exceeded</b>." } }, { status: 403 }), "Quota exceeded."],
    ["an error page", new Response("<html>Bad gateway</html>", { status: 502 }), "502"],
    ["a page that isn't JSON", new Response("<html>Hello</html>"), "200"],
  ])("%s is reported without the API key", async (_, response, reason) => {
    stubApi(response);
    const error: unknown = await resolveChannel("@veritasium").catch((thrown: unknown) => thrown);
    expect(String(error)).toContain(reason);
    expect(String(error)).not.toContain(KEY);
  });
});
