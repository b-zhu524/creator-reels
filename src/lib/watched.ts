import { eq } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { clips, videos } from "./db/schema.ts";

/** Names a feed item: a clip by its own ID, anything else by its video's. */
export type WatchedRef = { clipId: number } | { videoId: string };

/** Null if the value isn't a reference. It comes from the browser, so it can be anything. */
export function parseWatchedRef(value: unknown): WatchedRef | null {
  if (typeof value !== "object" || value === null) return null;
  if ("clipId" in value && Number.isInteger(value.clipId)) return { clipId: Number(value.clipId) };
  if ("videoId" in value && typeof value.videoId === "string") return { videoId: value.videoId };
  return null;
}

/** Does nothing if the item is gone. A sync can replace a clip while it is on screen. */
export function markWatched(db: Db, ref: WatchedRef): void {
  if ("clipId" in ref) {
    db.update(clips).set({ watched: true }).where(eq(clips.id, ref.clipId)).run();
  } else {
    db.update(videos).set({ watched: true }).where(eq(videos.id, ref.videoId)).run();
  }
}
