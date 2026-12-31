import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { Segment } from "../condense/types.ts";

// After changing this file, run `pnpm db:generate` to write a migration, and commit both.
// All times are Unix time in milliseconds.

export const creators = sqliteTable("creators", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** What the user or creators.yaml gave: a handle, channel URL or channel ID. */
  source: text("source").notNull(),
  /** YouTube's channel ID. Null until `source` has been resolved. */
  channelId: text("channel_id").unique(),
  /** The channel's name, or `source` until it has been resolved. */
  name: text("name").notNull(),
  avatarUrl: text("avatar_url"),
  muted: integer("muted", { mode: "boolean" }).notNull().default(false),
  feedMix: text("feed_mix", { enum: ["both", "shorts", "clips"] }).notNull().default("both"),
  lastSyncAt: integer("last_sync_at"),
  /** Null unless the last sync failed. */
  lastError: text("last_error"),
});

export const videos = sqliteTable("videos", {
  /** YouTube's own ID for a YouTube video, and `tiktok:<id>` or `instagram:<code>` for a pasted one. */
  id: text("id").primaryKey(),
  creatorId: integer("creator_id")
    .notNull()
    .references(() => creators.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  /** Null when unknown, as in limited mode. */
  durationSec: integer("duration_sec"),
  kind: text("kind", { enum: ["short", "long", "embed"] }).notNull(),
  /** Null for videos that are never condensed. */
  condenseStatus: text("condense_status", { enum: ["queued", "done", "failed"] }),
  /** The strategy that made a `failed` video fail. Null if `CLIP_STRATEGY` named an unknown one. */
  failedStrategy: text("failed_strategy"),
  failedStrategyVersion: integer("failed_strategy_version"),
  /** For a pasted video, whose publish date is unknown, when it was added. */
  publishedAt: integer("published_at").notNull(),
  watched: integer("watched", { mode: "boolean" }).notNull().default(false),
  /** Only for a pasted video. YouTube's URLs follow from the ID. */
  originalUrl: text("original_url"),
  /** Like `originalUrl`, but null if the platform gave none. */
  thumbnailUrl: text("thumbnail_url"),
});

export const clips =sqliteTable("clips", {
  // Autoincrement never reuses an ID, so old clip events can't end up on a new clip.
  id: integer("id").primaryKey({ autoIncrement: true }),
  videoId: text("video_id")
    .notNull()
    .references(() => videos.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  hook: text("hook"),
  /** The segments in play order, see CLIPPING.md §1. */
  segmentsJson: text("segments_json", { mode: "json" }).$type<Segment[]>().notNull(),
  strategy: text("strategy").notNull(),
  strategyVersion: integer("strategy_version").notNull(),
  confidence: real("confidence"),
  watched: integer("watched", { mode: "boolean" }).notNull().default(false),
});

export const clipEvents = sqliteTable("clip_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Not a foreign key: events outlive their clips, so /stats can compare old versions. */
  clipId: integer("clip_id").notNull(),
  strategy: text("strategy").notNull(),
  strategyVersion: integer("strategy_version").notNull(),
  event: text("event", {
    enum: [
      "impression",
      "watch",
      "complete",
      "loop",
      "skip_fast",
      "open_full",
      "thumb_up",
      "thumb_down",
    ],
  }).notNull(),
  valueSec: real("value_sec"),
  /** The clip's length when the event happened. */
  clipSec: real("clip_sec").notNull(),
  at: integer("at").notNull(),
});
