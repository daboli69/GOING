# Jackpot entry construction study

Report: `REPORT.md`. Forward tests: `PREREG.md`. Scripts run from a working folder:

1. `slim.py` writes `legs.jsonl`, the graded legs from the tracker branch (`git fetch origin tracker` first).
2. Snapshots of Fanatics' board and Kalshi's ladders at the same minute go in `snapN/snap.json`.
3. `bands.py`, `midcal.py`: calibration of Kalshi and DraftKings prices on graded legs.
4. `margin.py snapN/snap.json`: each book against tight Kalshi quotes, by price band.
5. `cohit.py`: same-game pairs, joint hits against prices.
6. `slim2.py`, `matchup.py`: matchup and form signals against the price.
7. `backtest.py fanatics|draftkings`, `board_rules.py`: construction rules compared.

Saved results: `fanatics-vs-kalshi-2026-12-16.json`, `cohit.json`, `backtest-modeled-fanatics.json`,
`fanatics-board-rules-2026-12-16.json`.
