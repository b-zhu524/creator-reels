# TODO (ordered; one task per pass)

## Phase 0: Scaffold + judge
- [x] T1 Scaffold Next.js + TS strict + Tailwind + pnpm; add `typecheck`, `lint`, `test`, `test:e2e` scripts; `.gitignore` covers `.env.local`, `data/`, `logs/`, `artifacts/`
- [x] T2 Add Vitest + Playwright (mobile 390x844 project, webServer runs `pnpm dev` with `SOURCES_MODE=fixture LLM_MODE=fixture`); one trivial passing test each; `pnpm screens` script (Playwright, 390x844) saving PNGs of `/`, `/creators`, `/stats` to `artifacts/screens/` (gitignored), tolerating pages that don't exist yet
- [x] T3 Create `tests/fixtures/`: YouTube API JSON (channels, playlistItems, videos: 3 shorts, 2 long WITH description chapters, 1 long WITHOUT chapters), 2 RSS feeds, TikTok + Instagram oEmbed JSON, one failing channel
- [x] T4 Add condenser fixtures: chapter edge cases (intro/sponsor/outro titles, <20s chapters, `1:02:03` timestamps, a 4-min video with no chapters)

## Phase 1: Acceptance tests (the "validation set")
- [x] T5a (split from T5) Per-test app harness + acceptance tests A1–A5 (creators); expected to FAIL now
- [x] T5b (split from T5) Acceptance tests A6–A10 (ingestion), built on the T5a harness; expected to FAIL now
- [x] T6a (split from T6) Acceptance tests C1–C5 and C8 (condenser, checked in the database); expected to FAIL now
- [x] T6b (split from T6) Fake YouTube player for the specs + acceptance tests C6 and C7 (segment player, clip card); expected to FAIL now
- [x] T6c (split from T6b) Acceptance tests C9, C10, C11 (feed mix, clip events, stats), using the T6b fake player; expected to FAIL now
- [x] T7a (split from T7) Acceptance tests A11–A15 (feed layout, moving, playing, sound, overlay) + the A9 link check; expected to FAIL now
- [x] T7b (split from T7) Acceptance tests A16–A20 (order, infinite scroll, watched, creator filter, empty state); expected to FAIL now
- [x] T7c (split from T7) Acceptance tests A21–A23 (speed, console errors, accessible names + keyboard); expected to FAIL now. Specs and fixtures freeze once this is committed (where PROGRESS.md Decisions say "T7")
- [~] T8 DEFERRED by the human (see PROGRESS.md Decisions; moved to H0, don't stop here)

## Phase 2: Data + sources
_(From here on, use the env variables, control names and columns in `tests/acceptance/CONTRACT.md`.)_
- [x] T9a (split from T9) Drizzle schema: creators(..., muted, feedMix, lastSyncAt, lastError), videos(..., durationSec, description, kind short|long|embed, condenseStatus queued|done|failed, watched), clips(id, videoId, title, hook, segmentsJson, strategy, strategyVersion, confidence, watched), clip_events(clipId, strategy, strategyVersion, event, valueSec, clipSec, at); migrations; open the database at `DATABASE_PATH` and migrate it on first use
- [x] T9b (split from T9) Seed creators from `CREATORS_FILE` (default `creators.yaml`) the first time a database is used, and never again for that database
- [x] T10 `parseIsoDuration`, `classifyVideo` pure helpers + unit tests
- [x] T11 `sources/youtube.ts`: resolve handle/URL/ID → channel; list uploads; fetch duration + description; fixture mode
- [x] T12 `sources/rss.ts` fallback when no API key
- [x] T14 `scripts/sync.ts` + `POST /api/sync`: idempotent upsert, per-creator error isolation, queue long videos (A6, A7, A8, A10)

## Phase 3: Condenser (follow CLIPPING.md exactly)
- [x] T15 `condense/types.ts` (Segment, Reel, ClipStrategy, VideoSignals, TranscriptProvider no-op) exactly as CLIPPING.md §1
- [x] T16 `condense/signals.ts`: chapter parser (handles `0:00`, `00:00`, `1:02:03`, `[0:00]`, `0:00 - Title`; needs ≥2 chapters starting at 0:00) + unit tests
- [x] T17 `condense/validate.ts`: clamp, merge overlaps, drop <5s, total 20–90s, preserve array order; never throws; unit tests (C4)
- [x] T18 `strategies/heuristic.ts` v1: chapter path + no-chapter path; unit tests for every rule in CLIPPING.md §2 (C2, C3)
- [x] T19 Strategy registry (`CLIP_STRATEGY`, default `heuristic`) + wire into sync: version-skip, `--force`, per-sync cap, failed status (C1, C5, C8)
- [x] T20a (split from T20) Eval scoring: read a golden file, run a strategy over it, compute hit rate, coverage, boundary error and score (CLIPPING.md §5); ships with a 3-video SAMPLE golden file for its own tests (real golden set is human-made)
- [x] T20b (split from T20) `pnpm eval:clips --strategy <name>`: prints the T20a numbers for `eval/golden.jsonl` and appends strategy, version, score and commit to `eval/results.tsv`; clear errors for an unknown strategy and for a golden set that doesn't exist yet
- [x] REVIEW backend: T9–T20 (sources, sync, condenser), see program-review.md
- [x] F1 A plain sync retries a `failed` video if `CLIP_STRATEGY` or the strategy's version has changed since it failed (remember which strategy failed it); one that failed with the current strategy still waits for `--force` (C4, C5) (from REVIEW backend)
- [x] F2 When a sync finds a new length for a saved video, queue it again if it is long, without keeping clips that end after the video does, and delete its clips if it is now a Short (A7, C4) (from REVIEW backend)
- [x] F3 Report why a video couldn't be condensed (unknown strategy, the strategy's error, no valid reels) in the sync result, and print it in `pnpm sync` (C4) (from REVIEW backend)
- [x] F4 Turn network failures and timeouts in `sources/youtube.ts` and `sources/rss.ts` into messages a user understands, without the request URL (A4, A10) (from REVIEW backend)
- [x] F5 `parseChapters` also reads lines that start with a symbol or a number (`▶ 1:00 Topic`, `1. 1:00 Topic`), and lists with the time at the end of every line (`Topic 1:00`), without taking other lines for chapters (C2) (from REVIEW backend)

## Phase 4: Creators UI
- [x] T21 `/creators` list + add form with validation and errors (A1, A2, A4)
- [x] T22 Remove + mute toggle (A3, A5); last sync error (A10); feed-mix setting (C9)
- [x] T22b Limited-mode badge (A8)

## Phase 5: Feed
- [x] T24 `lib/feed.ts`: unified FeedItem (short | clip | embed); newest-first; max-2-same-creator; no adjacent clips of same source; feed-mix filter; cursor pagination; unit tests (A16, C9)
- [x] T25 `GET /api/feed?cursor&creator&hideWatched`
- [x] T26 Full-screen scroll-snap Feed + VideoCard overlay (A11, A15)
- [x] T27a (split from T27) YouTube IFrame player for whole Shorts; IntersectionObserver play-only-visible (A13)
- [x] T28 SegmentPlayer: plays segments in array order via seekTo + 250ms watcher, pre-seek before cuts, loop, clip-time progress bar, per-segment caption overlay (C6)
- [x] T29 Clip badge + "Watch full video" deep link with `&t=` (C7)
- [x] T30a (split from T30) Swipe/keys/wheel exactly one step (A12); the A13 spec must pass then, see T27a
- [x] T30b (split from T30) Tap and Space pause and resume the video on screen; the next one plays anyway (A14)
- [x] T30c (split from T30b) One sound button for every video, with the choice remembered (A14)
- [x] T31 Infinite scroll prefetch + caught-up (A17); empty state (A20)
- [x] T32a (split from T32) Watched marking: an item on screen for 2 seconds is saved as watched and shows "Watched" (first half of A18)
- [x] T32b (split from T32) "Hide watched" switch (A18) and creator filter chips (A19)
- [x] REVIEW feed: T21–T32 (creators UI, feed, segment player)
- [x] F6 When the add form can't reach the server or saving fails, show an inline error and keep the input instead of crashing `/creators` (A4) (from REVIEW feed)
- [x] F7 Pause the video while its page is in the background, and resume it on return unless the user had paused it (A13) (from REVIEW feed)
- [x] F8 When the browser blocks autoplay, show the play icon and start the video with one tap or Space (A13, A14) (from REVIEW feed)
- [x] F9 When YouTube reports that a video can't be played, say so on its card, next to the link to YouTube (A15) (from REVIEW feed)
- [x] F10 Arrow keys and the wheel always move from the item on screen, also after a press at either end of the feed that moved nothing (A12) (from REVIEW feed)
- [x] F11 With nothing to show, the line below "You're all caught up" fits the reason: every creator is muted, or nothing has been synced yet (A17) (from REVIEW feed)

## Phase 5b: Feedback
- [x] T33a (split from T33) `POST /api/clip-events` saves a batch of clip events, with strategy, version and length copied from the clip (first part of C10)
- [x] T33b (split from T33) Send clip events from the feed to the T33a endpoint in batches, every 5s + on pagehide; record the start of each viewing (`impression`) and a swipe within 2s (`skip_fast`) (part of C10)
- [x] T33d (split from T33b) Record what the player played in each viewing: `watch` when it ends (also on pagehide, before the last batch goes out), `complete` and `loop` (part of C10)
- [x] T33c (split from T33) "Thumbs up" and "Thumbs down" buttons on clip cards; record them and `open_full` (rest of C10, A23)
- [x] T34 `/stats` page per strategy+version (C11)

## Phase 6: Polish
- [x] T35 Performance: preload next thumbnail, lazy iframes, reuse one player for consecutive clips of same video (A21)
- [x] T36 Console-error sweep (A22) + a11y names, keyboard-only (A23)
- [x] T37 README: setup, YouTube key, how to label eval/golden.jsonl, adding creators, cron for `pnpm sync`
- [x] REVIEW final: whole app against every SPEC ID; file F-tasks for gaps
- [x] F12 When YouTube's player script can't be loaded, say so on the card, and try again with a tap or Space instead of only on the next item (A13, A15) (from REVIEW final)
- [x] F13 Don't let clips that couldn't be played count in the rates on `/stats`: no `impression`, `watch` or `skip_fast` for a viewing in which the player failed (C10, C11) (from REVIEW final)
- [x] F14 A sync with an API key deletes a creator's saved YouTube videos that are gone from YouTube, judged only within the time span its answer covers, and never pasted videos or videos that are merely older than the latest 50 (A6) (from REVIEW final)
- [x] F15 Look for new videos when the user comes back to "You're all caught up" or to the page, instead of only after a reload (A17) (from REVIEW final)
- [x] F16 Show a clip's `hook` on its card when it has one, as CLIPPING.md §1 says (C7) (from REVIEW final)
- [x] F17 Add an error page in the app's own style with a "Try again" button, for when a page can't be rendered (from REVIEW final)

## Phase 7: TikTok/Instagram (was Backlog; now in scope, see PROGRESS.md Decisions)
- [x] T13 `sources/oembed.ts` for TikTok/Instagram URLs
- [x] T23a (split from T23) Save a TikTok/Instagram video under a creator (`addPastedVideo`), and show it in the feed with its image and a link to the original (first half of A9)
- [x] T23b (split from T23) "TikTok or Instagram URL" box and "Add video" button for each creator on `/creators`, with inline errors; `INSTAGRAM_ACCESS_TOKEN` in README.md (rest of A9)
- [x] REVIEW backlog: T13, T23 (oEmbed sources, manual add, A9), plus a full run of every acceptance spec
- [x] F18 List a creator's pasted videos on their card on `/creators`, each with a "Remove" button, so that one added under the wrong creator, or since deleted, can be taken out of the feed (A9) (from REVIEW backlog)
- [x] F19 Shorten a long title in the "Added ..." message of the add forms, since a TikTok title is the post's whole caption (A9) (from REVIEW backlog)
- [x] F20 Instagram URLs work without `INSTAGRAM_ACCESS_TOKEN`: ask the oEmbed API without a token when none is set, and still send one if it is; update README and `.env` notes to match (A9) (from the live check in PROGRESS.md Decisions)
- [x] T38 Fetch a new creator's videos right after they are added on `/creators`, without making the form wait for it, so that they don't stay out of the feed until the next sync (A2, A6) (from T21)
- [x] T27b (split from T27) Player for pasted TikTok videos that plays only while visible, with TikTok's Embed Player (see PROGRESS.md Decisions) (A9, A13, A14)
- [x] T27c (split from T27b) Show pasted Instagram videos with Instagram's own embed, loaded only while the item is on screen, because the page can't play or pause it; swipes, arrow keys and Tab must still work, and a tap must not show the play icon if the card has no player to control (A9, A12, A13, A23)
- [x] T39 Accept the short links that TikTok's "Share" button copies (`vm.tiktok.com/...`, `tiktok.com/t/...`), if TikTok's oEmbed API answers them; check its docs first (A9) (from T13)
- [x] F21 TikTok short links: real answers have no `cite` and no user name, only `embed_product_id` and an iframe to `/player/v1/<id>`, so `readShortLink` can never succeed. Take the post ID from there too, and save a full URL that works without the user name (A9) (from the live test in PROGRESS.md Decisions)
- [x] F22 A temporary TikTok error (`onPlayerError` 2000-2999, such as 2009 `rate_limited`) must not say "This video can't be played here": say that it couldn't be loaded, and let a tap or Space try again (A9, A15) (from the live test)
- [x] F23 Centre Instagram's embed: at 390px it is 326px wide and sits against the left edge (A9) (from the live test)
- [x] F24 A sync with an API key goes back through a creator's uploads until it has 50 long videos (at most 1,000 uploads), because the latest 50 can all be Shorts (A6, C1) (asked for by the human)

## Human tasks (not for the loop)
- [ ] H0 (was T8) Review tests/acceptance + tests/fixtures and `## Questions for human`, then run `./scripts/check.sh --lock`
- [ ] H1 Label 20–30 videos into `eval/golden.jsonl` (CLIPPING.md §5), then re-run `./scripts/check.sh --lock`
- [ ] H2 After ~1 week of use, compare /stats + `pnpm eval:clips`; decide whether to start roadmap L2
