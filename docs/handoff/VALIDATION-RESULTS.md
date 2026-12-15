# Validation results

Every predictive claim GOING makes should trace to a row here. Lower log loss and lower negative log-likelihood
(NLL) are better. Intervals are 95%, from bootstraps that resample whole dates (or games for NFL). "Opened once" means
the holdout was scored a single time after settings were frozen. Detail and commands are in the linked folders.

## Scorecard

| # | Change | Existing | Candidate | Difference (interval) | Sample | Dates | Verdict |
|---|---|---|---|---|---|---|---|
| A | NBA opportunity model C1 vs averages, points | best average 3.1992 NLL | 3.1457 | -0.0536 (-0.0669 to -0.0427) | 23,782 player-games | 2026 season, opened once | Passes |
| A | rebounds | 2.2364 | 2.1969 | -0.0395 (-0.0472 to -0.0323) | same | same | Passes |
| A | assists | 1.8382 | 1.7890 | -0.0491 (-0.0597 to -0.0393) | same | same | Passes |
| A | threes | 1.3763 | 1.3267 | -0.0496 (-0.0632 to -0.0370) | same | same | Passes |
| C | Mean-dependent dispersion vs single dispersion, points | 3.1355 | 3.0496 | -0.0860 (-0.0978 to -0.0741) | 5,802 player-games | 2027 season to 12-14, opened once | Passes |
| C | rebounds / assists / threes | | | -0.0115 / -0.0068 / -0.0058, all intervals below 0 | same | same | Pass |
| B | C1 blended with DraftKings no-vig vs no-vig alone | 0.68447 log loss | 0.68381 | -0.00066 (-0.00226 to +0.00050) | 4,202 lines | 12-01 to 12-14, opened once | Fails (needed -0.002) |
| B | C1 alone vs no-vig market | 0.68321 | 0.69265 | +0.0094 (+0.0064 to +0.0126) | 10,467 lines | 11-13 to 12-14 | Worse than market |
| B2 | C1 vs GOING's current hit-rate reference (hits+5)/(n+10) | 0.69751 | 0.69265 | -0.0049 (-0.0077 to -0.0020) | 10,467 lines | same | Better (secondary) |
| D | Opponent adjustment on C1, by stat | | | -0.0012 to -0.0025; adjusted passes only assists; raw passes points, rebounds, assists | 2026 season (reused, disclosed) | | Research only |
| E | NBA leg estimate: paired no-vig vs one-sided margin | 0.68412 (margin) | 0.68321 (no-vig) | -0.0009 (-0.0016 to -0.0001) | 10,467 lines | 11-13 to 12-14 (retrospective) | Fix implemented |
| F | NFL "chance" (shrunk season hit rate) vs Kalshi no-vig | 0.6648 (market) | 0.6834 (chance) | chance worse by +0.0186 (+0.0079 to +0.0307) | 3,077 lines, 57 games | 11-15 to 12-10 (retrospective) | Disproves the current NFL ranking input |
| G | Recent shooting luck (3 to 5 games) predicting next-game points beyond C1 | | | slope 0.002 to 0.013 (se 0.021 to 0.027) | about 21,000 a season | 2025, 2026 (exploratory) | Not predictive |
| H | Recent minutes above projection (10 games) | | | slope -0.10 to -0.14 (se 0.023) | same | same | C1 over-reacts to minutes; next candidate |
| I | DraftKings no-vig calibration slope on main lines | 1.0 if calibrated | 1.32 / 1.19 (two halves) | | 10,467 lines | 11-13 to 12-14 (exploratory) | Shadow test |
| J | NBA prop probabilities at DraftKings lines: calibration | slope 1 if calibrated | raw C1-D 0.49 (0.40 to 0.60); walk-forward recalibrated 0.84 | recalibrated minus no-vig +0.0042 (+0.0017 to +0.0063) | 10,467 lines | 11-17 to 12-13 (re-read of Test B lines) | Fair prices only; no edge size profitable (research/fair-price) |
| K | NFL C1-NFL vs season and last-4 averages (receptions, receiving yards, passing yards) | | | -0.017, -0.041, -0.051 NLL, all intervals below 0 | 4,872 / 4,872 / 484 player-games | 2025 season, opened once | Passes (rushing yards ties, rush attempts worse) |
| L | NFL C1-NFL at Kalshi lines | Kalshi no-vig 0.6654 | raw 0.7059; recalibrated still +0.016 behind | slope raw 0.52, Kalshi 1.51 | 3,007 lines | 11-19 to 12-14 (exploratory) | Reference price only |

Earlier swarm and edge studies (research/edge) remain valid: no tested Kalshi or DraftKings market was beaten after
fees, and the NBA winner trial (docs/nba-winner-shadow.md) is untouched.

## Untouched holdouts

- NBA winner trial `nba-winner-equal-weights-2026-12-02-v1`: sealed, not opened.
- Games from 2026-12-15 onward: unused by any study here; reserved for forward tests below.

## Multiple testing

Primary pre-registered tests in research/nba-opportunity: A (4), B (1), C (4), D (8). Benjamini-Hochberg at 10%
leaves A and C passing; B fails; D's raw and adjusted effects are significant but below the pre-set size bar for most
stats.

## Forward tests to run (games from 2026-12-15)

1. C1-D probability vs DraftKings no-vig on two-sided main lines, using the decision archive's recorded prices.
   Pass: blend improves log loss by at least 0.002 over 30+ slates with the interval below 0.
2. Market calibration slope (finding I): refit slope on 12-15 onward; pass if above 1.05 with interval above 1.
3. Slower minutes update (finding H): tune on 2025, test on 2027 games from 12-15.
