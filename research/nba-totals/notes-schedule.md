# Approach C: the line itself and the schedule (no score model, no player availability)
Data: 6,971 games, 2019-2024. Only games.csv is used. Results clipped at +/-45 points when fitting.
Every feature for date D uses earlier dates plus D's schedule, spread and total. City coordinates are typed in by hand
(Toronto = Tampa in 2021; neutral sites are not known and count as the home city).

## What was tried: 283 variants
- 154 situations one at a time, with false-discovery correction on (a) over rate vs 50% and (b) average miss vs other games
- 31 models (ridge, lasso, logistic, small boosted trees, votes of significant situations) x 3 bet shares = 93
- 4 ensembles x 5 bet shares = 20; 10 simple rules by season; 2 ways of centring x 3 causal bet shares = 6

## Situations that survived correction (all six seasons pooled, so in-sample)
- Spread 13+: over 57% of 369, total beaten by 4.0 on average, over 50% every season. Spread 10+: 53.9% of 1,123 (weaker, fails correction)
- Late season (day 165+ over 58% of 309; April over 55%), overlapping with the above
- Both teams' season over-records low: over 55% (regression, not continuation)
- Spread 3 or less with a total 5+ above the league's recent lines: under 58% of 490, every season above 52%
- Home team won its last game by 20+: under 55%
Without any real effect about 8 of 154 would show p<.05 by luck; 23 did, but many overlap.

## Popular ideas that did not hold up
Back-to-backs (home, away, both), 3 in 4, 4 in 6, long rest, long flights, time zones, Denver/Utah, day of week,
number of games, rematches, result of last meeting, overtime last game, hot over/under streaks (3+ or 5+), first weeks,
line versus the teams' recent lines or recent actual totals, line move since the last meeting. None survived correction; most 48-53%, the rest too few games.
League-wide over/under runs: after a run of unders the under hit 53% (p .04), which fails correction.

## Walk-forward (fit on earlier seasons only)
Frozen blend, bets = about 20% largest edges with a threshold taken only from earlier dates:
2020 52/94 55.3% | 2021 139/251 55.4% | 2022 123/226 54.4% | 2023 115/227 50.7% | 2024 172/314 54.8% | all 601/1112 54.0%
- 10% of games: 54.8% of 599. 30%: 54.1% of 1,635.
- Fully nested choice (model AND bet share picked from earlier seasons): 232/441 = 52.6%. This is the more honest figure.
- Voting on "significant" situations failed forward: 50-51%. Picking famous spots one by one does not work.
- Correlation of edge with the miss: about .04-.05. Shuffling results within season 150 times never matched it for the
  two ridge models tested (p < .01), so there is probably something real, but it is tiny (MAE 14.13 -> 14.11 points).
- p_over Brier vs a flat guess: slightly better 2022-24 (.2492-.2495 vs .2497-.2503), slightly worse 2021.

## Frozen
Plain average of 5 models: ridge (penalty 3000) on all, core and spread/late features; depth-2 boosted trees on all and core.
Bet when |edge| is in the top 20% of the last 600 judged games (starting value 1.498), both teams 5+ games in, cap 40%.
Weights fitted on seasons <= 2024 and stored in model.pkl (KEEP it beside predict.py; refitted if missing).
2025+ is out-of-sample; 2019-2024 output is IN-SAMPLE. About 94% of bets are Overs: mostly a "big spread / late season over" rule.
Chosen because it blends all families, not because it scored best. p_over scale comes from the walk-forward.

## Leak test
All scores and overtimes from date D on were shuffled and noised.
Stored model, D = 2019-01-15, 2020-12-28, 2022-02-08, 2024-01-20: 0 rows on or before D changed.
Weights refitted on seasons <= 2022 from the scrambled file, D = 2022-12-10, 2024-03-01: 0 changed. Later rows did change.
Final script with weights from <= 2022: 2023 117/227 (51.5%), 2024 175/305 (57.4%).

## Expected on unseen games
About 52.5%, plausible range 50-55%: roughly break-even at -110. The features and blend were chosen after seeing all
six seasons' situation tables, so 54% is flattering. Useful as a small nudge, not a stand-alone betting edge.
Facts that mattered most: spread size, time of season, season over/under margin of the teams (regression), home blowout win last game.

Note: a folder ou/.held appeared in a directory listing; it was not opened or read.
