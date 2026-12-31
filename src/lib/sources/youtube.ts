// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import { parseChannelRef } from "./channel-ref.ts";
import { classifyVideo, parseIsoDuration } from "./duration.ts";
import { fetchText } from "./fetch-text.ts";
import { isFixtureMode, youtubeFixture } from "./fixtures.ts";

const API_URL = "https://www.googleapis.com/youtube/v3/";
/** The most that one request can list or look up. */
const MAX_RESULTS = 50;
/** Listing a channel's uploads stops once it has this many long videos. */
const LONG_VIDEOS_WANTED = 50;
/** Or after this many pages of 50 uploads. Each page costs 2 units of the API's daily quota. */
const MAX_PAGES = 20;

export type Channel = {
  id: string;
  name: string;
  avatarUrl: string | null;
  uploadsPlaylistId: string;
};

export type SourceVideo = {
  id: string;
  title: string;
  description: string;
  /** Null when unknown, as in limited mode. */
  durationSec: number | null;
  kind: "short" | "long";
  /** Unix time in milliseconds. */
  publishedAt: number;
};

export type VideoList = {
  videos: SourceVideo[];
  /** The list covers the uploads published from this time on. 0 if it has all of them. */
  since: number;
};

// Only the parts of the API's answers that are used here. It leaves out `items` when there are none.
type ApiList<T> = { items?: T[]; nextPageToken?: string };
type ApiChannel = {
  id: string;
  snippet: { title: string; thumbnails?: Record<string, { url: string } | undefined> };
  contentDetails: { relatedPlaylists: { uploads: string } };
};
type ApiPlaylistItem = { contentDetails: { videoId: string } };
type ApiVideo = {
  id: string;
  snippet: { title: string; description: string; publishedAt: string };
  contentDetails: { duration?: string };
};

/** Finds the channel behind a handle, channel URL or channel ID. Its errors can be shown to the user. */
export async function resolveChannel(source: string): Promise<Channel> {
  const ref = parseChannelRef(source);
  if (!ref) throw new Error("Enter a YouTube handle such as @name, a channel URL or a channel ID");
  const { items = [] } = await request<ApiChannel>("channels", {
    part: "snippet,contentDetails",
    ...("id" in ref ? { id: ref.id } : { forHandle: ref.handle }),
  });
  const channel = items[0];
  if (!channel) throw new Error(`YouTube has no channel ${"id" in ref ? ref.id : ref.handle}`);
  const { medium, default: small } = channel.snippet.thumbnails ?? {};
  return {
    id: channel.id,
    name: channel.snippet.title,
    avatarUrl: (medium ?? small)?.url ?? null,
    uploadsPlaylistId: channel.contentDetails.relatedPlaylists.uploads,
  };
}

/**
 * A channel's latest uploads, going back until 50 of them are long. Shorts don't count, because a
 * channel can have hundreds in a row. Leaves out videos that are live or haven't started.
 */
export async function listVideos(channel: Channel): Promise<VideoList> {
  const videos: SourceVideo[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const uploads = await request<ApiPlaylistItem>("playlistItems", {
      part: "contentDetails",
      playlistId: channel.uploadsPlaylistId,
      maxResults: String(MAX_RESULTS),
      ...(pageToken && { pageToken }),
    });
    const ids = (uploads.items ?? []).map((item) => item.contentDetails.videoId);
    videos.push(...(await lookUp(ids)).flatMap(toSourceVideo));
    pageToken = uploads.nextPageToken;
    if (!pageToken) return { videos, since: 0 };
    if (videos.filter(({ kind }) => kind === "long").length >= LONG_VIDEOS_WANTED) break;
  }
  return { videos, since: Math.min(...videos.map(({ publishedAt }) => publishedAt)) };
}

/** Which of these videos YouTube no longer has, or no longer shows to others. */
export async function findGone(ids: string[]): Promise<string[]> {
  const found = new Set<string>();
  for (let start = 0; start < ids.length; start += MAX_RESULTS) {
    for (const { id } of await lookUp(ids.slice(start, start + MAX_RESULTS))) found.add(id);
  }
  return ids.filter((id) => !found.has(id));
}

/** The details of at most 50 videos. Leaves out those that are gone. */
async function lookUp(ids: string[]): Promise<ApiVideo[]> {
  if (ids.length === 0) return [];
  const { items = [] } = await request<ApiVideo>("videos", {
    part: "snippet,contentDetails",
    id: ids.join(","),
  });
  return items;
}

function toSourceVideo({ id, snippet, contentDetails }: ApiVideo): SourceVideo[] {
  const durationSec = parseIsoDuration(contentDetails.duration ?? "");
  // A live or upcoming video has no length yet. A later sync picks it up once it has one.
  if (!durationSec) return [];
  const { title, description, publishedAt } = snippet;
  const kind = classifyVideo(durationSec);
  return [{ id, title, description, durationSec, kind, publishedAt: Date.parse(publishedAt) }];
}

async function request<T>(resource: string, params: Record<string, string>): Promise<ApiList<T>> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY isn't set");
  if (isFixtureMode()) return checkAnswer(youtubeFixture(resource, params), "from a fixture");

  // The URL holds the API key, so it must never end up in an error message.
  const url = new URL(resource, API_URL);
  url.search = new URLSearchParams({ ...params, key }).toString();
  const { ok, status, text } = await fetchText(url);
  const answer = parseJson(text);
  return checkAnswer(ok || hasError(answer) ? answer : null, `with status ${status}`);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function checkAnswer<T>(answer: unknown, origin: string): ApiList<T> {
  // The API's messages contain HTML tags.
  if (hasError(answer)) throw new Error(`YouTube: ${answer.error.message.replace(/<[^>]*>/g, "")}`);
  if (typeof answer !== "object" || answer === null) {
    throw new Error(`YouTube gave an unusable answer ${origin}`);
  }
  return answer as ApiList<T>;
}

function hasError(answer: unknown): answer is { error: { message: string } } {
  return typeof answer === "object" && answer !== null && "error" in answer;
}
