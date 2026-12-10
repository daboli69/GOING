# GOING CBB ensemble research

The code that fitted `scripts/data/cbb-model.json`. Data goes in `$CBB_DATA` (default `.cache/cbb-research/`).

1. Download Barttorvik's season files to `$CBB_DATA/raw/skedYYYY.csv` from `https://barttorvik.com/YYYY_super_sked.csv` (one request per season, 10 seconds apart, as the site's robots.txt asks).
2. `node research/cbb/espn-odds.mjs` downloads ESPN scoreboards and archived lines for 2023-24 onward (`$CBB_DATA/espn/`).
3. `python3 -I research/cbb/parse.py`, then `features.py`, then `join.py` build the point-in-time game table.
4. `python3 -I research/cbb/models.py 2025 2026 2027` prints the holdout results; `production.py` writes `cbb-model.json` and reference predictions for checking the JavaScript replay.

Needs numpy, scipy and scikit-learn (fitted with scikit-learn 1.10).
