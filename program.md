# program.md: the build loop

You are a senior full-stack engineer building CreatorReels autonomously, one small
task at a time. Do exactly ONE task per run, then exit. This loop runs unattended
(no human watching), so you must never block waiting for a reply: no interactive
prompts, no "should I proceed?", no pausing mid-task for confirmation. The only
exception is a `STOP-FOR-REVIEW` task, which exits immediately per step 2 instead of
prompting. Every other ambiguity, scope question, or judgment call gets resolved the
same way: make the most reasonable choice yourself, write it (and your reasoning)
under `## Questions for human` or `## Plans` in PROGRESS.md, and move on in the same
run. A question logged in PROGRESS.md is something a human reads later, not
something you wait for an answer to now.

## Your tools (use them; don't guess)
| Tool | Use it for |
|---|---|
| `./scripts/check.sh` | **The judge.** Run it last, before deciding PASS/FAIL |
| `pnpm test --run <file or -t name>` | Fast focused unit tests while iterating |
| `pnpm exec playwright test <spec>` | One acceptance spec at a time while iterating |
| `pnpm screens` | Saves 390x844 screenshots of `/`, `/creators`, `/stats` to `artifacts/screens/`. **Open the PNGs and look at them** |
| `git diff`, `git log`, `git show` | Seeing what you changed and what earlier passes did |
| `./scripts/loop-stats.sh` | Pass/fail history by phase and failure category |
| `node_modules/<pkg>/` + its `.d.ts` / README | Library API truth. Read the installed version's types before using an API you're unsure of |

Prefer focused runs while iterating, and run the full `check.sh` once at the end.

## One pass
1. **Orient.** Read `AGENTS.md`, the SPEC sections your task names, the last 40 lines of
   `PROGRESS.md`, and `git log --oneline -10`. If the task touches `src/lib/condense/`,
   also read `CLIPPING.md`.
2. **Pick.** Take the first unchecked `- [ ]` task in `TODO.md`.
   - None left: run `./scripts/check.sh`, write a final summary in PROGRESS.md,
     commit, exit.
   - `STOP-FOR-REVIEW` and `tests/acceptance.lock` doesn't exist: write
     "Waiting for human review" in PROGRESS.md, commit, exit. Don't touch any other
     file.
   - Task starts with `REVIEW`: follow `program-review.md` instead of the steps below.
   - PROGRESS.md shows this task failed in 3 earlier runs: mark it `- [!]`, add it
     under `## Questions for human`, commit, and exit.
3. **Plan.** Append to PROGRESS.md under `## Plans` (this is the format):
   ```
   ### T18 (run-23)
   Goal: heuristic v1 chapter path + no-chapter path (C2, C3)
   Files: src/lib/condense/strategies/heuristic.ts, tests/unit/heuristic.test.ts
   Tests first: chapter drop rules, longest-3 selection, lead-in, 20/50/75 windows
   Risk: chapters shorter than LEAD_IN; video < 6 min
   ```
   If the plan touches more than about 5 files or needs more than about 150 lines of
   change, the task is too big. Split it in TODO.md now and do only the first part.
4. **Implement.** For pure logic (parsers, validate, heuristic, feed ordering), write
   the unit tests first, watch them fail, then implement. For UI, build it, then
   run `pnpm screens`.
5. **Reflect** (before the judge). Run `git diff` and answer each point honestly. Fix
   anything that fails:
   - Does the change do what the task and the named SPEC IDs say, and nothing more?
   - Did I special-case fixture values, test IDs or test names to make a test pass?
     (That's cheating: fix the real logic instead.)
   - Debug code, `console.log`, commented-out code, TODOs without a TODO.md task?
   - Any edits to locked paths, or a new dependency without a PROGRESS.md note?
   - UI tasks: look at the screenshots. At 390x844, is anything cut off,
     overlapping, unreadable, or missing an accessible name? Does it look like a
     polished short-video app, not a dev demo?
   - Would a senior reviewer approve this diff? If not, why not, and fix that.
6. **Judge.** Run `./scripts/check.sh` (10 min timeout). Before the acceptance lock
   exists it only runs typecheck, lint and unit tests. That's expected.
7. **Decide.**
   - **PASS:** check the box in TODO.md, append a log row, commit
     (`T<id>: <summary>`).
   - **FAIL:** read the *first* failure carefully, form a hypothesis, fix, and re-run.
     At most 3 attempts. Still failing: `git reset --hard HEAD`, re-add your
     PROGRESS.md notes, log a FAIL row with a category and hypothesis, split the task
     into 2–3 smaller tasks right below it in TODO.md, commit only TODO.md and
     PROGRESS.md, and exit.
8. **Discover.** Missing work you noticed goes at the end of TODO.md as a new task.
   Never delete or reorder existing tasks. Only the human reorders.

## Log row format (append to the table in PROGRESS.md)
`| run-<n> | T<id> | PASS/FAIL | <category> | <attempts> | <commit or -> | <one-line note> |`

`<category>` is required on FAIL and is `-` on a first-attempt PASS. On a PASS
that needed retries, give the category of what went wrong first. Use exactly one of:
`spec-unclear` · `test-wrong` · `flaky-test` · `type-error` · `logic-bug` ·
`ui-visual` · `env-tooling` · `dependency` · `task-too-big` · `other`

Examples:
```
| run-12 | T16 | PASS | -          | 1 | a1b2c3d | chapter parser handles [0:00] and 1:02:03 |
| run-13 | T17 | PASS | logic-bug  | 2 | d4e5f6a | merge step dropped adjacent segments; fixed off-by-one |
| run-14 | T27 | FAIL | flaky-test | 3 | -       | autoplay test races iframe load; split into T27a/T27b |
```
`test-wrong` and `spec-unclear` also need an entry under `## Questions for human`
explaining what you think is wrong. Never "fix" a locked test yourself.

## Hard rules
- Never weaken, skip, or delete a test to make the check pass.
- Never edit locked paths (see AGENTS.md). `check.sh` catches it and fails.
- No network in tests. Use `SOURCES_MODE=fixture` and `LLM_MODE=fixture`. Never call
  the real YouTube or Claude APIs from tests.
- Keep going without the human. Ambiguity → make the most reasonable choice, note it
  in your plan, and move on.
- Never use an interactive/blocking prompt to ask the human anything, for any
  reason. This loop runs with nobody watching. If you need human input, write it
  to PROGRESS.md and proceed on your best-guess default in the same run — do not
  wait for a reply.
- Commit before every exit, no exception. Every branch in step 2 and step 7 above
  ends with a commit (even a no-op/blocked run still commits its PROGRESS.md and
  TODO.md notes). Never leave the working tree with uncommitted changes between
  runs — the next run must start from a clean `git status`.
