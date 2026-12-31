import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { type Channel, listVideos, resolveChannel } from "@/lib/sources/youtube";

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
    const videos = await listVideos(await resolveChannel("@veritasium"));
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
    expect(await listVideos(smallChannel)).toEqual([]);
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
    const videos = await listVideos(channel);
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
    expect((await listVideos(channel)).map(({ id }) => id)).toEqual(["done"]);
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
