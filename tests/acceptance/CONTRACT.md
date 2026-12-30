# What the acceptance specs expect from the app

SPEC.md says what the app does. This file lists the names the specs use to check it.
Build to these names. Each test runs its own server on a production build, with its own
empty database and creators file (`support/app.ts`).

## Environment variables
| Name | Meaning |
|---|---|
| `DATABASE_PATH` | SQLite file. Default `data/app.db`. Created and migrated on first use |
| `CREATORS_FILE` | Seed list. Default `creators.yaml`. Entries are handles or channel IDs; the list may be empty |
| `YOUTUBE_API_KEY` | Empty or unset means limited mode. In fixture mode any other value works |
| `SOURCES_MODE=fixture` | Sources read `tests/fixtures/` and never use the network |
| `CONDENSE_MAX_VIDEOS_PER_SYNC` | Default 20. `0` is a valid value: condense nothing, leave everything queued |
| `CLIP_STRATEGY` | Default `heuristic`. If no strategy has this name, each video taken from the queue is marked `failed` and the sync still succeeds |

Read all of these at runtime. Pages that read the database must render per request
(`dynamic = "force-dynamic"`), or `next build` will freeze their content.

## Behaviour
- Seeding happens the first time a database is used, and never again for that database.
- `POST /api/sync` answers with a 2xx status once the sync has finished.
- `pnpm sync` does the same sync from the command line, with the same environment variables.
  It works on a new database and while the server is running, and exits when it is done.
- When a creator's sync fails, both still succeed. A seeded creator that can't be resolved
  stays in the list under its `creators.yaml` entry. One that resolves gets its channel
  name and avatar even if listing its videos then fails.
- Syncing again updates video rows in place. It never deletes and re-inserts them.
- A sync condenses the videos it has just queued, and any still queued from earlier syncs.
- A sync leaves a video's clips alone if their `strategy_version` is current, and otherwise
  replaces them. `pnpm sync --force` replaces them all.
- Changes made in the UI are sent as non-GET requests that answer once the change is saved.
  The page then shows the change without a manual reload.
- Remote images load straight from their own URL (`<Image unoptimized>`), so tests can stub them.

## `/creators`
- A list named "Creators" with exactly one list item per creator, showing their name and avatar.
- A text box named "YouTube channel" and a button "Add creator". Errors appear in an
  element with `role="alert"` inside `<main>`.
- Per creator: a button "Remove" (no confirmation dialog) and a switch "Muted".
- Per creator: a text box "TikTok or Instagram URL" and a button "Add video", visible
  without opening a menu or dialog first.
- A creator whose last sync failed shows text containing "Sync failed" in their list item.
- In limited mode the page shows the text "Limited mode" exactly once. Otherwise it never does.

## `/`
- Each feed item is an `<article>` that contains the creator's name. Loaded items keep
  their text in the page while off screen; only the players may be lazy.
- Each feed item also contains its own title.
- YouTube videos play through `new YT.Player(...)` from `https://www.youtube.com/iframe_api`.
  Tests replace that script with a fake that has the common methods and events
  (`support/youtube.ts`).
- The visible item starts playing by itself, muted. Load a clip at its first segment's start,
  so that nothing before it plays.
- A clip's item shows "Clip · from <video title>". A Short's item doesn't.
- A clip's item has a visible `role="progressbar"` named "Clip progress". Set `aria-valuenow`
  and `aria-valuemax`: the first divided by the second is the share of the whole clip played.
- A clip's item has a link "Watch full video", which opens
  `https://www.youtube.com/watch?v=<id>&t=<s>` in a new tab. `<s>` is in whole seconds, rounded down.
- A segment's `caption` is visible while that segment plays, and hidden otherwise.

## Database
- Tables and columns use snake_case names. Specs read:
  - `creators`: one column holds the YouTube channel ID. `last_error` is null unless the
    creator's last sync failed.
  - `videos`: `id`, `title`, `duration_sec`, `kind` and `condense_status`.
  - `clips`: `video_id` (a `videos.id`), `title`, `segments_json` (a JSON array of
    `{start, end}` in play order), `strategy` and `strategy_version`. A video's clips are
    inserted in the order the strategy returns them.
- Specs also change `clips.title` and `clips.strategy_version`, to see which clips a sync replaces.
- Specs also delete clips and change `clips.segments_json`, to get a feed with one short clip.
  Those segments may have a `caption` and be shorter than the condenser would make them.

| Video | `kind` | `duration_sec` | `condense_status` |
|---|---|---|---|
| ≤ 180s | `short` | seconds | null |
| > 180s | `long` | seconds | `queued`, then `done` or `failed` |
| From RSS (limited mode) | `short` | null | null |
| Pasted TikTok or Instagram URL | `embed` | not checked | not checked |
