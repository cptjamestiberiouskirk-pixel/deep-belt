#!/usr/bin/env bash
# Q80, temporary: never merged. Plays the Skiff case one run at a time, retries off, until 5 runs
# have 3 or more reversals or 60 runs are done. Every run's whole recording is printed to the log
# as gzip + base64 (lines "Q80DATA <run> <part> <text>"), and every run's outcome is one line.
set -uo pipefail
MAX=${Q80_MAX:-60}; WANT=${Q80_WANT:-5}; DIR=${Q80_DIR:?}; HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$DIR"
over=0; files=()
for ((n = 1; n <= MAX; n++)); do
  id=$(printf '%02d' "$n"); f="$DIR/run-$id.json"; files+=("$f")
  Q80_OUT="$f" env -u CI PW_REUSE_SERVER=1 npx playwright test tests/tmp-q80-skiff.spec.ts --workers=1 --retries=0 > "$DIR/run-$id.log" 2>&1
  code=$?
  [ "$code" = 0 ] || { echo "Q80RUN $id playwright exit $code, its output:"; cat "$DIR/run-$id.log"; }
  if [ -s "$f" ]; then gzip -9c "$f" | base64 -w 4000 | awk -v id="$id" '{print "Q80DATA", id, NR, $0}'; fi
  echo "Q80RUN $id exit=$code $(node "$HERE/summarize.mjs" "$f" | head -1)"
  c=$(node -e 'try{const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).phases.flee.reversals.length;console.log(r>2?1:0)}catch{console.log(0)}' "$f")
  over=$((over + c))
  echo "Q80COUNT runs=$n over2=$over"
  [ "$over" -ge "$WANT" ] && break
done
echo "Q80TOTAL"; node "$HERE/summarize.mjs" "${files[@]}"
