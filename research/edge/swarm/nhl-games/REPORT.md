# Kalshi NHL game markets and first goal: report

## Short answer

No edge. Every rule loses about 2.5 points per contract to the close on the moneyline and totals (half the spread plus
the 1.7 to 1.8 cent fee) and about 1.3 points on first-goal markets. The one real market effect found is that the Over
price rises about half a point more when a backup goalie starts, but half a point is a fifth of the cost of getting in.
Even with perfect ex-post knowledge of the backup starts, buying at T-8h still loses 2.2 to 2.3 points net. GOING's
ensemble has too little history to judge (14 games). GOING's goal rates add nothing measurable to first-goal prices
(log loss difference -0.35 hundredths of a nat, interval -1.0 to +0.5, p 0.81) and the pre-registered bet rule never
fires.

## Data window and counts

- Kalshi markets that finalized 2026-10-07 to 2026-12-10 (candles and results), 474 games with both moneyline markets
  and results (KXNHLGAME 948 markets), 4,900 KXNHLTOTAL markets, 17,466 KXNHLFIRSTGOAL markets (37 listed players per
  game, 29 with a quote at T-60min). KXNHLSPREAD (3,872 markets) and KXNHL1PTOTAL (2,483) were listed but not tested;
  KXNHL1PBTTS has no markets in the window.
- Candles: 1-minute, 8 hours before start (3 hours for first goal, 40 hours for the 31 ensemble games), through start+60s.
- Starting goalies from NHL box scores (501 games); NHL schedule for start times and back-to-backs.
- GOING: nhl-ensemble.json has only 31 games (2026-12-09 to 12-12, 14 with results and Kalshi quotes). Anytime-goal picks
  rows with the pure model probability ("proj") from 2026-11-12 on cover 3,970 first-goal rows.
- Pre-registration: PREREG.md, saved before outcomes were downloaded (results, box scores). Prices, metadata and the
  schedule came first, as the brief allows.

## Costs

Taker fee ceil(0.07 P (1-P) 100)/100 per contract, buy at the 1-minute ask, close = last two-sided quote at or before
start minus 60s, proportional de-vig. Net CLV = de-vigged close minus (ask + fee), in points. Intervals resample whole
games (2,000 draws); p is the one-sided share of draws with mean <= 0.

## Results (all runs, pre-registered unless marked)

Baseline D1 (buy everything, all 474 games): favorite at T-60min -2.50 (-2.58, -2.41); underdog -2.40 (-2.49, -2.32);
at T-6h -2.46 and -2.36. This is the wedge any rule has to beat.

(a) A1 ensemble favored side, entry at the first capture, 14 games: net CLV -1.73 (-3.22, -0.32), p 0.99. A2 (ensemble
 at least 3 points above the Kalshi mid): 4 games, -1.73 (-5.05, +1.59), p 0.83. A3 log loss on the 14 games: ensemble
 0.632, de-vigged Kalshi close 0.605, sportsbook price in the file 0.619. Cannot detect: 14 games detect only a
 2.5 to 3 point net edge at 80% power, so this is "no evidence", not a proof of no edge, though the point estimate and
 log loss both lean against. GOING has no archive of the ensemble before 12-09, so a longer test needs a forward run.

(b) B1 event study, backup labels for 416 games (a backup starts in 328 team-games; B2B teams start a backup 68% of
 the time, 75 of 110, against 35% for rested teams, B4):
 - Backup team's win probability, T-8h to close: -0.22 points (-0.48, +0.03), 189 games. The market only mildly
   reflects it, and it is noisy. The share of this move done by T-3h and T-1h (0.93 and 1.37) is not interpretable at
   that noise level.
 - Over price (line nearest 50%), T-8h to close: +0.27 (+0.05, +0.49) with at least one backup, -0.20 (-0.45, +0.05)
   with none; difference +0.47 (+0.13, +0.80), two-sided p 0.004. A real, small drift in the right direction.
 - Goalie-confirmation timestamps are not public, so the timing of the move relative to confirmation cannot be observed
   directly. Not testable beyond this.
 B2 rule (buy the rested team's moneyline in 75 one-sided back-to-back games; entry chosen on dev among T-6h/T-3h/T-1h:
 T-6h): dev -2.45 (53 games), test -2.59 (-3.37, -1.95), 22 games, p 1.0, test ROI -25% (-56%, +6%).
 B3 rule (buy the Over at the near-50% line in the same games): dev -2.47, test -1.73 (-2.39, -1.01), 22 games, p 1.0.
 Fail. Non-preregistered oracle bounds that use ex-post goalie labels (untradable): buy the opponent of the backup team
 at T-8h, -2.23 (-2.51, -1.95), 148 games; buy Over at T-8h when any backup starts, -2.27 (-2.50, -2.05), 257 games.
 Even knowing the backup in advance, the early price already costs more than the drift pays.
 Power: 22 test games detect only about 1.8 to 2 points; the oracle bounds have enough games (148 to 257, minimum
 detectable about 0.5 to 0.8 points) to rule out a profitable version at the T-8h entry.

(c) C1 overround: for games with at least 10 quoted players (322), the 29 quoted players' asks sum to 1.179 (1.187
 at close), their mids to 0.84. The quoted asks alone exceed 1 by 18 points, before the 1-cent fee on a roughly 6 cent
 contract (about 15% of price), and 3% of games had no listed first scorer. Buying every quoted player at T-60min
 loses 1.32 points per contract to the close (447 games, 9,624 contracts, p 1.0; non-preregistered).
 C2 information: 49 test games (dev 38 games, picks dated 11-12 to 11-26, test 11-28 onward), blend weight fitted on
 dev b = 0.05 (almost no weight on the model). Log loss blend minus market -0.35 hundredths of a nat (-1.03, +0.48),
 p 0.81. Non-preregistered fixed weights: b = 0.5 gives -0.68 (-7.3, +7.6), b = 1.0 (pure model share) +3.16
 (-10.0, +20.1). The model share correlates 0.83 with the market share; no information detectable.
 C3 bet rule (model-adjusted probability above ask + fee + 2 points, test): zero qualifying bets at b = 0.05. The
 non-preregistered pure-model version fires only 4 times (net CLV -1.31, all 4 lost).
 Power: with about 50 test games and a clustered log-loss SD of about 3 hundredths of a nat per game, the test
 detects only differences above about 0.9; GOING's rates would need to add more than that to show up. Not
 detectable at realistic sizes.

## What failed and caveats

- The ensemble history is the binding limit on (a). The picks set is only the players GOING captured, not all skaters.
- First-goal entries at T-60min use the candle ask; wide asks on longshots dominate the cost.
- Backup labels are inferred (starter with fewer prior starts than the team's most frequent goalie, excluding the
  first 5 team-games), not confirmed depth charts. 
- Goalie timing could not be tested directly. Nothing in 1-minute candles identifies the announcement.
- 1PTOTAL and the puck line were not tested; they were outside the questions asked.

## Forward test

Nothing deserves a money forward test. A cheap observation run is worthwhile for (a) only: log ensemble probabilities
and Kalshi asks for NHL games from 2026-12-12 onward, and grade net CLV once at least 300 games exist (which can detect
about 0.5 to 0.7 points net after fees; the current evidence says to expect negative). Rules grade only games from
2026-12-12.

## Tests for the false-discovery correction

All tests, with p-values, are in results.json (24 rows, including the non-preregistered ones marked false). The only
small p-value is B1's Over-move difference (p 0.004, a descriptive effect, not a bet), which should not be counted as
an edge. Scripts: scripts/analysis.py (plus fetchers); raw downloads are in the scratch directory.
