# Pre-registration: Kalshi NFL touchdown scorer markets

Written 2026-12-11 before any outcome (settlement result, final score, box score, TD scorer) was downloaded or
looked at for analysis. Looked at before writing: Kalshi series and market metadata (tickers, titles, open and close
times, volume; the metadata fetch stores no result fields), and the schema and row counts of GOING's tracker files. Two
outcome fields were glimpsed by accident while checking file schemas (one pick row showing 'lost', and a first-game
row with a TD list); no analysis used them.

## Data

- Kalshi series with settled markets closing 2026-09-01 to 2026-12-11: KXNFLTD (ladder: suffix -1 is "1+ touchdowns" =
  anytime TD, -2 is "2+", -3 is "3+"; 6,740 markets, 135 games, earliest kickoff 2026-10-04) and KXNFLFIRSTTD (3,592
  markets, 135 games). KXNFLANYTD and KXNFL2TD have zero settled markets, so they are untestable (reported as such).
  "2+ TD" is taken from KXNFLTD suffix -2.
- 1-minute Kalshi candlesticks (bid and ask closes) from 3 hours before kickoff to kickoff for every -1, -2 and
  first-TD market.
- Outcomes: Kalshi settlement result per market (the market's own `result` field).
- GOING: tracker td-board-2026-11/12.json (live pregame snapshots, columns: id, name, team, position, anytime model
  prob, first model prob, expected TDs), td-board-backtest.json (replayed earlier weeks), and picks-2026-11/12.json rows
  with sport nfl, kind prop, market Anytime TD or First TD (all provider Kalshi, side Over = buy YES, 1,206 rows).
  Nothing is scraped; no sportsbook data is used.

## Definitions

- Fee per contract = ceil(0.07 * P * (1 - P) * 100) / 100. Buy at the ask. Buying NO costs 1 - bid.
- T60 quote: the last two-sided quote (0 < bid < ask < 1) at or before kickoff minus 60 minutes. Close quote: the last
  two-sided quote at or before kickoff minus 1 minute. Kickoff = the market's occurrence_datetime. Markets with no
  two-sided quote by the stated time are dropped (counted).
- Close probability ("de-vigged close") = (bid + ask) / 2 of the close quote. Each Kalshi market is a single binary,
  so the mid removes the spread. Sensitivity only: first-TD mids proportionally normalized to sum to 1 within a game.
- Net CLV (points) = 100 * (close prob - (entry ask + fee)) for a YES buy; for a NO buy, 100 * ((1 - close prob) -
  (1 - entry bid + fee on the NO price)). Entry = the stated rule's time.
- Positions come from GOING's board (QB, RB, WR, TE); players not on the board are "unknown" and excluded from
  position splits only.
- Results check: log loss against settlement, ROI = mean(win - cost)/mean(cost) at the same entry.
- Cluster = game. Intervals: game-clustered bootstrap, 5,000 resamples, seed 7, percentile 95%. p-values: bootstrap
  one-sided (share of resampled means at or below zero) for net CLV rules; two-sided for slope and loss tests.

## Hypotheses, bet rules and metrics (all fixed now)

Test list (each reported, including failures; p-values go to the BH correction):

- T1 (a) favorite-longshot, anytime (-1): logistic regression of outcome on logit(T60 mid), per position and pooled.
  Statement: slope < 1 means longshots are overpriced. Metric: slope with game-clustered bootstrap CI; p two-sided
  against slope = 1. Also report the calibration table (bins of mid: 0-5, 5-10, 10-20, 20-30, 30-45, 45+ %), and the
  mean ask minus mean mid (round-trip spread) and sum of mids vs realized TD count per game (the overround analogue
  for a one-sided ladder).
- T2 (a) longshot NO rule: buy NO on every anytime market with T60 mid <= 0.12, entering at 1 - bid at T60. Metric
  net CLV vs close mid, and ROI. No fitting.
- T3 (a) favorite YES rule: buy YES on every anytime market with T60 mid >= 0.40 at the T60 ask. Same metrics.
- T4 (a) first-TD field overround: per game, sum of T60 mids across listed players minus 1 (descriptive; no p).
  Also first-TD calibration slope by position (descriptive, p reported, T4b).
- T5 (b) GOING Anytime TD picks: entry = pick's quoted price (odds converted to probability = ask), fee added; close =
  close mid. Metric net CLV; sensitivity entry = candle ask at the capture minute. n games and bets reported.
- T6 (b) GOING First TD picks: same.
- T7 (c) model information, primary sample = live pregame snapshots only (td-board-2026-11/12, graded games with
  Kalshi markets). For each player with a T60 anytime quote, features: m = logit(T60 mid), d = logit(model anytime) -
  logit(T60 mid). Fit y ~ offset(m) + b*d (logistic, no intercept, ridge penalty 1.0 on b) walk-forward by NFL week:
  test week w uses training weeks <= w-2 (one-week gap), with at least 2 training weeks (live weeks are 10-14 only,
  so test weeks 12-14; if fewer than 40 test games the test is reported as underpowered). Metric: log loss of adjusted
  forecast minus log loss of market mid (negative = model adds information) with game-clustered bootstrap CI and p
  (two-sided on difference).
- T8 (c) model bets, same walk-forward: buy YES at the T60 ask when adjusted prob >= ask + fee + 0.02. Metric net CLV
  vs close, ROI.
- T9 and T10 (c) the same as T7 and T8 on the larger sample including td-board-backtest.json games (earlier weeks
  replayed; flagged as possibly look-ahead because the backtest replay may use season-level rates; not used for any
  pass decision). Walk-forward training weeks <= w-2.
- T11 (d) first-vs-anytime consistency. For a game with anytime T60 mids a_i (both teams), intensity q_i = -ln(1 - a_i),
  Q = sum q_i, implied first-TD probability f_i = (q_i / Q) * (1 - exp(-Q)) (competing-risk form; team share is
  carried by the a_i of the team's players). Only players with both an anytime and a first-TD quote at T60. Compare to
  the first-TD T60 mid. Gap g_i = f_i*k - first mid, where k is a scalar calibration (mean outcome / mean f_i) fitted
  on training weeks <= w-2 (walk-forward, same scheme; at least 2 training weeks). First test week = week 7 (earliest
  weeks used for training). Rule D-long: buy first-TD YES at the T60 ask when f_i*k >= ask + fee + 0.005. Rule D-short:
  buy first-TD NO at 1 - bid when (1 - f_i*k) >= (1 - bid) + fee + 0.005. Metric net CLV vs first-TD close mid, ROI.
  Additional descriptive: correlation of log(f_i/first mid) with outcome. Reported as T11 (long) and T12 (short).
- Descriptive only (no p): 2+ TD (-2) calibration, ratio of 2+ mid to a Poisson-implied value from the anytime mid.

Number of formal tests: T1 (5 position/pooled slopes), T2, T3, T5, T6, T7, T8, T9, T10, T11, T12 (about 16).
Any additional exploratory run will be listed as non-preregistered with its p-value.

## Pass bar

A betting rule (T2, T3, T5, T6, T8, T10, T11, T12) passes only if net CLV > 0 with the clustered bootstrap 95%
interval lower bound above zero AND ROI is not negative (result check does not contradict). Information tests (T7,
T9) pass if the log-loss difference is negative with the interval below zero. Nothing is claimed beyond what BH
across all agents supports.

## Power

Per-game cluster. Required games n = (z_{1-a/2} + z_{0.8})^2 * s_g^2 / delta^2 with a = 0.05/16 (Bonferroni across this
family) and delta the edge sought. Prior planning values (replaced by measured s_g in the report): per-bet CLV sd of
about 4 points (TD prices move several points near kickoff), 8 to 40 bets per game for market-wide rules, 1 to 3 for
GOING picks. For delta = 1 point and 8 bets per game with intra-game correlation 0.2, s_g is about 2.3 points, so
n is about (3.55+0.84)^2 * 5.3 / 1 = 100 games. A 2-point edge needs about 25 games. The live GOING sample (about 71
games, 1,206 picks) can detect roughly a 1.5-point net CLV shift for market-wide rules and about 3 points for picks
alone; weekly-model-information tests (T7, T9) with log-loss differences of 0.001 to 0.003 per player need
thousands of players and are expected to be underpowered. The report restates all this with measured values.
