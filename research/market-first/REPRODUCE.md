# Reproducing the market-first study from raw data alone

Everything here can be rebuilt by anyone from public sources with the scripts in this folder. No GOING data is
needed. Python 3.12 with numpy, scipy, pandas and pdfplumber; the injury-report parser is the NBA lab's
(`nba_lab/injury_reports.py` in daboli69/going-labs; set NBA_LAB to its folder).

1. **Box scores and tip times.** Download hoopR/ESPN player box scores (sportsdataverse-data release
   `espn_nba_player_boxscores`, `player_box_2023.csv` to `player_box_2027.csv`) as `box-YYYY.csv`. Run
   `python3 tips.py box-2027.csv STORE/tips.json` and
   `python3 ../nba-opportunity/build_dataset.py RAW_DIR pg.pkl`.
2. **Official injury reports.** `python3 capture_injury.py STORE 2026-10-21 2026-12-14` stores every 15-minute PDF
   (gzip), its Last-Modified time and the parsed rows. The Last-Modified time is when the report became knowable.
3. **Kalshi ladders.** `python3 capture_kalshi.py STORE STORE/tips.json 2026-10-21 2026-12-14` stores the raw API
   responses: each event's market list and every strike's 1-minute bid/ask candles from tip - 6 hours to tip + 5
   minutes. Kalshi emits a candle only when the quote or a trade changed, so an unchanged quote is carried forward.
4. **Analyses.** `./run_all.sh STORE pg.pkl OUT` runs S1 (`s1_ladder.py`), S2 (`s2_availability.py`) and S3
   (`s3_joint.py`) exactly as pre-registered in PREREG.md (and its amendments, each committed before the analysis it
   affects). Bootstraps use fixed seeds, so results reproduce exactly from the same raw files.
5. **Forward evidence.** On the lab server, `capture_injury.py --now` (every 15 minutes), `capture_kalshi.py
   --from-reports` (hourly, finished games only), `paper_trader.py` (every 5 minutes; logs orders at live quotes
   with the decision time) and `paper_grade.py` (daily) extend the same store. GitHub's commit times date the
   pre-registration; the paper log's decision times are written before the games are played.

Kalshi's API is public and documented for this use; the NBA's injury reports are published for the public. Nothing
is fetched behind a login or around a block, and no sportsbook data is used.
