# NFL opportunity model (C1-NFL): pre-registration

Written 2026-12-15 before any season-2025 or season-2026 likelihood or market comparison was computed for this model.
The only earlier NFL result is row F in docs/handoff/VALIDATION-RESULTS.md (a hit-rate rule, not this model).

## Question

Does a model that projects opportunity (targets, carries, pass attempts) and efficiency separately, then turns the
mean into a full distribution, predict NFL player stats better than recent averages, and are its probabilities at
Kalshi's lines calibrated?

## Data

nflverse `stats_player_week` 2018-2026 (regular season and playoffs), `snap_counts` and `players` (to map PFR ids to
GSIS ids). A player-game counts as played when the player had at least one offensive snap; stats missing for a played
game are zero. Each projection uses only games before that game. Stats: receptions, receiving yards, rush attempts,
rushing yards, passing yards. Negative yardage totals are set to 0 for the count distribution (disclosed).

| Use | Seasons |
|---|---|
| Fit (position priors, dispersion) | 2019-2023 (2018 only seeds the carry-over) |
| Validation (choose decay, shrinkage, carry-over, distribution family) | 2024 |
| Test A (opened once) | 2025, every week |
| Test B (exploratory, lines already used for row F) | Kalshi lines in GOING's NFL leg tracker, 2026-11 to 2026-12 |

Eligible rows: played, at least 3 earlier played games this season, position QB for passing yards, RB/WR/TE for the
others.

## Model C1-NFL

- Opportunity per game: exponentially weighted mean (decay d per game) of targets, carries and pass attempts in
  earlier games, last season's sums carried forward at factor c, shrunk toward the position's mean with weight k
  games.
- Efficiency: catch rate, yards per target, yards per carry, yards per attempt, each shrunk toward the position mean
  with pseudo-counts a (targets), b (carries), e (attempts).
- Means: receptions = targets x catch rate; receiving yards = targets x yards per target; rush attempts = carries;
  rushing yards = carries x yards per carry; passing yards = attempts x yards per attempt.
- Distribution: negative binomial with size = exp(c0 + c1 log mean) by stat, fit on the fit seasons; the discretized
  normal is the alternative, and the family with the lower 2024 NLL is chosen per stat.

Grid on 2024: d in {0.8, 0.9, 0.95}, k in {2, 4, 8}, c in {0.3, 0.6}; a, b, e in {20, 60}. Lowest total 2024 NLL.

## Baselines

B0 season-to-date mean; B1 last-4-games mean. Same distribution family and dispersion fit as the model.

## Tests and pass rules

- **Test A:** NLL difference C1 minus the better of B0 and B1, by stat, on 2025. Pass: 95% interval (bootstrap over
  whole weeks, 2,000 draws) entirely below 0. Benjamini-Hochberg at 10% over the 5 stats.
- **Test B (exploratory):** on Kalshi two-sided lines (both sides quoted at the same line before kickoff), log loss
  of C1's raw probability against Kalshi's no-vig price, and C1's calibration slope at the line. Reported as is; no
  pass rule because the lines were already used for row F. A recalibration map is fit only for display, with the same
  walk-forward design as the NBA (research/fair-price/walkforward.py).

## Decision

C1-NFL replaces the NFL hit rate as the displayed projection only if Test A passes for that stat. It is never shown
as a betting edge unless a later pre-registered forward test against Kalshi passes.
