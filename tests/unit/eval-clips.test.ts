import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

const SCRIPT = resolve("scripts/eval-clips.ts");
const SAMPLE = resolve("eval/golden.sample.jsonl");
const HEADER = "strategy\tversion\tscore\tcommit";

// The command works on the current folder, so each test runs it in a small repository of its own.
let repo: string;

function git(...args: string[]): string {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
  return execFileSync("git", [...identity, ...args], { cwd: repo, encoding: "utf8" }).trim();
}

function evalClips(...args: string[]) {
  return spawnSync(process.execPath, ["--experimental-strip-types", SCRIPT, ...args], {
    cwd: repo,
    encoding: "utf8",
  });
}

const golden = () => join(repo, "eval/golden.jsonl");
const results = () => join(repo, "eval/results.tsv");

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "eval-clips-"));
  mkdirSync(join(repo, "eval"));
  copyFileSync(SAMPLE, golden());
  git("init", "--quiet");
  git("add", ".");
  git("-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Add golden set");
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

test("prints the numbers and appends a row for every run", () => {
  const { status, stdout } = evalClips("--strategy", "heuristic");
  expect(status).toBe(0);
  expect(stdout).toContain("heuristic v1 on 3 videos");
  expect(stdout).toMatch(/hit rate +57\.1%/);
  expect(stdout).toMatch(/coverage +50\.0%/);
  expect(stdout).toMatch(/boundary error +25\.9s/);
  expect(stdout).toMatch(/score +0\.549/);

  // The results file itself is a change that isn't committed, and doesn't count as one.
  expect(evalClips("--strategy", "heuristic").status).toBe(0);
  const row = `heuristic\t1\t0.549\t${git("rev-parse", "--short", "HEAD")}`;
  expect(readFileSync(results(), "utf8")).toBe(`${HEADER}\n${row}\n${row}\n`);
});

test("marks the commit if the code has changes that aren't in it", () => {
  mkdirSync(join(repo, "src"));
  writeFileSync(join(repo, "src/new-strategy.ts"), "");
  expect(evalClips("--strategy", "heuristic").status).toBe(0);
  expect(readFileSync(results(), "utf8")).toContain(`${git("rev-parse", "--short", "HEAD")}-dirty\n`);
});

test.each([
  ["an unknown strategy", ["--strategy", "nope"], 'Unknown strategy "nope". Available: heuristic'],
  ["no strategy", [], "Name a strategy with --strategy. Available: heuristic"],
])("refuses %s, and records nothing", (_, args, message) => {
  const { status, stderr } = evalClips(...args);
  expect(status).toBe(1);
  expect(stderr).toContain(message);
  expect(existsSync(results())).toBe(false);
});

test("explains that the golden set has to be made first, and records nothing", () => {
  rmSync(golden());
  const { status, stderr } = evalClips("--strategy", "heuristic");
  expect(status).toBe(1);
  expect(stderr).toContain("eval/golden.jsonl doesn't exist yet");
  expect(existsSync(results())).toBe(false);
});

test("names the line of a mistake in the golden set, and records nothing", () => {
  writeFileSync(golden(), "{}\n");
  const { status, stderr } = evalClips("--strategy", "heuristic");
  expect(status).toBe(1);
  expect(stderr).toContain("Golden set, line 1: videoId is missing");
  expect(existsSync(results())).toBe(false);
});
