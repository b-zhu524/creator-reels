import { fetchText, type TextAnswer } from "./fetch-text.ts";
import { isFixtureMode, oembedFixture } from "./fixtures.ts";

const TIKTOK_API = "https://www.tiktok.com/oembed";
const INSTAGRAM_API = "https://graph.facebook.com/instagram_oembed";
/** What Meta's API gives as `code` when it doesn't accept the access token. */
const BAD_TOKEN = 190;

const TIKTOK_PATH = /^\/(@[\w.-]+)\/video\/(\d+)\/?$/;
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
  if (!ref) {
    throw new Error("Enter the full URL of a TikTok or Instagram video, such as https://www.tiktok.com/@name/video/123");
  }
  const answer = await request(ref);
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

async function fetchAnswer({ platform, url }: PostRef): Promise<TextAnswer> {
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
