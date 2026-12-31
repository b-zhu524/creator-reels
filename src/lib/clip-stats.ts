import { sql } from "drizzle-orm";
import type { ClipEvent } from "./clip-events.ts";
import type { Db } from "./db/index.ts";
import { clipEvents } from "./db/schema.ts";

/** How viewers liked the clips of one version of a strategy, see CLIPPING.md §4. */
export type ClipStats = {
  strategy: string;
  version: number;
  /** This and the other rates are per impression, and null without any. */
  completionRate: number | null;
  /** From 0 to 1. Null if no viewing has ended yet. */
  meanWatchFraction: number | null;
  fastSkipRate: number | null;
  openFullRate: number | null;
};

/** One row per strategy and version that has events, also if its clips are gone. */
export function loadClipStats(db: Db): ClipStats[] {
  const { strategy, strategyVersion } = clipEvents;
  return db
    .select({
      strategy,
      version: strategyVersion,
      completionRate: perImpression("complete"),
      meanWatchFraction: meanWatchFraction(),
      fastSkipRate: perImpression("skip_fast"),
      openFullRate: perImpression("open_full"),
    })
    .from(clipEvents)
    .groupBy(strategy, strategyVersion)
    .orderBy(strategy, strategyVersion)
    .all();
}

function perImpression(name: ClipEvent["event"]) {
  const { event } = clipEvents;
  // SQLite gives null when it divides by 0.
  return sql<number | null>`1.0 * sum(${event} = ${name}) / sum(${event} = 'impression')`;
}

/** Counts a viewing as at most the whole clip, so one looped clip can't hide several skipped ones. */
function meanWatchFraction() {
  const { event, valueSec, clipSec } = clipEvents;
  const fraction = sql`min(${valueSec} / ${clipSec}, 1.0)`;
  return sql<number | null>`avg(case when ${event} = 'watch' then ${fraction} end)`;
}
