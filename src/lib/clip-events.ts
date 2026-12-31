import { eq } from "drizzle-orm";
import { clipLength } from "./clip-playback.ts";
import type { Db } from "./db/index.ts";
import { clipEvents, clips } from "./db/schema.ts";

/** Something a viewer did with a clip, see CLIPPING.md §4. */
export type ClipEvent = {
  clipId: number;
  event: (typeof clipEvents.$inferSelect)["event"];
  /** The seconds watched, for `watch`. */
  valueSec: number | null;
  /** When it happened, which is some time before it is saved. */
  at: number;
};

/** Null unless every event in the batch is valid. It comes from the browser, so it can be anything. */
export function parseClipEvents(value: unknown): ClipEvent[] | null {
  if (!Array.isArray(value)) return null;
  const events = value.map(parseClipEvent);
  return events.every((event) => event !== null) ? events : null;
}

function parseClipEvent(value: unknown): ClipEvent | null {
  if (typeof value !== "object" || value === null) return null;
  const { clipId, event: name, valueSec = null, at } = value as Record<string, unknown>;
  const event = clipEvents.event.enumValues.find((known) => known === name);
  if (!event || !isAmount(clipId) || !isAmount(at)) return null;
  if (!Number.isInteger(clipId) || !Number.isInteger(at)) return null;
  if (valueSec !== null && !isAmount(valueSec)) return null;
  if (event === "watch" && valueSec === null) return null;
  return { clipId, event, valueSec, at };
}

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Leaves out events of clips that are gone. A sync can replace a clip while it is on screen. */
export function saveClipEvents(db: Db, events: ClipEvent[]): void {
  db.transaction((tx) => {
    for (const event of events) {
      const clip = tx.select().from(clips).where(eq(clips.id, event.clipId)).get();
      if (!clip) continue;
      const { strategy, strategyVersion, segmentsJson } = clip;
      const clipSec = clipLength(segmentsJson);
      tx.insert(clipEvents).values({ ...event, strategy, strategyVersion, clipSec }).run();
    }
  });
}
