import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { parsePostUrl, readPost } from "@/lib/sources/oembed";

const TOKEN = "123|secret-token";
const TIKTOK_URL = "https://www.tiktok.com/@some.one/video/7000000000000000001";
const NAMELESS_URL = "https://www.tiktok.com/@/video/7000000000000000001";
const INSTAGRAM_URL ="https://www.instagram.com/reel/Abc_-1/";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("parsePostUrl", () => {
  const tiktok = { platform: "TikTok", id: "tiktok:7000000000000000001", url: TIKTOK_URL };
  const instagram = { platform: "Instagram", id: "instagram:Abc_-1", url: INSTAGRAM_URL };

  test.each([
    [TIKTOK_URL, tiktok],
    [`  ${TIKTOK_URL}/?is_from_webapp=1&lang=en#top `, tiktok],
    ["m.tiktok.com/@some.one/video/7000000000000000001", tiktok],
    ["http://TikTok.com/@some.one/video/7000000000000000001", tiktok],
    [NAMELESS_URL, { ...tiktok, url: NAMELESS_URL }],
    [INSTAGRAM_URL, instagram],
    ["instagram.com/reel/Abc_-1?igsh=abc", instagram],
    ["https://www.instagram.com/reels/Abc_-1/", instagram],
    ["https://www.instagram.com/some.one/reel/Abc_-1/", instagram],
    ["https://www.instagram.com/p/Abc_-1/", { ...instagram, url: "https://www.instagram.com/p/Abc_-1/" }],
    ["https://www.instagram.com/tv/Abc_-1/", { ...instagram, url: "https://www.instagram.com/tv/Abc_-1/" }],
  ])("reads %j", (input, expected) => {
    expect(parsePostUrl(input)).toEqual(expected);
  });

  test.each([
    "",
    "some words",
    "https://",
    "https://www.youtube.com/shorts/vid00000001",
    "https://www.tiktok.com/@some.one",
    "https://www.tiktok.com/@some.one/photo/7000000000000000001",
    "https://vm.tiktok.com/ZMabc123/",
    "https://www.instagram.com/some.one/",
    "https://www.instagram.com/stories/some.one/123/",
    "https://www.instagram.com/reels/audio/123/",
    "https://www.tiktok.com.example.org/@some.one/video/7000000000000000001",
    "https://example.org/https://www.instagram.com/reel/Abc_-1/",
    "javascript://www.instagram.com/reel/Abc_-1/",
  ])("refuses %j", (input) => {
    expect(parsePostUrl(input)).toBeNull();
  });
});

describe("with fixtures", () => {
  test("reads a TikTok video", async () => {
    const url = "https://www.tiktok.com/@fixture.creator/video/7123456789012345678";
    expect(await readPost(`${url}?lang=en`)).toEqual({
      platform: "TikTok",
      id: "tiktok:7123456789012345678",
      url,
      title: "A short clip from a fixture TikTok creator",
      authorName: "fixture.creator",
      thumbnailUrl: "https://fixture.invalid/tiktok/7123456789012345678-thumb.jpg",
    });
  });

  test("reads an Instagram video, without a token", async () => {
    vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", undefined);
    const url = "https://www.instagram.com/reel/CFixtureReel01/";
    expect(await readPost(url)).toEqual({
      platform: "Instagram",
      id: "instagram:CFixtureReel01",
      url,
      title: "A short clip from a fixture Instagram creator",
      authorName: "fixture.creator",
      thumbnailUrl: "https://fixture.invalid/instagram/CFixtureReel01-thumb.jpg",
    });
  });

  test("a post that doesn't exist is an error", async () => {
    await expect(readPost(TIKTOK_URL)).rejects.toThrow(/TikTok.*public/);
  });

  test("other input is an error that says what to enter", async () => {
    await expect(readPost("https://vm.tiktok.com/ZMabc123/")).rejects.toThrow(/full URL/);
  });
});

describe("with the real APIs", () => {
  beforeEach(() => {
    vi.stubEnv("SOURCES_MODE", "");
    vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", TOKEN);
  });

  /** Answers every request with `body`, and returns the URLs that were requested. */
  function stubAnswer(body: unknown, status = 200): URL[] {
    const requested: URL[] = [];
    vi.stubGlobal("fetch", async (url: URL | string) => {
      requested.push(new URL(url));
      return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
    });
    return requested;
  }

  test("asks TikTok for the clean URL, without a token", async () => {
    const requested = stubAnswer({ html: "<blockquote>", title: "A title" });
    expect((await readPost(`${TIKTOK_URL}?lang=en`)).title).toBe("A title");
    expect(requested.map(({ origin, pathname }) => origin + pathname)).toEqual(["https://www.tiktok.com/oembed"]);
    expect(Object.fromEntries(requested[0]!.searchParams)).toEqual({ url: TIKTOK_URL });
  });

  describe("a TikTok short link", () => {
    const SHORT_URL = "https://vm.tiktok.com/ZMabc123/";
    const html = `<blockquote class="tiktok-embed" cite="${TIKTOK_URL}" data-video-id="7000000000000000001">`;

    test.each([
      [SHORT_URL, SHORT_URL],
      [" vm.tiktok.com/ZMabc123?k=1 ", SHORT_URL],
      ["https://vt.tiktok.com/ZSabc123/", "https://vt.tiktok.com/ZSabc123/"],
      ["https://www.tiktok.com/t/ZTabc123/", "https://www.tiktok.com/t/ZTabc123/"],
      ["tiktok.com/t/ZTabc123", "https://www.tiktok.com/t/ZTabc123/"],
    ])("%j is looked up, and becomes the video it leads to", async (input, asked) => {
      const requested = stubAnswer({ html, title: "A title" });
      expect(await readPost(input)).toEqual({
        platform: "TikTok",
        id: "tiktok:7000000000000000001",
        url: TIKTOK_URL,
        title: "A title",
        authorName: null,
        thumbnailUrl: null,
      });
      expect(requested.map((url) => Object.fromEntries(url.searchParams))).toEqual([{ url: asked }]);
    });

    const embed_product_id = "7000000000000000001";
    const player = `<iframe src="https://www.tiktok.com/player/v1/${embed_product_id}?rel=0" width="340"></iframe>`;

    test.each([
      ["the post's ID and a player", { embed_product_id, html: player }],
      ["only the post's ID", { embed_product_id }],
      ["only a player", { html: player }],
      ["a player without parameters", { html: player.replace("?rel=0", "") }],
    ])("gets a URL without the user name if the answer has %s", async (_, body) => {
      stubAnswer(body);
      expect(await readPost(SHORT_URL)).toMatchObject({
        id: "tiktok:7000000000000000001",
        url: NAMELESS_URL,
        title: "TikTok video",
      });
    });

    test("keeps the user name if the answer has it", async () => {
      stubAnswer({ html, embed_product_id });
      expect((await readPost(SHORT_URL)).url).toBe(TIKTOK_URL);
    });

    test.each([
      ["an error", { message: "Something went wrong" }, 400],
      ["an error with an ID", { embed_product_id }, 400],
      ["an ID that isn't a number", { embed_product_id: `../${embed_product_id}` }, 200],
      ["another site's player", { html: player.replace("www.tiktok.com", "example.org") }, 200],
      ["a photo post with its ID", { html: html.replace("/video/", "/photo/"), embed_product_id }, 200],
      ["a page that isn't JSON", "<html></html>", 200],
      ["without an embed", {}, 200],
      ["an embed that names no post", { html: "<blockquote>" }, 200],
      ["a photo post", { html: html.replace("/video/", "/photo/") }, 200],
      ["another site's URL", { html: html.replace("www.tiktok.com", "example.org") }, 200],
      ["an Instagram post", { html: `<blockquote cite="${INSTAGRAM_URL}">` }, 200],
    ])("asks for the full URL if the answer is %s", async (_, body, status) => {
      stubAnswer(body, status);
      await expect(readPost(SHORT_URL)).rejects.toThrow(/short link.*full URL/);
    });

    test.each([
      "https://vm.tiktok.com/",
      "https://vm.tiktok.com/some/page",
      "https://www.tiktok.com/t/",
      "https://vm.tiktok.com.example.org/ZMabc123/",
    ])("%j isn't one, so nothing is requested", async (input) => {
      const requested = stubAnswer({ html });
      await expect(readPost(input)).rejects.toThrow(/Enter the full URL/);
      expect(requested).toEqual([]);
    });
  });

  test("asks Instagram with the token", async () => {
    const requested = stubAnswer({ html: "<blockquote>" });
    await readPost(INSTAGRAM_URL);
    expect(requested.map(({ origin, pathname }) => origin + pathname)).toEqual([
      "https://graph.facebook.com/instagram_oembed",
    ]);
    expect(Object.fromEntries(requested[0]!.searchParams)).toEqual({ url: INSTAGRAM_URL, access_token: TOKEN });
  });

  test.each([undefined, ""])("asks Instagram without a token if it is set to %j", async (token) => {
    vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", token);
    const requested = stubAnswer({ html: "<blockquote>" });
    expect((await readPost(INSTAGRAM_URL)).id).toBe("instagram:Abc_-1");
    expect(requested.map((url) => Object.fromEntries(url.searchParams))).toEqual([{ url: INSTAGRAM_URL }]);
  });

  test("if Instagram wants a token and none is set, the error says to set it", async () => {
    vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", "");
    stubAnswer({ error: { message: "Invalid OAuth access token", code: 190 } }, 400);
    await expect(readPost(INSTAGRAM_URL)).rejects.toThrow("Instagram asked for an access token");
  });

  test.each([
    ["missing", {}],
    ["empty", { title: " ", author_name: "", thumbnail_url: "" }],
    ["of the wrong type", { title: null, author_name: 1, thumbnail_url: {} }],
  ])("details that are %s get a default", async (_, details) => {
    stubAnswer({ html: "<blockquote>", ...details });
    expect(await readPost(INSTAGRAM_URL)).toMatchObject({
      title: "Instagram video",
      authorName: null,
      thumbnailUrl: null,
    });
  });

  const rejectedToken = { error: { message: `Malformed access token ${TOKEN}`, code: 190 } };
  test.each([
    ["a rejected token", rejectedToken, 400, /INSTAGRAM_ACCESS_TOKEN/],
    ["another API error", { error: { message: `No ${TOKEN}`, code: 100 } }, 400, /status 400.*public/],
    ["a server error", "Oops", 500, /status 500/],
    ["a page that isn't JSON", "<html></html>", 200, /unusable/],
    ["JSON that isn't an object", "null", 200, /unusable/],
    ["an answer without an embed", { message: "Something went wrong" }, 200, /unusable/],
  ])("%s is an error that doesn't contain the token", async (_, body, status, message) => {
    stubAnswer(body, status);
    const error = await readPost(INSTAGRAM_URL).catch((reason: Error) => reason);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toMatch(message);
    expect(String(error)).not.toContain(TOKEN);
  });
});
