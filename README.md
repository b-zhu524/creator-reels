# CreatorReels

A vertical, swipe-to-scroll video feed that only shows creators you picked. It mixes their YouTube
Shorts with short clips from their full-length videos. No ads of its own, no algorithm, no
recommendations.

A clip is a list of start and end times, played in YouTube's own player. Nothing is downloaded or cut.

## Setup

You need Node 22.9 or later and [pnpm](https://pnpm.io/installation).

```sh
pnpm i
echo 'YOUTUBE_API_KEY=your-key' > .env.local   # see below
pnpm sync                                      # fetches videos and makes clips
pnpm dev                                       # http://localhost:3000
```

For everyday use, run `pnpm build` once and then `pnpm start` instead of `pnpm dev`.

There are no accounts: anyone who can reach the server can change your list. Keep it on a network you
trust.

## YouTube API key

1. Create a project in the [Google Cloud console](https://console.cloud.google.com/).
2. Enable **YouTube Data API v3** for it.
3. Under **Credentials**, create an API key. Restrict it to that API.
4. Put it in `.env.local` as `YOUTUBE_API_KEY=...`, and restart the app. Git ignores this file.

Google's [getting started guide](https://developers.google.com/youtube/v3/getting-started) has the
details. The API has a daily quota. A sync makes three requests per creator, however many videos they
have, and a few more if saved videos are missing from YouTube's list.

**Without a key** the app runs in limited mode, and `/creators` shows a badge. It then reads YouTube's
RSS feeds, which differ in four ways:

- Creators need a channel ID (`UC...`) or a `youtube.com/channel/UC...` URL. Handles don't work, and the
  `creators.yaml` in this repo lists handles. A creator that was synced with a key before keeps working.
- Only the latest 15 videos are fetched, instead of going back to older ones.
- Video lengths are unknown, so videos play whole and new ones get no clips.
- Videos that are deleted from YouTube stay in the feed.

## Adding creators

Open `/creators` and enter a handle (`@name`), a channel URL or a channel ID. Their videos are
fetched right away, which can take a few seconds. Until then the creator says "Not synced yet". On the
same page you can mute or remove a creator, or choose Shorts only or clips only.

To add a single TikTok or Instagram video, paste its full URL under a creator and press **Add video**. It
goes into the feed with a link to the original. TikTok videos play there, in TikTok's own player. Instagram
videos are shown in Instagram's own embed. The app can't control it, so tap the video to play it. The sound
button and the Space key don't work on it.
**Added videos** under the creator lists them, each with a **Remove** button.
TikTok's short share links (`vm.tiktok.com/...`, `tiktok.com/t/...`) only work if TikTok says which video they
lead to, which hasn't been tried with the real API yet. If it doesn't, open the link and paste the full URL.

`creators.yaml` is the starting list:

```yaml
creators:
  - youtube: "@veritasium"
  - youtube: "UCxxxxxxxxxxxxxxxxxxxxxx" # a channel ID also works without an API key
```

It is read **once**, when the database is created. Later edits do nothing, so use `/creators` from then
on. To start over from the file, stop the app and delete `data/`. That also deletes what you have
watched and all clip feedback.

## Syncing

`pnpm sync` fetches new videos and makes clips from the long ones. Running it again is safe. If one
creator fails, the others still sync, and the error is shown on `/creators`. `POST /api/sync` does the
same on a running app, and `POST /api/sync?creator=<id>` fetches only that creator's videos.

With an API key, a sync also removes saved videos that are gone from YouTube. It only notices this for
videos as recent as the oldest one that the sync fetched.

With an API key, each sync goes back through a creator's uploads until it has 50 long videos, or has looked
at 1,000 uploads. The Shorts it passes on the way are saved too. Every 50 uploads cost 2 units of the API's
daily quota (10,000 by default), so a creator costs between 3 and 41 units per sync. Keep that in mind
if you sync often with many creators.

Each sync makes clips from at most 20 videos, newest first. The rest wait for the next sync.
`pnpm sync --force` makes new clips for videos that already have them, within the same limit. Plain syncs
then do the rest, while repeating `--force` starts again from the newest.

### With cron

Run `crontab -e` and add these lines, with your own paths:

```cron
PATH=/usr/local/bin:/usr/bin:/bin
*/30 * * * * cd /path/to/creator-reels && pnpm sync >> data/sync.log 2>&1
```

- Cron doesn't read your shell's settings. `PATH` must include the folders that
  `command -v node pnpm` prints.
- Run `pnpm sync` once by hand first. It creates `data/`, where the log goes.
- A creator that fails doesn't make the command fail, so look in the log or on `/creators`.

## Settings

All optional, in `.env.local`. Restart the app after a change.

| Variable | Default | |
|---|---|---|
| `YOUTUBE_API_KEY` | none | Without it, the app runs in limited mode |
| `INSTAGRAM_ACCESS_TOKEN` | none | Instagram videos work without it. If you set one, from a Meta developer app, it is sent to Instagram's oEmbed API |
| `CONDENSE_MAX_VIDEOS_PER_SYNC` | `20` | How many videos get clips per sync |
| `CLIP_STRATEGY` | `heuristic` | How clips are chosen. There is only one strategy so far |
| `DATABASE_PATH` | `data/app.db` | |
| `CREATORS_FILE` | `creators.yaml` | The starting list |

## Labelling the golden set

`eval/golden.jsonl` holds videos in which you marked the good moments. `pnpm eval:clips` compares a clip
strategy with them. Label 20 to 30 videos from your own creators, which takes one to two hours.

**1. Draft the lines.** After a sync with an API key, this adds a line for each video ID you list at the
end. The ID is the part after `v=` in a YouTube URL. Pick a mix: with and without chapters, long and
short, different creators.

```sh
node --experimental-strip-types --input-type=module -e '
import Database from "better-sqlite3";
import { parseChapters } from "./src/lib/condense/signals.ts";
const find = new Database("data/app.db").prepare("select * from videos where id = ?");
for (const videoId of process.argv.slice(1)) {
  const video = find.get(videoId);
  if (!video?.duration_sec) { console.error(`No length saved for ${videoId}`); continue; }
  const { title, description, duration_sec: durationSec } = video;
  const chapters = parseChapters(description);
  console.log(JSON.stringify({ videoId, title, description, durationSec, chapters, good: [] }));
}' -- VIDEO_ID_1 VIDEO_ID_2 >> eval/golden.jsonl
```

Node may print a `MODULE_TYPELESS_PACKAGE_JSON` warning, which is harmless.

**2. Mark the moments.** Watch each video and fill in `good` with 2 to 5 moments you would want as a
clip. Times are in seconds, and `note` is only for you:

```json
"good":[{"start":330,"end":390,"note":"the fog lifts"},{"start":500,"end":530,"note":"goats"}]
```

Mark what you like, not what the current clips show, or the score only confirms what the strategy
already does. Each video stays on one line. `eval/golden.sample.jsonl` has complete examples.

**3. Score a strategy.**

```sh
pnpm eval:clips --strategy heuristic
```

This prints the score and adds it to `eval/results.tsv`. If a line has a mistake, such as an empty `good`,
it names the line. [CLIPPING.md §5](CLIPPING.md) explains the numbers.

**4. Commit and lock it.** Commit the file, then run `./scripts/check.sh --lock`. From then on the check
fails if the golden set, the acceptance tests or the spec change, and it also runs the acceptance tests.
Review those before you lock, and make sure they pass (`pnpm test:e2e`). After changing a locked file on purpose, lock again.

## Development

```sh
./scripts/check.sh                          # types, lint and unit tests (plus acceptance tests once locked)
pnpm exec playwright install chromium       # once per machine, for the next two
pnpm test:e2e                               # acceptance tests
pnpm screens                                # screenshots in artifacts/screens/
```

Tests use fixtures and never the network. [SPEC.md](SPEC.md) says what the app does,
[CLIPPING.md](CLIPPING.md) how clips are chosen, and [AGENTS.md](AGENTS.md) how the code is organised.
