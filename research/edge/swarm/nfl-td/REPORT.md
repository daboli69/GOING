# Kalshi NFL touchdown scorer markets: report

## Short answer

No edge. Kalshi's anytime-TD and first-TD prices are well calibrated and internally consistent, GOING's TD picks lose to
the close after spread and fee (anytime picks about -2.0 points net CLV, ROI -12%), and GOING's TD model adds nothing
to the de-vigged market (it is worse than the market on its own). The first-TD price is almost exactly what the
anytime prices imply, so there is no tradable inconsistency. KXNFLANYTD and KXNFL2TD have no settled markets in the
window (the live anytime and 2+ ladders are in KXNFLTD, suffixes -1 and -2). Pre-registration: `PREREG.md`, written
before any settlement or box score was downloaded. Nothing deserves a forward test beyond a free monitor (below).

## Data window and counts

- Kalshi settled markets with kickoff 2026-10-04 to 2026-12-10: 135 games. Candidate markets: KXNFLTD -1 (anytime)
  3,031, KXNFLTD -2 (2+) 2,316, KXNFLFIRSTTD 3,406 after dropping 420 that settled "scalar" (void or no result) and 1,355
  with no two-sided quote at T60 or at the close. Analysis sets: 2,981 anytime, 2,733 first-TD markets with both quotes.
- Kickoff = GOING's board tip (Kalshi's occurrence_datetime is about 3 hours after kickoff and was not used; a first
  candle pull keyed on it was discarded and redone). 1-minute candles, 3 hours before kickoff.
- GOING board: 71 live pregame snapshots (weeks 10-14) and 162 backtest replays (weeks 3-14). Picks: 1,206 Kalshi
  rows (936 Anytime TD, 270 First TD, all Over = buy YES); 926 map to a settled Kalshi market with a close quote
  (726 anytime in 56 games, 200 first-TD in 55 games). Median capture 21 minutes before kickoff.
- Costs: Kalshi taker fee ceil(0.07 P (1-P) 100)/100, buy at the ask (NO at 1 - bid), close = mid of the last
  two-sided quote at kickoff. Mean anytime round-trip spread at T60 is 1.10 points; first-TD 1.13 points.

## (a) Overround and favorite-longshot

Anytime (T60 mids, ladder -1): sum of mids per game is 4.10 against 3.96 listed players who scored, mean mid 0.203
against realized 0.200. So there is no overround beyond the 1.1-point spread. First-TD field (about 20 listed players
per game): sum of mids 0.972, sum of asks 1.086, sum of bids 0.857 (the listed field misses the long tail, so mids sit
a bit below 1; the spread, not a hidden vig, is the cost).

Calibration slope (logit outcome on logit mid; 1 = calibrated, below 1 means longshots overpriced), game-clustered
bootstrap, 1,000 resamples (T1 used fewer resamples than the 5,000 in PREREG, noted):

| Position | n | slope | 95% interval | p |
|---|---|---|---|---|
| QB | 244 | 0.67 | 0.20 to 1.18 | 0.19 |
| RB | 617 | 1.24 | 1.03 to 1.53 | 0.056 |
| WR | 992 | 0.90 | 0.70 to 1.14 | 0.37 |
| TE | 606 | 1.12 | 0.77 to 1.53 | 0.54 |
| Pooled | 2,981 | 1.08 | 0.95 to 1.20 | 0.23 |

Bins of mid (pooled): 0-5% priced 3.9 realized 3.5; 5-10%: 7.3 vs 6.7; 10-20%: 14.2 vs 12.9; 20-30%: 24.6 vs 22.6; 30-45%:
36.3 vs 38.4; 45%+: 54.8 vs 57.1. A mild longshot overpricing of about 1 point in the 0-30% range, within the noise
and smaller than the spread. First-TD slopes: pooled 1.13 (0.88 to 1.39), WR 1.52 (1.01 to 2.13), RB 1.24, TE 0.37,
QB 0.54 (descriptive T4b, all p above 0.07). 2+ TD: pooled mean mid 5.1% vs Poisson-implied 5.3% vs realized 4.6%
(n 1,630); QB and WR 2+ realized below mid, RB above, all small samples.

Rules, no fitting, fixed bands:
- T2 buy NO on anytime mid <= 0.12: net CLV -1.59 (95% -1.63 to -1.54), p = 1.00, n 1,189 bets in 135 games, ROI
  -0.75% (-2.5% to +0.8%). The edge over the mid is real but the spread and the fee on a 94-cent NO ticket eat it.
- T3 buy YES on mid >= 0.40: net CLV -2.44 (-2.52 to -2.35), p = 1.00, n 275 in 127 games, ROI -4.6% (-15% to +6%).
Both halves of the window agree (descriptive, not tested).

## (b) GOING TD picks versus the close

- T5 Anytime TD picks: net CLV -2.02 (-2.07 to -1.96), p = 1.00, 726 picks, 56 games; gross CLV -0.44; ROI -12.1%
  (-22.8% to -1.3%), hit 22.3%. Entry at capture candle ask instead of quoted odds: -2.04. By position: QB -1.69, RB
  -2.30, WR -2.01, TE -1.89.
- T6 First TD picks: net CLV -1.52 (-1.59 to -1.46), p = 1.00, 200 picks, 55 games; gross -0.48; ROI -6.3% (-47% to +33%).
The pick odds average 2.4 points below the candle ask at the capture minute (absolute gap 6 points, quotes in these
markets are thin), but the choice does not change the result. Same pattern as the earlier study: about -2 points per
contract.

## (c) Does the model add information?

Raw model: mean anytime probability 0.185 versus market 0.203 and realized 0.200. Without fitting it is worse than the
market in log loss (non-preregistered): live test rows +0.005 (-0.013 to +0.025), live plus backtest +0.0152 (+0.007
to +0.023), p = 0.0004 (backtest replay may look ahead, and it is still worse).

Walk-forward (test week w uses training weeks <= w-2, at least 2 training weeks, ridge 1.0 on the model-minus-market
logit gap):
- T7 live snapshots: log loss adjusted minus market -0.00031 (-0.00082 to +0.00010), p = 0.17, 15 test games (272
  players; only weeks 12-14 had two training weeks). No bets cleared the threshold, so T8 is empty.
- T9 live plus backtest: +0.00031 (-0.00048 to +0.00109), p = 0.45, 101 games, mean fitted weight on the model gap -0.075
  (the fit mostly learns to ignore it). T10 model bets: 21 bets, 9 games, net CLV -2.43, p = 1.00 (ROI +37% on 21
  bets is noise: interval +11% to +60% but from 9 games and a CLV that is negative).
Verdict: no information beyond the market. The live test cannot detect small gains (15 games).

## (d) First-TD versus anytime consistency

Implied first TD = (q_i / Q)(1 - e^-Q), q = -ln(1 - anytime mid), Q the game sum; scaled by k fitted walk-forward
(k between 0.97 and 1.05). Over 2,256 player pairs mean implied 5.19%, first-TD mid 5.27%, realized 5.36%; correlation
of log(implied/mid) with outcome -0.004. First-TD log loss from calibrated implied minus market: +0.00037 (-0.0014 to
+0.0020), p = 0.68, 101 games (non-preregistered T11b). The rule fires almost never because the first-TD spread is
wider than any gap: T11 buy YES: 12 bets, 12 games, net CLV -1.25 (-2.00 to -0.58), p = 1.00; T12 buy NO: 18 bets, 17
games, net CLV -1.28 (-1.92 to -0.65), p = 1.00. Not tradable after fees.

## Power, plainly

Net CLV here is low variance (close mid moves little from T60 against a constant 1 to 2.4 points of spread and fee),
so the per-game standard deviation of mean CLV is 0.25 to 0.5 points for market-wide rules and the clustered intervals
are tight: a +0.1 to +0.2 point CLV edge would be detectable in 127 to 135 games for T2 and T3. For picks and first-TD
rules the usable samples are 55 games (picks) and 12 to 17 games (T11, T12; minimum detectable CLV about 1.1 to 1.4
points with measured SD 1.2 to 1.3, and 20 to 24 games per point). The results check is far weaker: ROI intervals are
about +/-1.7% (T2), +/-10% (T3), +/-11% (T5), +/-40% (first-TD picks). A 5% ROI edge at average price 0.25 would need
roughly 700 to 1,500 independent bets, and bets within a game are correlated. The model tests need about 50 to 100
live games to resolve a 0.001 log loss gain; we have 15 live test games and 101 with the backtest (which may look
ahead). So null on CLV and information is firm for gains above a few tenths of a point, and weak on realized ROI.

## What failed or was abandoned

- KXNFLANYTD and KXNFL2TD: zero settled markets, untestable.
- First candle pull keyed on Kalshi's occurrence_datetime (about 3 hours after kickoff) discarded; all numbers use
  GOING's kickoff times.
- The first-TD rule thresholds were so tight (0.5 point) that bets were few; thresholds were not loosened after seeing
  results, per the pre-registration.
- 420 scalar-settled markets and 1,355 unquoted markets dropped; 274 of the 1,206 picks do not map (name or game).
- Formal test count about 18 including 5 slopes; every p-value is in `results.json` (the slope value and log-loss differences
  are stored in the `net_clv_pts` field, flagged in `note`). Descriptive and non-preregistered rows are marked.

## Forward test

Nothing to bet. A free monitor: record GOING's TD model against Kalshi T60 mids for games from 2026-12-12 onward and
grade log loss (needs about 60 live games, around 4 more weeks, before a 0.001 gain could show). No betting rule
here has positive net CLV.

Files: `scripts/` (kmeta.mjs, kresults.mjs, build_games.py, build.py, analyze.py), `analysis.log`, `results.json`.
