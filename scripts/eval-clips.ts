// `pnpm eval:clips --strategy <name>`: scores a clip strategy against the golden set (CLIPPING.md §5)
// and adds the score to eval/results.tsv.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { evaluate, parseGolden } from "../src/lib/condense/eval.ts";
import { findStrategy, strategyNames } from "../src/lib/condense/strategies/index.ts";
import type { ClipStrategy } from "../src/lib/condense/types.ts";

const GOLDEN_FILE = "eval/golden.jsonl";
const RESULTS_FILE = "eval/results.tsv";
const RESULTS_HEADER = "strategy\tversion\tscore\tcommit\n";

function readStrategy(): ClipStrategy {
  const { strategy: name } = parseArgs({ options: { strategy: { type: "string" } } }).values;
  const available = `Available: ${strategyNames.join(", ")}`;
  if (!name) throw new Error(`Name a strategy with --strategy. ${available}`);
  const strategy = findStrategy(name);
  if (!strategy) throw new Error(`Unknown strategy "${name}". ${available}`);
  return strategy;
}

function readGolden() {
  if (!existsSync(GOLDEN_FILE)) {
    throw new Error(
      `${GOLDEN_FILE} doesn't exist yet. Label some videos first: see CLIPPING.md §5 for the format, ` +
        "and eval/golden.sample.jsonl for an example.",
    );
  }
  return parseGolden(readFileSync(GOLDEN_FILE, "utf8"));
}

/** The current commit, marked if the code or the golden set has changes that aren't in it. */
function currentCommit(): string {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const changes = git("status", "--porcelain", "--", "src", GOLDEN_FILE);
  return git("rev-parse", "--short", "HEAD") + (changes ? "-dirty" : "");
}

function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

function readInputs() {
  try {
    return { strategy: readStrategy(), videos: readGolden(), commit: currentCommit() };
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const { strategy, videos, commit } = readInputs();
// Not caught, so that a bug in a strategy shows where it is.
const { hitRate, coverage, boundaryErrorSec, score } = await evaluate(strategy, videos);

console.log(`${strategy.name} v${strategy.version} on ${videos.length} videos (${commit})`);
console.log(`hit rate        ${percent(hitRate)}`);
console.log(`coverage        ${percent(coverage)}`);
console.log(`boundary error  ${boundaryErrorSec.toFixed(1)}s`);
console.log(`score           ${score.toFixed(3)}`);

const row = [strategy.name, strategy.version, score.toFixed(3), commit].join("\t");
appendFileSync(RESULTS_FILE, `${existsSync(RESULTS_FILE) ? "" : RESULTS_HEADER}${row}\n`);
