# Project: CreatorReels

A vertical, swipe-to-scroll short-video app (Reels/TikTok style) that shows videos
ONLY from an allowlist of creators the user picks. The feed mixes the creators'
own Shorts with condensed clips cut from their full-length videos. No algorithm, no ads, no
recommendations outside the list. Inspired by "HackerTube" (a YouTube-style UI that
only shows videos posted on Hacker News): same idea, a curated source behind a
familiar interface.

## Stack
- Next.js 15 (App Router) + TypeScript (strict) + React 19
- Tailwind CSS
- SQLite via Drizzle ORM (`data/app.db`, gitignored)
- Vitest (unit), Playwright (acceptance, mobile viewport 390x844)
- Node 22, pnpm

## Commands
- Install: `pnpm i`
- Dev server: `pnpm dev` (port 3000)
- Sync videos now: `pnpm sync`
- Screenshots for visual checks: `pnpm screens` (→ `artifacts/screens/`, gitignored)
- Loop history: `./scripts/loop-stats.sh`
- **The only judge:** `./scripts/check.sh` (exit 0 = pass)

## Two kinds of feed items
1. **Native Shorts:** a creator's own Shorts (duration ≤ 180s), played whole.
2. **Condensed clips:** a full-length video (> 180s) turned into one or more
   30–90s "virtual clips". **A clip is not a new video file.** It's a list of
   segments `[{start, end}]` played back-to-back inside the official YouTube
   IFrame player (seekTo / end-time watcher). Nothing is downloaded, cut, or
   re-encoded, so the creator still gets the view and we stay within YouTube's ToS.

## Video sources: legal, official APIs only
- **YouTube:** YouTube Data API v3 with `YOUTUBE_API_KEY`. Resolve a channel's
  uploads playlist, list its items, and fetch `contentDetails.duration` and the full
  `snippet.description`. Classify each video: ≤ 180s → `short`, longer → `long`
  (sent to the condenser). Play everything with the official YouTube IFrame Player API.
- **YouTube without a key (fallback):** the channel RSS feed
  `https://www.youtube.com/feeds/videos.xml?channel_id=<id>` (latest 15 videos). With
  no duration data, play these whole and don't condense them. The UI shows "limited mode".

## Condenser (`src/lib/condense/`): read CLIPPING.md before touching it
- **CLIPPING.md is the design doc** for turning long videos into reels: the `Reel` /
  `ClipStrategy` contract, the v1 algorithm, the roadmap, feedback events and the eval.
- v1 ships **only** the deterministic `heuristic` strategy (no LLM, no network).
  Don't build later roadmap levels unless TODO.md says so.
- `src/lib/condense/types.ts` (the contract) is shared by all strategies. Changing it
  needs a SPEC change. Put new strategies in `src/lib/condense/strategies/`.
- Every strategy output goes through `validate.ts`. Strategies never throw.
- Store `strategy` + `strategyVersion` on every clip. Re-sync skips clips whose stored
  version matches the current one, and `--force` regenerates them.
- `CONDENSE_MAX_VIDEOS_PER_SYNC` (default 20) caps the work per sync.
- `TranscriptProvider` is an interface with a no-op default. Never scrape captions
  and never download audio.

- All network access goes through `src/lib/sources/*`. Tests use fixtures in
  `tests/fixtures/` with `SOURCES_MODE=fixture`. Tests must never hit the network.

## Layout
```
src/app/            routes (/, /creators, /api/*)
src/components/     Feed, VideoCard, Player adapters
src/lib/sources/    youtube.ts, rss.ts, oembed.ts (+ fixture mode)
src/lib/db/         drizzle schema + queries
src/lib/condense/   types.ts, signals.ts, validate.ts, strategies/heuristic.ts
eval/               golden.jsonl (human-labelled, LOCKED), results.tsv
src/lib/feed.ts     ranking/interleaving logic (pure, unit-tested)
scripts/            check.sh, sync.ts
tests/unit/         vitest
tests/acceptance/   playwright: LOCKED after human review
creators.yaml       seed allowlist
```

## Rules
- Never edit `tests/acceptance/`, `tests/fixtures/`, `eval/golden.jsonl`, `scripts/check.sh`, `SPEC.md`, `CLIPPING.md`,
  `program.md`, `program-review.md`,
  or `tests/acceptance.lock` once the lock exists. If one of them looks wrong, write
  the problem in PROGRESS.md under `## Questions for human` and move on.
- One TODO task per commit. Commit message: `T<id>: <summary>`.
- Keep functions small and logic pure where you can (feed ordering, duration parsing).
- No new runtime dependency without a one-line justification in PROGRESS.md.
- Secrets live only in `.env.local` (gitignored). Never print or commit them.
- Mobile first: every UI change must work at 390x844 with touch + keyboard.
