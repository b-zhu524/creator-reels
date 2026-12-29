#!/usr/bin/env bash
# The only judge. Exit 0 = PASS. Agent must not edit this file.
# Usage: ./scripts/check.sh          run the checks
#        ./scripts/check.sh --lock   (HUMAN ONLY) freeze acceptance tests + fixtures + spec
set -euo pipefail
cd "$(dirname "$0")/.."

LOCK=tests/acceptance.lock
LOCKED_PATHS=(tests/acceptance tests/fixtures SPEC.md CLIPPING.md program.md program-review.md scripts/check.sh eval/golden.jsonl)

hash_locked() {
  local existing=()
  for p in "${LOCKED_PATHS[@]}"; do [[ -e "$p" ]] && existing+=("$p"); done
  find "${existing[@]}" -type f -print0 | sort -z | xargs -0 shasum -a 256
}

if [[ "${1:-}" == "--lock" ]]; then
  hash_locked > "$LOCK"
  echo "Locked $(wc -l < "$LOCK") files."
  exit 0
fi

step() { echo; echo "== $1"; }

if [[ -f "$LOCK" ]]; then
  step "Lock integrity"
  if ! diff -q <(hash_locked) "$LOCK" >/dev/null; then
    echo "FAIL: locked files changed (tests/acceptance, fixtures, SPEC.md, check.sh)."
    diff <(hash_locked) "$LOCK" || true
    exit 1
  fi
fi

[[ -f package.json ]] || { echo "No package.json yet (pre-T1)."; exit 1; }

export SOURCES_MODE=fixture
export LLM_MODE=fixture
export CI=1

step "Typecheck";  pnpm -s typecheck
step "Lint";       pnpm -s lint
step "Unit tests"; pnpm -s test --run

if [[ -f "$LOCK" ]]; then
  step "Acceptance tests"
  timeout 600 pnpm -s test:e2e
else
  echo; echo "(acceptance tests not locked yet; skipping. Run --lock after review.)"
fi

echo; echo "PASS"
