#!/usr/bin/env bash
# Runs the build loop: one fresh agent per task, numbered runs, one log per run.
# Usage: ./scripts/loop.sh [max_runs]   (default 80)
# Override the model per invocation: LOOP_MODEL=... LOOP_EFFORT=... ./scripts/loop.sh
set -uo pipefail
cd "$(dirname "$0")/.."
MAX=${1:-80}; mkdir -p logs
MODEL=${LOOP_MODEL:-claude-opus-5-6}; EFFORT=${LOOP_EFFORT:-medium}
i=$(( $(ls logs/run-*.log 2>/dev/null | wc -l) + 1 ))
end=$(( i + MAX ))
while grep -qE '^- \[ \] (T|F|REVIEW)' TODO.md && (( i < end )); do
  if grep -q "Waiting for human review" PROGRESS.md && [[ ! -f tests/acceptance.lock ]]; then
    echo "Paused at STOP-FOR-REVIEW. Review tests, run ./scripts/check.sh --lock, then restart."; exit 0
  fi
  next=$(grep -m1 -E '^- \[ \] (T|F|REVIEW)' TODO.md | cut -c7-70)
  if [[ "$next" == "${prev1:-}" && "$next" == "${prev2:-}" ]]; then
    echo "Stopped: the same task was picked 3 runs in a row. Check the last logs/run-*.log and PROGRESS.md."; exit 1
  fi
  prev2=${prev1:-}; prev1=$next
  echo "== run-$i  $(date '+%H:%M')  next: $next"
  claude -p "Follow program.md for exactly one task. This is run-$i: use 'run-$i' in your PROGRESS.md plan and log row." \
    --model "$MODEL" --effort "$EFFORT" --permission-mode acceptEdits > "logs/run-$i.log" 2>&1 || { echo "run-$i errored; see logs/run-$i.log"; exit 1; }
  i=$((i+1))
done
echo "Loop finished."; ./scripts/loop-stats.sh
