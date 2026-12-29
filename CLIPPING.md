# CLIPPING.md: how full videos become clips

Choosing the right moments is the hard, open-ended part of this product. So the
design is:
**ship a dumb, predictable algorithm now, behind an interface that a much smarter one can
replace later without changing the database, the player, or the feed.**

---

## 1. The contract (stable from day one)

Everything downstream (DB, feed, player) only ever sees a `Reel`:

```ts
// src/lib/condense/types.ts: changing this is a SPEC change, not a refactor
type Segment = {
  start: number;          // seconds, inclusive
  end: number;            // seconds, exclusive
  role?: "hook" | "setup" | "point" | "payoff" | "context"; // v1: always undefined
  caption?: string;       // optional on-screen text for this segment; v1: undefined
};

type Reel = {
  title: string;
  hook?: string;          // one-liner shown on the card
  segments: Segment[];    // played in array order (NOT necessarily time order)
  strategy: string;       // e.g. "heuristic"
  strategyVersion: number;
  confidence?: number;    // 0..1, strategy's own estimate; v1: undefined
};

interface ClipStrategy {
  name: string;
  version: number;
  // Pure apart from injected providers. Must never throw: return [] on failure.
  generate(input: VideoSignals, opts: { maxReels: number }): Promise<Reel[]>;
}

type VideoSignals = {
  videoId: string;
  title: string;
  description: string;
  durationSec: number;
  chapters: { start: number; title: string }[];   // parsed from description
  transcript?: { start: number; end: number; text: string }[]; // v1: always undefined
};
```

Why these fields exist now even though v1 ignores them:
- `segments` is an **ordered list**, so a later "cohesive reel" can put a payoff from
  minute 40 right after a hook from minute 2.
- `role` and `caption` let a future storyteller label segments and overlay text. The
  player already knows how to render `caption` if present (cheap to add now).
- `strategy` + `strategyVersion` are stored on every clip, so you can A/B strategies,
  regenerate only the old ones, and compare feedback per strategy.

Every strategy's output passes through `validate.ts`, which turns it into the final
`Reel` (clamping, merging, length limits). New strategies get those guarantees free.

---

## 2. v1: the simple algorithm (`strategies/heuristic.ts`, version 1)

Deterministic, no API key, no network. Same input gives the same output.

**Constants:** `CLIP_LEN = 45s`, `MAX_REELS = 3`, `LEAD_IN = 8s`.

**A. The video has ≥ 2 chapters** (most edited long-form videos do):
1. Give every chapter an end (the next chapter's start, or the video end) and a length.
2. Drop chapters whose title matches (case-insensitive)
   `intro|outro|sponsor|ad\b|advert|subscribe|patreon|merch|credits|end ?screen|housekeeping`.
   Also drop chapters shorter than 20s.
3. Pick the `MAX_REELS` **longest** remaining chapters. Ties go to the earlier chapter.
   (Long chapters usually hold the core content; short ones are transitions.)
4. For each picked chapter, make one reel with one segment:
   start = `chapter.start + min(LEAD_IN, 10% of chapter length)` (skips the "so, next…" ramp-up),
   end = `min(start + CLIP_LEN, chapter end)`.
   The reel title is the chapter title.
5. Return the reels in video-time order.

**B. No usable chapters:**
- Duration < 6 min: one reel, a 45s window starting at 20% of the video.
- Otherwise: three reels, 45s windows starting at 20%, 50% and 75% of the duration.
  Titles are `"<video title> · part 1/2/3"`.

**Known weaknesses (accepted for v1):** clips can start or end mid-sentence, can't tell
a great chapter from a dull one, and the no-chapter fallback is basically random.
That's fine: the job of v1 is to make the whole pipeline real and to **start collecting
feedback data** (section 4).

---

## 3. Roadmap: from v1 to cohesive reels

Each level is a new `ClipStrategy` (plus maybe a new signal provider). It's chosen per
creator or globally with `CLIP_STRATEGY=<name>`. No changes to the DB or player are
needed, except where noted.

| Level | Strategy | Adds | Output shape |
|---|---|---|---|
| **L1 (now)** | `heuristic` | chapters, position rules | 1 segment per reel |
| **L2** | `llm-metadata` | Claude reads title, description and chapters and picks the most self-contained, interesting chapters plus a hook line | 1 segment, with title + hook |
| **L3** | `llm-transcript` | a transcript provider; Claude picks exact moments; segment edges snap to sentence boundaries | 1–2 tight segments |
| **L4** | `storyteller` | Claude plans a **narrative** (hook → setup → payoff) from several moments across the video; fills `role` and `caption` | 3–6 segments in story order, 45–90s total |
| **L5** | `learned` | ranks candidate reels with real feedback (watch-through, skips, rewatches); per-creator tuning | any of the above, ranked |

**Notes for later levels:**
- **L3 transcripts are the blocker.** YouTube's official captions download only works
  for the channel owner (OAuth). Allowed routes: a creator who connects their own
  channel, or a transcript source you confirm is permitted. **Do not** scrape caption
  endpoints or download audio for speech-to-text. That breaks YouTube's terms and
  can get the API key banned. The `TranscriptProvider` interface exists now (a no-op) so
  this can be dropped in later.
- **L4 needs two small player features:** smooth cuts between non-adjacent segments
  (the segment player already handles jumps), and a caption overlay per segment. Pre-roll
  the next segment with `seekTo` while the current one finishes, so cuts feel instant.
- **L4 prompt shape:** first ask for 8–12 candidate moments (timestamped, with a reason),
  then a second call that arranges 3–6 of them into a story and writes captions. Two
  small calls are easier to debug and evaluate than one big one.
- **Cross-video reels** (one reel from several videos by the same creator) work with the
  same `Reel` type if `Segment` gains an optional `videoId`. Add it only when needed.

---

## 4. Feedback collection: build it in v1

You can't improve what you don't measure. Log these **from day one** in a `clip_events`
table (`clipId, strategy, strategyVersion, event, valueSec, at`):

- `impression`: the clip became the visible card
- `watch`: seconds of clip time watched before swiping away
- `complete`: reached the end of the last segment
- `loop`: watched again after completion
- `skip_fast`: swiped away within 2s
- `open_full`: tapped "Watch full video" (a strong signal the clip found something good)
- `thumb_up` / `thumb_down`: optional small buttons on clip cards

Derived metrics per strategy: **completion rate**, **mean watch fraction**,
**fast-skip rate**, **open-full rate**. A tiny `/stats` page shows these per
strategy and version. That's how you'll know if L2 actually beats L1.

---

## 5. Offline eval: the Karpathy loop for the algorithm itself

Feedback needs real users and time. For fast iteration, build a **golden set**:

- `eval/golden.jsonl`: about 20–30 real videos from your creators. For each one, **you**
  mark 2–5 "good moment" ranges (`{videoId, durationSec, chapters, good:[{start,end,note}]}`).
  That takes about 1–2 hours of your time, once. The coding loop only builds the harness,
  never the labels.
- `pnpm eval:clips --strategy heuristic` runs a strategy over the golden set
  (signals come from cached fixtures, so no network) and prints:
  - **hit rate**: the share of generated reels whose segments overlap a good moment by at least 50%
  - **coverage**: the share of good moments hit by at least one reel
  - **boundary error**: mean distance between segment edges and good-moment edges
  - a single **score** = 0.5·hit + 0.3·coverage + 0.2·(1 − normalized boundary error)
- Results are appended to `eval/results.tsv` (strategy, version, score, commit).

Later, improving the clipper becomes its own autoresearch-style loop
(`program-clips.md`): the agent may edit only `src/lib/condense/strategies/*`, runs
`pnpm eval:clips`, and keeps a change only if the score improves. The golden set is
locked, like the acceptance tests. Watch for overfitting: hold out 30% of the golden
set and report it separately, and add new videos to it over time.
