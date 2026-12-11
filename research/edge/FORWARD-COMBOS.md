# Forward test: selling NBA same-game combos on Kalshi

Committed 2026-12-11, before the games it grades. It grades only NBA games scheduled to start on or after 2026-12-12
(US Eastern date). Nothing in this file may change after a graded game starts; changes go below as dated amendments
and apply only to games after the amendment's commit.

## Why

In discovery (`FINDINGS.md`, Test 5) buyers of prop-only same-game combos paid about 1.8 points above the Same-Game
Pricer's fair price. Taking the NO side at the traded price was worth +0.3 points after the fee, over only 6 games,
and that test was exploratory. This forward test decides whether it is real and whether a taker can capture it.

## Data, fixed now

- Combos: settled KXMVECROSSCATEGORY markets (`mve_filter=only`) whose legs are all KXNBAPTS, KXNBAREB, KXNBAAST or
  KXNBA3PT markets of one game, 2 to 4 legs, with at least one trade before the scheduled start. Settled as yes or no
  only.
- Up to 300 combos per game, drawn at random with seed 7 from the combos that qualify.
- For each combo: every pregame trade, and the combo's one-minute yes bid and ask candles for the 8 hours before start.
- For each leg: one-minute candles for the same window, de-vigged by the proportional method.
- Fair price: `jointChance` from `site/fair-ladder.mjs`, 60,000 draws, seed 7, using the leg prices at the minute of
  the entry. The correlation table must be one measured only on games before the graded game's date. If the table in
  the site was measured on later games, it is re-measured with the site's own method on earlier games only.

## Entries

At each pregame trade minute, the entry is buying NO when the pricer's fair NO chance ≥ cost + fee + 0.02, priced two
ways:

- Taker: cost = 1 − yes bid of the last two-sided combo candle at or before that minute.
- Resting order: cost = 1 − the traded yes price, counted only for trades whose taker bought YES (the trade a resting
  NO order would have filled).

At most one entry per combo per price type (the first that qualifies). Fee: Kalshi taker fee, ceil(0.07 × P × (1 − P))
per contract, charged on both types (conservative for resting orders).

## Grading

- Closing value: the pricer's fair NO chance from the leg prices at the last two-sided minute before start, minus cost
  and fee.
- Return: (1 if NO wins) − cost − fee, over cost.
- Fill check: traded size on the entry candle at or better than the entry price, for taker entries.
- Ranges: game-clustered bootstrap, 4,000 draws.

## Pass

Both, for either price type, reported separately:

1. At least 40 games and 320 entries, mean closing value above zero with its 95% range above zero.
2. Fee-adjusted return with its 95% range not below −5%.

Only the taker version counts as something GOING could do without resting orders. If only the resting-order version
passes, the claim is limited to "resting NO orders at buyers' prices had value", with fills unproven.

## Fail

Either condition missed at 40 games and 320 entries, or 80 games without passing. Reported as failed.

## Amendments

None yet.
