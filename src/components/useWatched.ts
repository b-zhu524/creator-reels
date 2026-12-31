"use client";

import { useEffect } from "react";
import type { FeedItem } from "@/lib/feed-item";
import type { WatchedRef } from "@/lib/watched";

/** An item counts as watched after this long on screen without a break. */
const WATCHED_AFTER_MS = 2000;

/** Saves the item on screen as watched once it has been there long enough. */
export function useWatched(item: FeedItem | undefined) {
  useEffect(() => {
    if (!item || item.watched) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Nobody is watching while the page is in the background, so the time starts again after that.
    const restart = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => void saveWatched(item), WATCHED_AFTER_MS);
    };
    restart();
    document.addEventListener("visibilitychange", restart);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [item]);
}

async function saveWatched(item: FeedItem): Promise<void> {
  const ref: WatchedRef =
    item.kind === "clip" ? { clipId: item.clipId } : { videoId: item.videoId };
  try {
    // `keepalive` lets the request finish if the user leaves the page right now.
    await fetch("/api/watched", { method: "POST", body: JSON.stringify(ref), keepalive: true });
  } catch {
    // The item stays unwatched until it is on screen again. That isn't worth interrupting the video.
  }
}
