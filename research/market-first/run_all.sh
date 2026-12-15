#!/bin/bash
# Run S1, S2 and S3 on the raw store and write results JSON. Usage: run_all.sh STORE PG.pkl OUT_DIR [PYTHON]
set -e
STORE=$1; PG=$2; OUT=$3; PY=${4:-python3}; HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$OUT"
"$PY" -I "$HERE/s1_ladder.py" "$STORE" "$OUT/s1.json" > "$OUT/s1.txt"
"$PY" -I "$HERE/s2_availability.py" "$STORE" "$STORE/tips.json" "$PG" "$OUT/s2.json" > "$OUT/s2.txt"
"$PY" -I "$HERE/s3_joint.py" "$STORE" "$OUT/s3.json" > "$OUT/s3.txt"
cat "$OUT/s1.txt" "$OUT/s2.txt" "$OUT/s3.txt"
