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
- No page logs a console error or throws an uncaught one. Every spec checks this when it ends. The
  only exception is Chrome's own message about a non-GET request answered with a 4xx status, which is
  a fine answer to bad input.
- Every button, link, text box and other control on every page has an accessible name.
- Remote images load straight from their own URL (`<Image unoptimized>`), so tests can stub them.

## `/creators`
- A list named "Creators" with exactly one list item per creator, showing their name and avatar.
- A text box named "YouTube channel" and a button "Add creator". Errors appear in an
  element with `role="alert"` inside `<main>`.
- Per creator: a button "Remove" (no confirmation dialog) and a switch "Muted".
- Per creator: a text box "TikTok or Instagram URL" and a button "Add video", visible
  without opening a menu or dialog first.
- Per creator: a native `<select>` labelled "Feed mix" with the options "Shorts + clips"
  (default), "Shorts only" and "Clips only". It saves as soon as it changes.
- A creator whose last sync failed shows text containing "Sync failed" in their list item.
- In limited mode the page shows the text "Limited mode" exactly once. Otherwise it never does.

## `/`
- Each feed item is an `<article>` that contains the creator's name. Loaded items keep
  their text in the page while off screen; only the players may be lazy.
- Each feed item also contains its own title, the creator's avatar (an `<img>` with the avatar's own
  URL) and its post date in a `<time datetime="...">`. A clip has its video's post date.
- Each feed item fills the 390x844 screen exactly. Bars and buttons float on top of it. Items are in
  the page in feed order, inside a scroller with `scroll-snap-type: y mandatory`.
- A Short's player is as wide as the screen and at least 9:16 tall.
- A swipe, an arrow key press or a turn of the mouse wheel moves one item, however fast it is. Arrow
  keys work without focusing anything first. Wheel events in quick succession are one turn (a
  trackpad sends dozens). After a second without any, the next one starts a new turn.
- Tapping the middle of the screen pauses or resumes the video. No other control is there.
- The page has exactly one sound button. It is named "Unmute" while the sound is off and "Mute" while
  it is on, and applies to every video.
- If the sound was left on, the first video after a reload still starts muted, because browsers block
  autoplay with sound. If the user then presses a key or taps to move on, the next video has sound.
- A Short has a link "Watch on YouTube", and a pasted video "Watch on TikTok" or "Watch on Instagram".
  They open the original in a new tab. A clip has "Watch full video" instead.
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
- A clip's item has buttons "Thumbs up" and "Thumbs down". A Short's item doesn't.

### Order and loading
- The next item is always the newest one left that isn't by the creator of the last two items and
  isn't from the same video as the last item. If there is none, it is the newest one left from
  another video, and otherwise simply the newest one left. Clips of one video keep their saved order.
- The feed loads 10 items at a time. The next 10 load by the time the third-last loaded item is on
  screen, but not while the first item is.
- Moving on from the last item shows the text "You're all caught up", either on a screen after it (not
  an `<article>`) or over the last item. It isn't on screen before the last item. A feed with nothing
  to show has the same text, unless there are no creators.
- Without any creators the page has a heading "No creators yet" and a link "Add creators" to
  `/creators` instead.

### Watched and filters
- An item is watched once it has been on screen for 2 seconds in a row. It is then saved without delay.
- A watched item shows the text "Watched", at the latest the next time the page is loaded.
- A switch "Hide watched", off on the first visit, leaves watched Shorts and clips out of the feed.
  A watched clip doesn't hide its video's other clips.
- Items watched while "Hide watched" is on stay until the feed is next loaded from the start. Loading
  the next 10 must not skip any items because of them.
- A group (`role="group"`) named "Filter by creator" has one button per creator, named after them, and
  a button "All" before them. The chosen one has `aria-pressed="true"`, the others `"false"`.
  Muted creators have no button.
- The switch and the buttons are visible without opening anything first. They work together, and using
  one starts the feed from its first item. Rows of buttons too wide for the screen scroll sideways.

### Speed and keyboard
- The first video is playing on screen within 2.5 seconds of opening the page, also right after the
  server has started.
- Space pauses or resumes the video, unless a control has the focus. Then Space and Enter use that
  control and nothing else. The arrow keys move through the feed even then.
- Tab reaches every control that is on screen, including each filter button. It skips the controls of
  items that are off screen, and never enters a player: keys pressed inside YouTube's iframe don't
  reach the page. `inert` does both.

### Clip events
A viewing starts when a clip becomes the visible item, and ends when the user swipes away or
leaves the page. Coming back to the clip starts a new viewing. Events reach the database within
10 seconds, including those from a page the user has just left.

| `event` | Recorded | `value_sec` |
|---|---|---|
| `impression` | when a viewing starts | not checked |
| `watch` | when a viewing ends | seconds of the clip played, counting replays |
| `complete` | the first time a viewing reaches the end of the last segment | not checked |
| `loop` | each time the clip starts again after that | not checked |
| `skip_fast` | when the user swipes away less than 2s after the viewing started | not checked |
| `open_full` | when "Watch full video" is tapped | not checked |
| `thumb_up`, `thumb_down` | when that button is tapped | not checked |

## `/stats`
- One table with a header row, then one row per strategy and version that has events. Columns
  are found by their header: "Strategy", "Version" (just the number), "Completion rate",
  "Mean watch fraction", "Fast-skip rate" and "Open-full rate". Others may be added.
- The three rates are the number of `complete`, `skip_fast` and `open_full` events divided by the
  number of `impression` events. The mean watch fraction is the average of
  `value_sec / clip_sec` over `watch` events, counting each as at most 1.
- Values are whole percentages, such as "75%".
- Without any events the page says "No clip feedback yet".

## Database
- Tables and columns use snake_case names. Specs read:
  - `creators`: one column holds the YouTube channel ID. `last_error` is null unless the
    creator's last sync failed.
  - `videos`: `id` (YouTube's own ID for a YouTube video), `title`, `duration_sec`, `kind`,
    `condense_status`, `published_at` (Unix time in milliseconds) and `watched` (0 or 1).
  - `clips`: `video_id` (a `videos.id`), `title`, `segments_json` (a JSON array of
    `{start, end}` in play order), `strategy`, `strategy_version` and `watched` (0 or 1). A video's
    clips are inserted in the order the strategy returns them.
  - `clip_events`: `clip_id` (a `clips.id`), `strategy` and `strategy_version` (copied from the
    clip), `event`, `value_sec` (may be null), `clip_sec` (the clip's length when the event
    happened) and `at` (Unix time in milliseconds). Any other column needs a default, because
    specs insert rows with only these.
- Events outlive their clips, so that `/stats` can still compare a strategy version after its
  clips are replaced. `clip_events.clip_id` must not be a foreign key that blocks or cascades.
- Specs also change `clips.title` and `clips.strategy_version`, to see which clips a sync replaces.
- Specs also delete clips and change `clips.segments_json`, to get a feed with one short clip.
  Those segments may have a `caption` and be shorter than the condenser would make them.
- Specs also set `watched`, and copy a Short's `videos` row with a new `id`, `title` and
  `published_at` to get a longer feed. No other column may need a unique value.

| Video | `kind` | `duration_sec` | `condense_status` |
|---|---|---|---|
| ≤ 180s | `short` | seconds | null |
| > 180s | `long` | seconds | `queued`, then `done` or `failed` |
| From RSS (limited mode) | `short` | null | null |
| Pasted TikTok or Instagram URL | `embed` | not checked | not checked |
