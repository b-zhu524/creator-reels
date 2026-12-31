import { fetchText, type TextAnswer } from "./fetch-text.ts";
import { isFixtureMode, oembedFixture } from "./fixtures.ts";

const TIKTOK_API = "https://www.tiktok.com/oembed";
const INSTAGRAM_API = "https://graph.facebook.com/instagram_oembed";
/** What Meta's API gives as `code` when it doesn't accept the access token. */
const BAD_TOKEN = 190;

// The user name can be missing: TikTok opens `/@/video/123` too.
const TIKTOK_PATH = /^\/(@[\w.-]*)\/video\/(\d+)\/?$/;
/** The path of a short link, such as `/ZMabc123/` on vm.tiktok.com or `/t/ZTabc123/` on tiktok.com. */
const SHORT_PATH = /^\/(t\/)?(\w+)\/?$/;
// Instagram's own links sometimes start with the user name.
const INSTAGRAM_PATH = /^\/(?:[\w.]+\/)?(p|tv|reels?)\/([\w-]+)\/?$/;

export type PostRef = {
  platform: "TikTok" | "Instagram";
  /** Starts with the platform, so that it can't be the same as a YouTube video's ID. */
  id: string;
  /** The post's own URL, without tracking parameters. */
  url: string;
};

export type Post = PostRef & {
  title: string;
  authorName: string | null;
  thumbnailUrl: string | null;
};

/** Reads the URL of a TikTok or Instagram video. Null if `input` is anything else. */
export function parsePostUrl(input: string): PostRef | null {
  const url = toUrl(input.trim());
  switch (url?.hostname.replace(/^(?:www|m)\./, "")) {
    case "tiktok.com": {
      const [, user, id] = TIKTOK_PATH.exec(url.pathname) ?? [];
      if (!id) return null;
      return { platform: "TikTok", id: `tiktok:${id}`, url: `https://www.tiktok.com/${user}/video/${id}` };
    }
    case "instagram.com": {
      const [, type, code] = INSTAGRAM_PATH.exec(url.pathname) ?? [];
      if (!code) return null;
      const folder = type === "reels" ? "reel" : type;
      return { platform: "Instagram", id: `instagram:${code}`, url: `https://www.instagram.com/${folder}/${code}/` };
    }
    default:
      return null;
  }
}

/** Looks up a TikTok or Instagram video by its URL. Its errors can be shown to the user. */
export async function readPost(input: string): Promise<Post> {
  const ref = parsePostUrl(input);
  if (ref) return toPost(ref, await request(ref));
  const shortLink = parseShortLink(input);
  if (shortLink) return readShortLink(shortLink);
  throw new Error("Enter the full URL of a TikTok or Instagram video, such as https://www.tiktok.com/@name/video/123");
}

/** Reads a link that TikTok's "Share" button copies. It doesn't say which video it leads to. */
function parseShortLink(input: string): string | null {
  const url = toUrl(input.trim());
  const [, folder = "", code] = SHORT_PATH.exec(url?.pathname ?? "") ?? [];
  if (!url || !code) return null;
  const host = url.hostname.replace(/^(?:www|m)\./, "");
  if (host === "tiktok.com" && folder) return `https://www.tiktok.com/t/${code}/`;
  if (/^v[mt]\.tiktok\.com$/.test(host) && !folder) return `https://${host}/${code}/`;
  return null;
}

/** TikTok's docs don't mention short links, so an answer only counts if it names a video. */
async function readShortLink(url: string): Promise<Post> {
  const { ok, text } = await fetchAnswer({ platform: "TikTok", url });
  const answer = ok ? parseObject(text) : null;
  const ref = answer && parsePostUrl(tiktokUrlIn(answer));
  if (!answer || ref?.platform !== "TikTok") {
    throw new Error("TikTok didn't say which video this short link leads to. Open it, then paste the video's full URL");
  }
  return toPost(ref, answer);
}

/** The URL of the post in TikTok's answer, without the user name if the answer has only the post's ID. */
function tiktokUrlIn(answer: Record<string, unknown>): string {
  const html = textIn(answer.html) ?? "";
  const [, cited] = /\scite="([^"]*)"/.exec(html) ?? [];
  if (cited !== undefined) return cited;
  const [, played = ""] = /\ssrc="https:\/\/www\.tiktok\.com\/player\/v1\/(\d+)[?"]/.exec(html) ?? [];
  return `https://www.tiktok.com/@/video/${textIn(answer.embed_product_id) ?? played}`;
}

function toPost(ref: PostRef, answer: Record<string, unknown>): Post {
  return {
    ...ref,
    title: textIn(answer.title) ?? `${ref.platform} video`,
    authorName: textIn(answer.author_name),
    thumbnailUrl: textIn(answer.thumbnail_url),
  };
}

async function request(ref: PostRef): Promise<Record<string, unknown>> {
  const { platform } = ref;
  const { ok, status, text } = await fetchAnswer(ref);
  const answer = parseObject(text);
  // The API's own message isn't shown, because it can repeat the token.
  if (!ok && parseErrorCode(answer) === BAD_TOKEN) {
    throw new Error(
      process.env.INSTAGRAM_ACCESS_TOKEN
        ? `${platform} didn't accept the INSTAGRAM_ACCESS_TOKEN. It may be wrong or expired`
        : `${platform} asked for an access token. Set INSTAGRAM_ACCESS_TOKEN`,
    );
  }
  if (!ok) {
    throw new Error(`${platform} gave no details (status ${status}). Check that the video exists and is public`);
  }
  // The embed code is the one thing that every answer about a post has.
  if (typeof answer?.html !== "string") throw new Error(`${platform} gave an unusable answer`);
  return answer;
}

async function fetchAnswer({ platform, url }: Pick<PostRef, "platform" | "url">): Promise<TextAnswer> {
  if (isFixtureMode()) return oembedFixture(platform, url);
  if (platform === "TikTok") return fetchText(withParams(TIKTOK_API, { url }), platform);
  // Instagram answers without a token too.
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  return fetchText(withParams(INSTAGRAM_API, token ? { url, access_token: token } : { url }), platform);
}

function withParams(api: string, params: Record<string, string>): string {
  return `${api}?${new URLSearchParams(params)}`;
}

function toUrl(text: string): URL | null {
  const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  return URL.canParse(url) ? new URL(url) : null;
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" ? (value as Record<string, unknown> | null) : null;
  } catch {
    return null;
  }
}

function parseErrorCode(answer: Record<string, unknown> | null): unknown {
  return (answer?.error as { code?: unknown } | null | undefined)?.code;
}

/** The text in an optional field, or null if there is none. */
function textIn(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}
