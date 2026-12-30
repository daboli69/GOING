# Players-only winner forecasts

What is frozen: predict.py (about 25 s; 36 s with `morning`).
- Player value = box-score value per minute (league-average shrinkage worth 600 minutes, 250-day half-life, the summer
  counts as 60 days) + a personal correction. Both are learned together, date by date, from game margins: 24 shared
  weights (14 box stats, minutes a game, usage, efficiency, new player, new team) and one correction per player that
  starts at 0, keeps 80% over the summer and moves with him to a new team.
- Projected minutes: small tree model on earlier minutes, role, absences, who else is available, and tonight's starters;
  capped at 40 and scaled to 240 a team.
- Home court and back-to-backs are constants. 20% of the shooters' three-point luck is taken out of past margins.
- Margin to chance: one logistic curve. No betting line is read.
- Seasons 2020-2024 in the output are true walk-forward (fits use earlier seasons only); 2019 uses a fixed curve. The
  settings were chosen on 2021-24, so those years are slightly flattering. From 2025 all shared weights, the minutes model
  and the curve are frozen on 2019-24; only player states and league averages keep updating.

Winners % / log loss / Brier, by season (favorite = closing line)
| season | full | morning | favorite |
|---|---|---|---|
| 2020 | 66.0 / .6169 / .2139 | 67.0 / .6177 / .2145 | 67.0 / .6074 / .2095 |
| 2021 | 64.5 / .6214 / .2168 | 63.0 / .6353 / .2225 | 65.8 / .6183 / .2152 |
| 2022 | 67.6 / .6030 / .2080 | 65.9 / .6166 / .2138 | 68.0 / .6043 / .2085 |
| 2023 | 65.0 / .6308 / .2199 | 62.4 / .6421 / .2253 | 66.0 / .6230 / .2164 |
| 2024 | 68.3 / .5849 / .2003 | 68.8 / .5947 / .2043 | 68.6 / .5814 / .1987 |
| 2021-24 | 66.4 / .6096 / .2111 | 65.1 / .6218 / .2163 | 67.2 / .6064 / .2095 |
Average margin error 2021-24: 10.50 full, 10.66 morning, 10.40 line. Gap to the favorite: 0.7 winners per 100
(standard error 0.4). The two disagree on 433 of 4,771 games; this model wins 46% of those.
Calibration 2021-24: slope 0.99 full, 0.98 morning (1 = right, below 1 = too extreme). Said 75% -> won 77%; said 84% -> 84%.

A leak found and closed: "minutes > 0" is not only pregame news. Deep-bench players get in when games are decided: about
1.8 per game in games settled by 5 or less, 5+ in blowouts, in blowouts the winner uses more of them. Using it for everyone
gave 66.8% / .6089, which no live forecast could repeat. The frozen version believes tonight's list only for regulars
(12+ minutes a game) and starters; deep-bench players follow the morning rule. This costs about 0.4 winners per 100.
Other approaches using the same list should be checked for this.

Leak test: results, box scores, lines on and after D scrambled, plus who played and started after D (and on D for morning).
Largest change for dates <= D: 0.000000 on 2019-12-15, 2022-01-20, 2023-10-24, 2024-02-10 (the last two with weights
frozen at 2022, as in later seasons) and 2023-03-01 (morning). Freezing at 2022 gave nearly the same 2023-24 results (64.8/68.8%).

Variants tried: about 130 (5 minutes projections, 14 box-only, the rest settings of the full model).
What helped, 2021-24:
1. The personal correction learned from margins: box score alone 65.5% / .622, with it 66.5% / .612.
2. Learning weights from projected instead of actual past minutes: .613 to .611.
3. Knowing who sits: morning to full is 1.4 winners per 100 and .012 log loss.
4. Usage, efficiency, new-player and new-team inputs: about .001. Stronger shrinkage of weights: under .001.
What did not help: faster or slower box-score half-lives, recent form, big-man/guard stats, returning-from-injury flags,
moving home court, rest beyond back-to-backs, capping blowouts, letting values drift daily, removing more
shooting luck, scaling chances by uncertainty, averaging 3-8 versions. Tonight's starters improve the minutes
projection (error 4.4 to 4.2) but not the winners.
Limits: rookies and debuts start as an average newcomer; the morning version misses players in their first game for a
team; deep absences seen only as "missed 2 straight".

Expected on unseen games: 65.5-66% full (range by season 63.5-68.5), log loss .610-.618, 0.5-1.5 winners per 100
behind the favorite. Morning: 64-65%, about 2 behind.
