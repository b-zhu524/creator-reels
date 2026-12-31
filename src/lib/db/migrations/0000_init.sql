CREATE TABLE `clip_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`clip_id` integer NOT NULL,
	`strategy` text NOT NULL,
	`strategy_version` integer NOT NULL,
	`event` text NOT NULL,
	`value_sec` real,
	`clip_sec` real NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `clips` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`video_id` text NOT NULL,
	`title` text NOT NULL,
	`hook` text,
	`segments_json` text NOT NULL,
	`strategy` text NOT NULL,
	`strategy_version` integer NOT NULL,
	`confidence` real,
	`watched` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`video_id`) REFERENCES `videos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `creators` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`channel_id` text,
	`name` text NOT NULL,
	`avatar_url` text,
	`muted` integer DEFAULT false NOT NULL,
	`feed_mix` text DEFAULT 'both' NOT NULL,
	`last_sync_at` integer,
	`last_error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `creators_channel_id_unique` ON `creators` (`channel_id`);--> statement-breakpoint
CREATE TABLE `videos` (
	`id` text PRIMARY KEY NOT NULL,
	`creator_id` integer NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`duration_sec` integer,
	`kind` text NOT NULL,
	`condense_status` text,
	`published_at` integer NOT NULL,
	`watched` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`creator_id`) REFERENCES `creators`(`id`) ON UPDATE no action ON DELETE cascade
);
