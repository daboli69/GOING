# NFL opportunity model (C1-NFL): results

Pre-registration: PREREG.md (committed before any test-season result). Data: nflverse weekly stats and snap counts
2018-2026; played = at least one offensive snap or a recorded stat. Scripts: dataset.py, model.py, tune.py, test_a.py,
test_b.py, params.py. Production: scripts/nfl-opportunity-state.py, site/nfl-opportunity.mjs.

## Settings chosen on 2024 (validation only)

Decay 0.9 per game, carry-over 0.3, opportunity shrinkage k = 2 games, efficiency
pseudo-counts a = 20 targets, b = 20 carries, e = 60 attempts. Distribution family: Receptions nb, Receiving yards nb, Rush attempts nb, Rushing yards nb, Passing yards normal.

## Test A: 2025 season, opened once

NLL per player-game, lower is better; interval resamples whole weeks; Benjamini-Hochberg at 10% over 5 stats.

| Stat | Player-games | C1-NFL | Better baseline | Difference | 95% interval | Verdict |
|---|---|---|---|---|---|---|
| Receptions | 4,872 | 1.5597 | 1.5764 (season avg) | -0.0167 | -0.0302 to -0.0053 | Passes |
| Receiving yards | 4,872 | 3.333 | 3.3737 (season avg) | -0.0407 | -0.0571 to -0.0251 | Passes |
| Rush attempts | 4,872 | 0.9042 | 0.8785 (season avg) | +0.0257 | 0.0134 to 0.0378 | Fails |
| Rushing yards | 4,872 | 1.3084 | 1.3089 (season avg) | -0.0005 | -0.0153 to 0.0136 | Fails |
| Passing yards | 484 | 5.8371 | 5.8878 (season avg) | -0.0507 | -0.0785 to -0.0211 | Passes |

The receiving stats pass on the shape of the distribution: C1's mean absolute error is slightly larger than the
season average, but its probabilities are better. Rushing does not beat the season average; rush attempts are worse.

## Test B (exploratory): Kalshi two-sided lines, 2026-11-19 to 2026-12-14

3,007 lines over 14 slates. These lines were also used for VALIDATION-RESULTS row F.

| | Log loss | Calibration slope (1 = calibrated) |
|---|---|---|
| C1-NFL raw | 0.70587 | 0.515 (0.3692 to 0.5947) |
| Kalshi no-vig | 0.6654 | 1.509 (1.2764 to 1.7562) |

Raw minus market: +0.04046 (0.0275 to 0.0557).

| Market | Lines | C1 log loss | Kalshi log loss | C1 slope |
|---|---|---|---|---|
| Passing | 167 | 0.74892 | 0.67938 | 0.072 |
| Receiving | 1,241 | 0.70354 | 0.66979 | 0.776 |
| Receptions | 909 | 0.69069 | 0.66234 | 0.516 |
| Rush Attempts | 194 | 0.73207 | 0.65112 | 0.054 |
| Rushing | 496 | 0.71475 | 0.66091 | 0.392 |

Walk-forward recalibration (2,045 lines): log loss 0.68708, still +0.01636 behind
Kalshi (0.0015 to 0.0289), slope 0.801. Betting the recalibrated
model's side at Kalshi prices net of the taker fee:

| Minimum edge | Bets | Return per unit | 95% interval |
|---|---|---|---|
| 0% | 1,457 | -6.5% | -14.1% to +2.6% |
| 2% | 1,305 | -6.2% | -13.4% to +2.4% |
| 5% | 1,084 | -4.6% | -13.6% to +6.6% |
| 8% | 880 | -5.2% | -16.2% to +6.5% |

## Conclusions

1. C1-NFL becomes the displayed projection for receptions, receiving yards and passing yards (Test A passed), as a
   model fair price in the Suggested Parlays "Why" panel. Rushing and rush attempts are shown labeled "not validated".
2. Like the NBA model, its raw probabilities are overconfident at the book's lines (slope about 0.5), and even
   recalibrated it trails Kalshi's no-vig price. It is a reference price, never a ranking input or bet signal.
3. Kalshi's own no-vig price is too cautious on these lines (slope about 1.5), matching DraftKings in the NBA
   (VALIDATION-RESULTS row I). Both are candidates for a pre-registered forward test of the market's own calibration.
