# NFL game lines and yardage props on Kalshi: report

## Short answer

No edge. Nothing passes, and the two questions with real data (winner side, yardage picks) lose 2 to 2.5 points per
contract to the close after the spread and fee. The weather rule and the ladder test cannot say much: only 6 games had
forecast wind of 15 mph or more, and no yardage ladder offered a locked profit after fees in 157,000 snapshots. The
weather result is "cannot detect", not "no edge". All p-values below are one-sided (net CLV > 0) and go into the
false-discovery correction.

## Data and counts

- Kalshi: 6 series, 899 events, 34,300 settled markets (KXNFLGAME 264, SPREAD 3,637, TOTAL 2,713, RECYDS 17,301,
  RSHYDS 8,028, PASSYDS 2,617) for games from 2026-10-04 to 2026-12-10 (no earlier NFL events were listed). 1-minute
  candles for the last 5 hours before kickoff for every market; hourly candles for 30 hours before kickoff for totals and
  passing ladders of the 106 outdoor games with a quote.
- Kickoffs, home teams and roofs from ESPN's public scoreboard; weather from the Open-Meteo Previous Runs API
  (wind_speed_10m_previous_day1, the forecast issued a day before, at the kickoff hour; 134 games, 108 outdoor or
  retractable, 6 with wind of 15 mph or more, 57 below 8 mph).
- GOING: nfl.json final-stage forecasts (30 minutes before kickoff, 42 games, 41 with usable quotes) and tracker
  picks (453 Over lean picks with a Kalshi market, quote and close, 54 games; 1,071 Over rows in all; 247 rows for
  unplayed games and 31 without a quote dropped).
- Costs: bought at the ask, Kalshi taker fee ceil(0.07 P (1 - P) 100)/100, close de-vigged as ask/(ask + 1 - bid).
  Walk-forward: every rule is fixed with no fitted parameter. The first-half/second-half split in the prereg
  (November 15) did not fit because the forecast archive starts that day; halves are before 11-29 and from 11-30
  (one day gap). Deviation recorded here.

## Results (net CLV in points, game-clustered bootstrap 95% interval, one-sided p)

| Test | Games | Net CLV | 95% interval | p |
|---|---|---|---|---|
| T1 champion's side, every game | 41 | -2.43 | -2.66 to -2.18 | 1.00 |
| T2 champion edge >= 3 pts over market | 34 | -2.00 | -2.29 to -1.71 | 1.00 |
| T3 mean of the other six models, edge >= 3 | 35 | -1.97 | -2.23 to -1.70 | 1.00 |
| T4 yardage lean picks pooled | 54 | -2.48 | -2.58 to -2.39 | 1.00 |
| T5 receiving | 53 | -2.55 | -2.65 to -2.45 | 1.00 |
| T6 rushing | 50 | -2.37 | -2.58 to -2.12 | 1.00 |
| T7 passing | 35 | -2.40 | -2.63 to -2.18 | 1.00 |
| T4b all Over rows | 55 | -2.44 | -2.50 to -2.37 | 1.00 |
| T8 totals, wind >= 15, buy Under | 6 | -1.69 | -4.83 to +1.45 | 0.87 |
| T8 without retractable roofs | 3 | +1.44 | -1.55 to +3.45 | 0.15 |
| T9 passing yards, wind >= 15, buy No | 6 | -2.59 | -4.55 to -0.53 | 0.99 |
| T9 without retractable roofs | 3 | -0.30 | -2.47 to +1.06 | 0.70 |
| T10 placebo, calm (< 8 mph), totals | 55 | -2.89 | -3.62 to -2.15 | 1.00 |
| T10 placebo, calm, passing yards | 55 | -2.89 | -3.32 to -2.46 | 1.00 |
| T11 ladders | 262 spread, 131 total, 2,827 yardage groups | no locked profit after fees | | 1.00 |

Half splits (T1, T2, T3, T4) are all between -2.5 and -1.9 in both halves, so nothing is hidden by pooling.
Every half-split row is in results.json.

### Why game-line net CLV is built to be negative here

GOING's forecast is a 30-minute-before-kickoff snapshot, and Kalshi game prices barely move in the last 30 minutes:
the de-vigged drift from entry to close has mean +0.07 points and standard deviation 0.68 across 82 side quotes.
So gross CLV is about -0.2 to -0.6 (half the 1 point spread) and the fee (about 1.75 points near 50 cents) is the
rest. Even a perfectly informed 30-minute entry could earn only the tiny drift. Net CLV at that horizon is mostly a
cost measurement. The better question for game lines is the result check, below, which is also null.

### Result checks

- Winner (T1): hit rate and ROI at the ask are +1.4% on 41 games (noise; the interval on a 41-game ROI is wider than
  plus or minus 25%). Log loss model minus market close: -0.009 (95% interval -0.081 to +0.056), T2 -0.015
  (-0.101 to +0.065), T3 -0.009 (-0.092 to +0.071). The model is not distinguishable from the market in either
  direction, and ROI cannot rescue a rule that fails on net CLV.
- Yardage (T4): ROI +1.9% on 453 lean picks (hit 51.0%, mean ask 0.483), but log loss of GOING's nfl-best
  probability is worse than the Kalshi close by +0.020 (interval -0.002 to +0.043, one-sided p 0.037 that the model is
  not better). Picks tagged Strong are worse: +0.076 (0.021 to 0.131), exploratory. T4b all rows ROI -3.4%.
  Receiving +0.019, rushing +0.017, passing +0.036 (all intervals include 0 except pooled and Strong).
  Read: the picks lose to the market on probability quality and lose ~2.5 points at the entry price; the small
  positive ROI is the luck of 453 bets.
- The overround on the one-sided candle is 1.0 point for game lines and 1.1 for yardage rungs at entry.

## Weather (T8 to T10)

The rule was fixed as wind >= 15 mph on the day-before forecast, outdoors, buy the Under (or No on a QB's yards rung
nearest 50%) 24 hours before kickoff. Only 6 games qualified (3 without retractable-roof stadiums). T8 net CLV -1.69
(interval -4.8 to +1.4, sd 4.2 per game), T9 -2.59. Gross CLV is +0.31 for totals, so the market had already moved
toward the wind by the close (windy games' Over price falls 0.8 points from T-24h to close, calm games rise 0.4, a
correlation of -0.16 across 106 games between wind and the yes move), but not enough to beat the cost of the ask and the
fee. Power: with a per-game sd of 3 to 4 points, detecting a 2 point net edge needs about
(2.8 x 3.5 / 2)^2 = 24 games with a trigger; six is a quarter of that. Exploratory looser triggers (not pre-registered,
listed in results.json with preregistered false) have more games and still lose: wind >= 12 mph totals -1.37
(-2.51 to -0.18, n 26), wind >= 10 mph -1.52, gust >= 25 mph -1.19 (-2.89 to +0.46, n 18). The calm placebo
loses 2.89 points, which is the baseline cost of buying the near-50% total at T-24h and holding to the close
(spread 1.0 + fee 1.75 + drift). Windy games improve on that baseline by about 1.2 to 1.5 points, roughly equal to
the share of the wind information still arriving after T-24h. That is a hint that the market prices wind late, not a
tradable edge: the total improvement stays below the fee. A forward test could still look at it (below).

## Ladder consistency (T11)

Over the last four hours before kickoff, 157,000 five-minute snapshots across 5 series (spread 12,570, totals 6,288,
receiving 76,837, rushing 36,835, passing 12,325), requiring each quote to be less than 10 minutes old (an
implementation choice not in the prereg; it only removes stale data). Raw monotonicity violations (bid of a higher
rung above the ask of a lower rung) appeared in 4 snapshots, all yardage ladders, by 1 to 4 points, on quotes that were
one or two minutes apart. After the two taker fees none gave a locked profit (needs bid(H) - ask(L) > about 0.03 to
0.04). Depth and fill cannot be verified from candles. Result: ladders are consistent. Gaps after fees: none found.

## Power

- Winner tests: per-game CLV sd 0.8, so a 1 point net CLV would be detectable with about 7 games; the problem is the
  size of what exists to detect (drift sd 0.7), not the sample. For the result check, per-game log loss difference sd
  is about 0.22, so detecting a realistic 0.01 improvement over the close needs about 3,800 games (15 seasons);
  41 games can only detect 0.1 or larger. A null in log loss is "cannot detect" for anything but a gross difference.
- Props: per-bet sd 0.96, tight; the clustered interval around -2.5 is narrow and the conclusion that net CLV is
  negative is well supported (the cost is the dominant term). Calibration versus the market needs about 190 games for a
  0.04 ll sd per bet; we have 54, so the ll interval is wide.
- Weather: needs about 24 windy games; has 6.

## What failed or was abandoned

Nothing was dropped after seeing outcomes. Every test is in results.json, including halves, variants and the
exploratory rows. The half split dates changed because of data availability (stated above). The first
attempt at ESPN date-range queries failed (API error) and per-day queries were used; one batch of hourly candles hit a
URL length error and was rerun with smaller batches; neither changes the analysis.

## Forward test worth running (grades only games from 2026-12-12 onward)

None for the winner or yardage picks (they lose to the close by about 2.4 points; nothing to forward test beyond what
the regular tracker already records). One cheap forward test is justified for wind: on games from 2026-12-12 with
forecast wind >= 12 mph at the kickoff hour issued at least 24 hours before kickoff, outdoors (excluding domes and
retractable roofs), buy the Under at the ask on the total nearest 50% and passing-yard No rungs nearest 50% at T-24h;
grade net CLV against the close and the result. Pass bar: net CLV > 0 with the clustered 95% lower bound > 0 after at
least 24 qualifying games (about 8 to 10 weeks into next year's cadence or the remaining 2026 games plus playoffs if
too few, in which case it stays "cannot detect"). Expect it to fail: the pooled placebo cost is 2.9 points and the
windy improvement is 1.2 to 1.5.

Scripts: `scripts/` (kmk.mjs, kc2.mjs, events.py, weather.py, t1.py, t4.py, t8prep.py, t8.py, t11.py, lib.py).
Raw downloads stayed in the scratch folder.
