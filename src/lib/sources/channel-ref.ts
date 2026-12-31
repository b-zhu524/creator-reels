export type ChannelRef = { handle: string } | { id: string };

const CHANNEL_ID = /^UC[\w-]{22}$/;
const HANDLE = /^@[^\s/?#@]+$/;
const YOUTUBE_URL = /^(?:https?:\/\/)?(?:(?:www|m)\.)?youtube\.com\/([^?#]+)/i;

/** Reads a handle, channel ID, or the URL of either. Null if `input` is none of these. */
export function parseChannelRef(input: string): ChannelRef | null {
  const text = input.trim();
  const path = YOUTUBE_URL.exec(text)?.[1];
  if (path === undefined) return parseName(text);
  const [first = "", second = ""] = path.split("/");
  if (first === "channel") return CHANNEL_ID.test(second) ? { id: second } : null;
  return first.startsWith("@") || first.startsWith("%40") ? parseName(decode(first)) : null;
}

function parseName(text: string): ChannelRef | null {
  if (CHANNEL_ID.test(text)) return { id: text };
  return HANDLE.test(text) ? { handle: text } : null;
}

/** Handles can hold any script, which browsers percent-encode when a URL is copied. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return "";
  }
}
