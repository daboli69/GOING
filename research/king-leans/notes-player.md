# Search D: the player himself
Question: do his own numbers say he will beat `proj`, or lead the night more than `chance` says? (proj 25+, 25,928 rows, 2019-24)

## Main finding
`proj` uses this season's PRA per minute (his recent minutes count, his recent scoring rate does not) and ignores last season.
His long form (all earlier games, last season included, a game's weight halving every 10 games) fixes most of that.
This is mostly a better projection, not a secret about the player. The size (t = 20) looked like a leak, so I recomputed it by hand
from strictly earlier dates: same numbers. The gain is largest in the first 15 games and small, but still there, after 40.

## What held up (all six seasons same sign unless noted; sizes in leans.csv are pra - proj)
- Long form 2+ PRA above proj: +2.0. Two or more below: -1.9.
- Shooting luck: threes going in above his own long-run rate this season: -0.9; below it: +0.85. Twos and free throws: same, weaker.
  The lucky side was close to zero in 2024 (-0.02). For the top ten the unlucky side is not clear (+0.4, t 1.5).
- Bigger share of team plays lately (+3 points): +1.5. Smaller: -0.7 (not in 2023: +0.1).
- Huge last game (+15 on proj): +1.5, and about +1.1 after long form is counted. It does carry on. 20+ is no better than 15+.
- Early season (<30 games) with a better last season: +1.9. All of it is inside long form; no extra left (-0.3 in the first 15 games).
- All together, forward tests: explains 2.0% of the misses (1.6, 2.0, 2.6, 1.7, 2.3% in 2020-24; top ten 1.9%).
  Edge +2 or more: +2.8 (n 1,449). Edge -2 or less: -2.7 (n 1,227). Edge within 1: 0.0.
These rules overlap. Do not add them up; use `edge`.

## Is `chance` right? It is too flat
Led / expected: place 1 1.29, places 2-3 1.20, 4-5 1.00, 6-10 0.94, 11-20 0.69, 21+ 0.57 (old and new half agree, 6-10 aside).
- Volatile against steady (top ten, by thirds): steady 1.18, middle 1.11, volatile 1.08. No bonus for volatility.
- Bigs against guards/wings: place 1 bigs 1.39, small 1.19, but the gap turns round between halves; adding position made forward tests worse.
- Players with many earlier 50+ games lead more (1.30), as do triple-double types (1.31) and those who led often (1.30). Most of that is
  the flat `chance`, because they are the top names. A little is left (t 2.4-2.6 as the best of 21 tries, so not proven); used at half weight.
- Forward test 2021-24: log score +0.055 a night (t 4.5, better in all four seasons). Picking the top name each night:
  26.4% led against 24.4% by `chance` (587 nights, a different name on 16%). That gap alone is well within luck.

## What did not matter (after long form)
- His own splits. Seasons before against the next season: home/away r 0.10, high/low total 0.09, late tips 0.12 (all weak, t 1.5-2.2),
  favorite/underdog -0.05, rest -0.04, big spread -0.04, weekend -0.04, back-to-back 0.05. Home was the only one that helped a forward
  test, by a hair (2.32 to 2.35%); all eight together made it worse (2.20%).
- Led the last game: -0.3 (t -0.8). The top names win again because they are the top names.
- Volatility, skew, free-throw dependence, threes attempted, minutes trend, foul rate.
- Career stage as far as the data shows it (it starts in 2019), and "rises or fades late every year".
- Hot because of lucky shooting: -0.5 (t -2.0, not significant). Hot with 3+ more shots a game: +0.7 (t 3.3), but -0.2 in 2021.
- Pure scorers -0.3, playmakers +0.2: neither clear. Triple-double types +0.6 (t 3.0) but uneven: 1.4, 0.5, 0.0, 1.4, -0.2, 0.8.
- Teammates' hot shooting: makes slightly worse next time (-0.2 per typical step, t -3.0). Too small to use.
- First 15 games: -0.5 against the rest, but 2021 and 2024 disagree.
- Boosted trees did not beat the simple weights (1.9% against 2.0%; the average of both 2.1%).
Seen but left to other teams: total, home court, rest gap.

## Variants tried: about 410
about 231 single measures and groups (most before and after long form), 39 combined models, 30 lead models, about 85 `chance` cuts,
8 split-repeat tests, 13 plain rules, plus a few checks. False discovery rate taken over the 230 tests after long form: 91 below 10%, most of
them the same few ideas in other clothes. Frozen parts: q at or below 0.01, except lucky free throws (0.14), kept as part of the luck group.
## Frozen
Edge: 8 inputs (long form, proj, three luck terms, last game, usage trend, season usage), ridge weights from 2020-24, cut by 10%.
Lead: chance to the power 1.14, plus edge (0.12 log per PRA), plus half the 50+ history weight, set so each night adds to 1.
`why` is blank when the edge is under 0.5.
## Expected on unseen games
About 1.5-2% of the misses explained; edge +2 or more about +2 to +2.5 PRA, -2 or less about -2 to -2.5.
Place 1 leads about 1.15-1.3 times as often as `chance` says. A single game still misses by about 9.4 PRA, so this is a small push.
Caution: I chose the inputs after looking at all six seasons, so the forward numbers above are a little flattering.
## Data and leak notes
- 2020-03-01 Golden State has two games on one date (results mixed up). Left out of tests; predict.py keeps one line per player and date.
- On 11 nights nobody in candidates.csv is marked as leader; left out of lead tests.
- Leak test: results on and after five dates scrambled (2019-24); all rows on or before each date came out identical. Runs in 2 seconds.
