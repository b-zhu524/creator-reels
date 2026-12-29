#!/usr/bin/env bash
# Error analysis for the build loop: summarises the Log table in PROGRESS.md.
# Columns: | Run | Task | Result | Category | Attempts | Commit | Note |
set -euo pipefail
cd "$(dirname "$0")/.."
awk -F'|' '
  /^\| run-/ {
    task=$3; res=$4; cat=$5; att=$6
    gsub(/ /,"",task); gsub(/ /,"",res); gsub(/ /,"",cat); gsub(/ /,"",att)
    runs++; if (res=="PASS") pass++; else fail++
    if (res=="PASS" && att=="1") first++
    if (cat!="-" && cat!="") cats[cat]++
    tries[task]++
  }
  END {
    if (!runs) { print "No runs logged yet."; exit }
    printf "Runs: %d   PASS: %d   FAIL: %d   first-try PASS: %d (%.0f%%)\n", runs, pass, fail, first, 100*first/runs
    print "\nProblems by category (where to improve the loop):"
    for (c in cats) printf "  %-14s %d\n", c, cats[c]
    print "\nTasks needing >1 run:"
    for (t in tries) if (tries[t]>1) printf "  %-8s %d runs\n", t, tries[t]
  }' PROGRESS.md
