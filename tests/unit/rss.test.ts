import { afterEach, describe, expect, test, vi } from "vitest";
import { isLimitedMode, readFeed } from "@/lib/sources/rss";

const CHANNEL_ID = "UCdddddddddddddddddddd04";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test.each([
  [undefined, true],
  ["", true],
  ["some-key", false],
])("with the API key %j, limited mode is %j", (key, expected) => {
  vi.stubEnv("YOUTUBE_API_KEY", key);
  expect(isLimitedMode()).toBe(expected);
});

describe("with fixtures", () => {
  test("reads the channel and its videos, whose length is unknown", async () => {
    const { channel, videos } = await readFeed(CHANNEL_ID);
    expect(channel).toEqual({ id: CHANNEL_ID, name: "Fixture Small Channel", avatarUrl: null });
    expect(videos.map(({ id }) => id)).toEqual(["vid00000040", "vid00000041", "vid00000042"]);
    expect(videos[0]).toEqual({
      id: "vid00000040",
      title: "Fixture small-channel video 1",
      description: "A video from a small fixture channel with fewer than 15 uploads.",
      durationSec: null,
      kind: "short",
      publishedAt: Date.UTC(2026, 10, 15, 10),
    });
  });

  test("accepts a channel URL, and reads all 15 videos of a full feed", async () => {
    const { channel, videos } = await readFeed("https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaa01");
    expect(channel.name).toBe("Veritasium");
    expect(new Set(videos.map(({ id }) => id)).size).toBe(15);
  });

  test("a handle is an error that says what to do", async () => {
    await expect(readFeed("@veritasium")).rejects.toThrow(/@veritasium.*channel ID.*YOUTUBE_API_KEY/);
  });

  test("input that can't be a channel is an error", async () => {
    await expect(readFeed("https://vimeo.com/76979871")).rejects.toThrow(/channel ID/);
  });

  test("a channel without a feed is an error that names it", async () => {
    await expect(readFeed("UCzzzzzzzzzzzzzzzzzzzz99")).rejects.toThrow("UCzzzzzzzzzzzzzzzzzzzz99");
  });
});

describe("with the real feed", () => {
  /** Answers every request with `response`, and returns the URLs that were requested. */
  function stubFeed(response: Response): string[] {
    const requested: string[] = [];
    vi.stubEnv("SOURCES_MODE", "");
    vi.stubGlobal("fetch", async (url: URL | string) => {
      requested.push(String(url));
      return response;
    });
    return requested;
  }

  const feed = (entries = "") => new Response(`<?xml version="1.0"?><feed><title>One</title>${entries}</feed>`);
  const entry = (title: string, description: string, published = "2026-11-20T15:00:00+00:00") =>
    `<entry><yt:videoId>a</yt:videoId><title>${title}</title><published>${published}</published>
    <media:group><media:title>other</media:title>${description}</media:group></entry>`;

  test("asks for the channel's feed, and accepts one without videos", async () => {
    const requested = stubFeed(feed());
    expect(await readFeed(CHANNEL_ID)).toEqual({
      channel: { id: CHANNEL_ID, name: "One", avatarUrl: null },
      videos: [],
    });
    expect(requested).toEqual([`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`]);
  });

  test("decodes escaped characters once, and keeps line breaks", async () => {
    const description = "<media:description>0:00 A &lt;b&gt;\n1:00 &quot;C&quot;</media:description>";
    stubFeed(feed(entry("Q&amp;A: it&#39;s &#x1F600; &amp;lt;", description)));
    const { videos } = await readFeed(CHANNEL_ID);
    expect(videos[0]).toMatchObject({ title: "Q&A: it's 😀 &lt;", description: '0:00 A <b>\n1:00 "C"' });
  });

  test("an empty description is fine", async () => {
    stubFeed(feed(entry("A", "<media:description/>")));
    expect((await readFeed(CHANNEL_ID)).videos[0]?.description).toBe("");
  });

  test.each([
    ["an unknown channel", new Response("Not found", { status: 404 }), CHANNEL_ID],
    ["a server error", new Response("Oops", { status: 500 }), "500"],
    ["a page that isn't a feed", new Response("<html><title>Consent</title></html>"), "unusable"],
    ["a video without a usable date", feed(entry("A", "", "soon")), "unusable"],
  ])("%s is an error", async (_, response, reason) => {
    stubFeed(response);
    await expect(readFeed(CHANNEL_ID)).rejects.toThrow(reason);
  });
});
