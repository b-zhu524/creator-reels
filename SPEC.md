# SPEC: CreatorReels v1

"Done" means every acceptance criterion below has a passing Playwright or Vitest test,
and `./scripts/check.sh` exits 0. Each ID maps to a test file: `A1` → `tests/acceptance/a1-*.spec.ts`,
`C1` → `tests/acceptance/c1-*.spec.ts`.

## Creators (allowlist)
- **A1** `/creators` lists the creators from the DB, seeded from `creators.yaml` on first run.
- **A2** Adding a creator by YouTube handle (`@name`), channel URL, or channel ID
  resolves it to a channel ID, shows its name and avatar, and saves it.
- **A3** Removing a creator removes their videos from the feed right away.
- **A4** Bad input (unknown handle, non-YouTube URL) shows an inline error and saves nothing.
- **A5** A creator can be toggled "muted" (kept in the list but hidden from the feed).

## Ingestion
- **A6** `pnpm sync` (and `POST /api/sync`) fetches new videos for every creator and
  upserts them, so running it twice creates no duplicates.
- **A7** With an API key, videos ≤ 180s are stored as `short` and longer ones as
  `long`. Every `long` video is queued for the condenser.
- **A8** Without an API key, the RSS fallback works and the UI shows a small
  "limited mode" badge.
- **A9** A manually pasted TikTok or Instagram video URL is stored with its oEmbed
  metadata and appears in the feed attributed to the creator it was added under.
- **A10** One creator's sync failure doesn't stop the others. The error is recorded
  and shown on `/creators`.

## Condensed clips (from full-length videos; algorithm in CLIPPING.md §2)
- **C1** Syncing creates 1–3 reels for each `long` video using the `heuristic` strategy
  v1, exactly as CLIPPING.md §2 describes. Each reel stores `strategy` and `strategyVersion`.
- **C2** Chapter path: for the fixture video with chapters, the reels are the 3 longest
  non-intro/outro/sponsor chapters ≥ 20s, each starting `min(8s, 10%)` into the chapter
  and at most 45s long, in video-time order and titled after their chapters.
- **C3** No-chapter path: a video under 6 min gets one 45s reel at the 20% mark. Longer
  videos get three, at 20%, 50% and 75%.
- **C4** Validation: segments always land inside [0, duration], never shorter than 5s,
  with no overlaps inside a reel and total length 20–90s. A strategy that throws or
  returns junk results in the video being marked `condenseStatus=failed`. Sync still succeeds.
- **C5** Re-syncing doesn't duplicate or regenerate reels whose `strategyVersion` matches
  the current one. `--force` regenerates them.
- **C6** In the feed, a reel plays its segments **in array order** (not time order),
  jumping between them seamlessly. It loops at the end and never plays outside its segments.
  If a segment has a `caption`, it's overlaid while that segment plays.
- **C7** A clip card shows a "Clip · from <video title>" badge, a progress bar for clip
  time (not full-video time), and a "Watch full video" button that opens YouTube at the
  first segment's start (`&t=<s>`).
- **C8** At most `CONDENSE_MAX_VIDEOS_PER_SYNC` videos are condensed per sync.
  The rest stay queued.
- **C9** On `/creators`, each creator has a "Feed mix" setting: Shorts + clips (default),
  Shorts only, or clips only. The feed respects it.
- **C10** Clip feedback events (`impression`, `watch`, `complete`, `loop`, `skip_fast`,
  `open_full`, `thumb_up`, `thumb_down`) are recorded in `clip_events` with
  strategy and version (CLIPPING.md §4).
- **C11** `/stats` shows completion rate, mean watch fraction, fast-skip rate, and
  open-full rate, grouped by strategy and version.

## Feed
- **A11** `/` shows one full-screen vertical video at a time, using CSS scroll-snap.
- **A12** Swipe up/down, ArrowUp/ArrowDown, and the mouse wheel move exactly one video.
- **A13** Only the visible video plays. It autoplays muted, and the others pause.
- **A14** Tap toggles play/pause. A mute button toggles sound and the choice is remembered.
- **A15** The overlay shows creator name, avatar, title, and post date, plus a link to
  the original video on its platform.
- **A16** Order: newest first (a clip uses its source video's publish date),
  interleaved so the same creator never appears more than 2 times in a row, and clips
  from the same source video are never adjacent when other items are available
  (logic in `src/lib/feed.ts`).
- **A17** Infinite scroll: the next 10 videos load before the user reaches the end.
  With no videos left it shows "You're all caught up".
- **A18** Watched videos are marked. A "Hide watched" toggle filters them out.
- **A19** The feed has a filter chip per creator to view one creator alone.
- **A20** With an empty allowlist, `/` shows an empty state linking to `/creators`.

## Quality
- **A21** Lighthouse-style budget: first video visible within 2.5s on the
  fixture data (Playwright measures it).
- **A22** No console errors during the acceptance run.
- **A23** Interactive elements have accessible names and the feed works keyboard-only.

## Out of scope for v1
User accounts, comments, likes, uploading, downloading or re-encoding videos,
scraping any platform (including transcripts), LLM- or transcript-based clipping
(CLIPPING.md roadmap L2–L5), recommendation algorithms,
native mobile apps, condensing TikTok/Instagram videos.
