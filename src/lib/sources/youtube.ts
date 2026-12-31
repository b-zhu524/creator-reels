// Node runs this file without a build step in `pnpm sync`, so local imports need their full path.
import { parseChannelRef } from "./channel-ref.ts";
import { classifyVideo, parseIsoDuration } from "./duration.ts";
import { fetchText } from "./fetch-text.ts";
import { isFixtureMode, youtubeFixture } from "./fixtures.ts";

const API_URL = "https://www.googleapis.com/youtube/v3/";
/** The most that one request can list or look up. */
const MAX_RESULTS = 50;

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

// Only the parts of the API's answers that are used here. It leaves out `items` when there are none.
type ApiList<T> = { items?: T[] };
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

/** A channel's latest uploads, at most 50. Leaves out videos that are live or haven't started. */
export async function listVideos(channel: Channel): Promise<SourceVideo[]> {
  const uploads = await request<ApiPlaylistItem>("playlistItems", {
    part: "contentDetails",
    playlistId: channel.uploadsPlaylistId,
    maxResults: String(MAX_RESULTS),
  });
  const ids = (uploads.items ?? []).map((item) => item.contentDetails.videoId);
  if (ids.length === 0) return [];
  const videos = await request<ApiVideo>("videos", {
    part: "snippet,contentDetails",
    id: ids.join(","),
  });
  return (videos.items ?? []).flatMap(toSourceVideo);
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
