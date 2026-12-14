# NBA opportunity model: pre-registration

Written 2026-12-14, before any model output was compared with outcomes. Disclosure: before writing this I had
seen aggregate won/lost counts per market in the tracker (about 50% for DraftKings main lines), and nothing else
about outcomes. The NBA winner trial (`docs/nba-winner-shadow.md`) is not touched by this study.

## Question

Does a projection built from opportunities (expected minutes times per-minute attempt and event rates, with
shrunk conversion rates) predict NBA player points, rebounds, assists and threes better than the simple averages
GOING shows today? And does its probability for an exact DraftKings line add information to the no-vig market
price?

## Data

- Player box scores: hoopR / SportsDataverse `espn_nba_player_boxscores/player_box_{2023..2027}.csv`
  (season = ending year), regular season only (`season_type == 2`). Rows with `did_not_play` or 0 minutes are
  excluded from outcomes; a missed game is a void for props, so every model is conditional on playing.
- Prices: GOING tracker branch `parlay-legs-2026-11-13 .. 2026-12-14`, DraftKings main lines (not alternate) where
  both Over and Under at the same line were recorded. No-vig = proportional de-vig of the two recorded prices.
  Graded result from the tracker (`won`/`lost`; pushes and voids excluded).

## Periods

| Use | Period |
|---|---|
| Fit (rates, priors, dispersion) | seasons 2023 and 2024 |
| Validation (choose decay, shrinkage, distribution) | season 2025 |
| Test A, opened once | season 2026 (all regular-season player-games) |
| Test B, opened once | DraftKings main-line pairs, 2026-11-13 to 2026-12-14 (season 2027) |

Every projection for a game uses only games played before that game's date. Within Test B a logistic blend of market
and model is fit on dates up to 2026-11-30 and scored on 2026-12-01 to 2026-12-14.

## Models

- B0, season average to date (what the player page shows), with a Poisson-type distribution of that mean.
- B1, last-10 average.
- B2, the existing GOING hit-rate reference for a line: (hits + 5) / (decided + 10) over the season to date.
- C1, opportunity model: minutes = decayed average of recent minutes; per-minute rates for 2PA, 3PA, FTA, OREB,
  DREB, AST shrunk toward a position prior; make rates (2P%, 3P%, FT%) shrunk toward the player's earlier seasons and
  the league. Points = minutes x (2 x 2PA x 2P% + 3 x 3PA x 3P% + FTA x FT%). Outcome distribution chosen on
  validation among Poisson, negative binomial (dispersion by stat) and normal.

## Metrics and pass rules

- Test A primary: mean negative log-likelihood of the observed integer outcome under each model's distribution
  (lower is better); secondary MAE of the mean. C1 passes for a stat if its NLL is lower than the best of B0 and B1 by
  at least 0.01 nats per player-game with a 95% interval (bootstrap over game dates) excluding zero.
- Test B primary: log loss on Over outcome, market vs blend (market + C1 on the logit scale) on 2026-12-01..12-14.
  The blend passes if it lowers log loss by at least 0.002 with the 95% interval (bootstrap over game dates) below
  zero. C1 alone and B2 alone are also reported against the market. No betting edge is claimed from Test A.
- Every test run is reported, including failures. With 4 stats x 2 tests, Benjamini-Hochberg at 10% is applied.

## Frozen before Test A (2026-12-14)

Validation (season 2025, 23,506 player-games with 5+ prior games that season) chose: decay 0.97 per game for rates,
0.75 for minutes, shrinkage k = 35 minutes toward position rates (k 20 to 60 were within 0.003 nats), 60% of the
previous season carried over, negative binomial outcomes (Poisson and normal were worse on every stat). Settings are
in `frozen.json`. Validation NLL, C1 vs best baseline: points 3.145 vs 3.218, rebounds 2.211 vs 2.251, assists
1.789 vs 1.852, threes 1.337 vs 1.386.

Note (2026-12-14): the first Test A run never finished. 33 season-2026 rows had no athlete id, and the projection
loop did not advance past them. It was stopped before printing anything, so no Test A outcome was seen. Those rows
are now dropped when the dataset is built, and the loop raises an error on a missing id.

## Addendum before Test C (2026-12-14, written before any season-2027 player-game likelihood was computed)

Validation (season 2025) shows the single negative binomial size is wrong for high means: for projected 15+ points
the observed standard deviation is 7.5 to 8.7 but the fitted one is 11 to 15, and P(Over a line just above the
projection) is 0.42 against 0.49 actual. Candidate C1-D: the same means with a size that varies with the mean,
log(size) = c0 + c1 log(mean), fit per stat on 2023-2024, or a discretized normal with sd = a + b mean; the better
of the two on 2025 NLL is chosen. Test C (opened once): season-2027 player-games through 2026-12-14 with 5+ earlier
games that season, C1-D vs C1 by NLL, bootstrap over dates; pass if the difference is at most -0.005 with the 95%
interval below zero. Calibration of P(Over a half-point line just above the mean) is reported by projection range.
Season-2027 games overlap the dates of Test B, so any re-scoring of DraftKings lines with C1-D is exploratory.

## Addendum before Test D: opponent adjustment (2026-12-14, before computing any opponent-adjusted likelihood)

Hypothesis: an opponent's effect on a stat, measured as what earlier opponents' players produced relative to their
own C1 projections (opponent-quality adjusted), improves C1; a raw "defense vs position" effect (production relative
to the players' season averages, not adjusted for their opportunities) is the comparison.
- Factor for (season, opponent, position group, stat) from that season's earlier dates only:
  adjusted = (sum actual + tau) / (sum C1 mean + tau); raw = (sum actual + tau) / (sum season-average + tau).
  Mean becomes C1 mean x factor; distribution = the Test C negative binomial.
- tau per stat chosen on season 2025 (grid), fit nothing else.
- Test D on season 2026, opened once for this hypothesis. Disclosure: season 2026 was Test A's holdout for a
  different question (C1 vs averages); its outcomes have been seen in aggregate. Pass: adjusted minus plain C1 NLL at
  most -0.002 with the 95% date-bootstrap interval below zero, per stat; raw reported the same way.
