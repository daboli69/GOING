# NBA opportunity model: results

Plan: `PREREG.md` (committed before any outcome comparison). Settings frozen in `frozen.json` before Test A.
Reproduce: see "Commands" at the end.

## Short answer

The opportunity model (C1) predicts player points, rebounds, assists and threes clearly better than the season or
last-10 averages GOING shows today. That is a real forecasting improvement. It does not beat DraftKings: blended
with the no-vig price it improves log loss by only 0.0007, which fails the pre-registered bar, and alone it is worse
than the market. So C1 is a better independent GOING projection, not a betting edge.

## Test A: projection quality, season 2026 (opened once)

23,782 player-games on 157 dates (player played, 5+ earlier games that season). Negative log-likelihood of the exact
outcome under each model's negative binomial (lower is better); 95% interval from 2,000 bootstraps over game dates.

| Stat | C1 | Season avg (B0) | Last 10 (B1) | C1 minus best | 95% interval | MAE C1 / B0 / B1 | Pass |
|---|---|---|---|---|---|---|---|
| Points | 3.1457 | 3.2015 | 3.1992 | -0.0536 | -0.0669 to -0.0427 | 4.63 / 4.74 / 4.72 | yes |
| Rebounds | 2.1969 | 2.2364 | 2.2404 | -0.0395 | -0.0472 to -0.0323 | 1.89 / 1.93 / 1.95 | yes |
| Assists | 1.7890 | 1.8382 | 1.8544 | -0.0491 | -0.0597 to -0.0393 | 1.35 / 1.38 / 1.39 | yes |
| Threes | 1.3267 | 1.3763 | 1.4200 | -0.0496 | -0.0632 to -0.0370 | 0.90 / 0.90 / 0.91 | yes |

Most of the gain is in the shape of the distribution rather than the mean (MAE improves 2% for points and not at all
for threes): modeling threes as attempts times a shrunk make rate, and minutes separately from per-minute rates,
gives better probabilities across the whole range of outcomes.

## Test B: exact DraftKings lines, 2026-11-13 to 2026-12-14 (opened once)

10,467 two-sided DraftKings main-line props matched to box scores (285 players, 25 dates). Blend fit on 6,265 pairs
through 11-30, scored on 4,202 pairs from 12-01. Log loss on the Over result (lower is better).

| Comparison | Log loss | Difference vs market | 95% interval | Result |
|---|---|---|---|---|
| Market no-vig (test half) | 0.68447 | | | |
| Blend market + C1 (test half) | 0.68381 | -0.00066 | -0.00226 to +0.00050 | fails (needed -0.002, interval below 0) |
| C1 alone (whole period) | 0.69265 | +0.00943 | +0.00644 to +0.01260 | worse than market |
| GOING hit-rate reference B2 (whole period) | 0.69751 | +0.01429 | +0.01077 to +0.01796 | worse than market |
| C1 minus B2 (whole period, secondary) | | -0.00486 | -0.00773 to -0.00195 | C1 better than today's reference |

Blend weights: 1.21 on the market logit, 0.11 on C1. Benjamini-Hochberg across the 5 primary tests: the four Test A
results pass; Test B does not.

## Exploratory, not pre-registered

- DraftKings' no-vig probability is slightly under-confident on these main lines: a logistic fit of results on the
  market logit has slope 1.32 (to 11-30) and 1.19 (from 12-01), where 1 would be calibrated. If it holds forward, the
  current GOING estimate (market logit minus 0.05) shrinks in the wrong direction for the favored side. This needs a
  prospective test before any change.

## What this supports

- READY FOR APPROVAL (as a projection, not a pick rule): replace the season/L10 averages and the (hits+5)/(n+10)
  reference with C1's mean and distribution wherever GOING shows an independent statistical estimate.
- SHADOW ONLY: the market-slope correction; the C1 blend.
- REJECTED for now: using C1 to pick bets against the DraftKings price.

## Limits

- Everything is conditional on the player playing; a missed game voids a prop.
- No lineup, injury or opponent adjustment is in C1 yet. Those are the next candidate improvements, each to be tested
  against C1 the same way.
- Test B covers one month and one book.

## Commands

```
# box scores: https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_player_boxscores/player_box_{2023..2027}.csv saved as RAW/box-{year}.csv
python3 -I research/nba-opportunity/build_dataset.py RAW pg.pkl
python3 -I research/nba-opportunity/tune.py pg.pkl tune.json        # fit + validation only
python3 -I research/nba-opportunity/validate.py pg.pkl tune.json
python3 -I research/nba-opportunity/test_a.py pg.pkl test_a_results.json
# tracker legs: git show origin/tracker:parlay-legs-*.json into LEGS/
python3 -I research/nba-opportunity/test_b.py pg.pkl LEGS test_b_results.json
```

## Test C: mean-dependent dispersion (pre-registered addendum, opened once)

Season-2027 player-games through 2026-12-14 (5,802, 5+ earlier games). Size = exp(c0 + c1 log mean), fit on
2023-2024, chosen over a discretized normal on 2025 for every stat.

| Stat | NLL constant size | NLL mean-dependent | Difference | 95% interval | Pass |
|---|---|---|---|---|---|
| Points | 3.1355 | 3.0496 | -0.0860 | -0.0978 to -0.0741 | yes |
| Rebounds | 2.1777 | 2.1662 | -0.0115 | -0.0167 to -0.0069 | yes |
| Assists | 1.7804 | 1.7736 | -0.0068 | -0.0096 to -0.0043 | yes |
| Threes | 1.3504 | 1.3446 | -0.0058 | -0.0089 to -0.0029 | yes |

Calibration of P(Over a half-point line just above the projection), top third of projected points: constant size
0.425, mean-dependent 0.450, actual 0.451. Fitted coefficients are in `test_c_results.json` (`fit`).

Exploratory re-score of the Test B DraftKings lines with this distribution: blend minus market -0.00061 (interval
-0.00219 to +0.00054), C1 alone +0.0101 vs market. The better spread does not close the gap to the market at the
lines books post, which sit close to each player's mean. The market's remaining advantage is information C1 does
not have (lineups, injuries, rest, news), not distribution shape.

## Reality Check evidence (exploratory)

`reality_check.py`, seasons 2025 and 2026, players with 10+ earlier games. Next-game points residual (actual minus
C1 mean) regressed on recent shooting luck (actual points minus points expected from that game's own attempts at
the pregame make rates) and recent minutes above projection.

| Window | Luck slope 2025 | Luck slope 2026 | Minutes-above-projection slope 2025 | 2026 |
|---|---|---|---|---|
| Last 3 games | 0.012 (se 0.021) | 0.002 (0.021) | 0.000 (0.011) | 0.015 (0.011) |
| Last 5 games | 0.013 (0.027) | 0.013 (0.027) | -0.049 (0.015) | -0.019 (0.015) |
| Last 10 games | 0.096 (0.039) | 0.076 (0.039) | -0.138 (0.023) | -0.101 (0.023) |

Reading: a hot or cold shooting stretch of 3 to 5 games carries no information beyond C1, so GOING can say with
evidence that such a stretch should not move the projection. Over 10 games a little of it persists (about 8 to 10%
of the luck), and C1 over-reacts to recent minutes (a player who played more than projected for 10 games scores
less than C1 expects). A slower minutes update is the next candidate, to be tested the same way.

## Test D: opponent adjustment (pre-registered addendum, season 2026 reused with disclosure)

Shrinkage tau chosen on 2025 (points 1000, rebounds 1000, assists 300, threes 300 stat units; several at the edge of
the grid, meaning heavy shrinkage). Difference in NLL vs plain C1-D (negative is better), 95% date-bootstrap interval.

| Stat | Opponent-adjusted (vs players' C1 projections) | Raw defense-vs-position (vs season averages) |
|---|---|---|
| Points | -0.0019 (-0.0028 to -0.0010), fails bar | -0.0021 (-0.0030 to -0.0011), passes |
| Rebounds | -0.0019 (-0.0025 to -0.0013), fails bar | -0.0020 (-0.0027 to -0.0014), passes |
| Assists | -0.0025 (-0.0034 to -0.0016), passes | -0.0027 (-0.0037 to -0.0017), passes |
| Threes | -0.0012 (-0.0017 to -0.0006), fails bar | -0.0011 (-0.0017 to -0.0006), fails |

Reading: opponent effects exist but are about a twentieth of C1's gain over averages, and adjusting for the quality
of the players an opponent faced does not beat the raw version at this level of detail (position group, season to
date). The hypothesis that raw defense-vs-position rankings mislead because of opponent quality is not supported for
these four stats in aggregate. Decision: RESEARCH ONLY. Not worth adding to projections now; the matchup labels on
the site should be described as small effects.
