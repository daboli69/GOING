# Agent C: machine learning on everything, side by side
Seasons 2020-2024 only (2019 box scores as history). `full/`, the web, the repo and other agents' folders were not opened.
## What was built
- 127 pregame features (feats.py): recent, season and career rate of every stat against the projection; shots, free throws,
  turnovers; shooting luck; minutes level, trend, swinginess, starting role; what opponents, opponents x position and own team give
  up or produce against projection; pace; spread, total, implied points against the usual; regulars out (new, long-term, by
  position) and regulars back; rest, games in 7 days, home, experience, new team.
- Models use log(base) as offset and negative binomial weights, trained on earlier seasons, tested on the next.
## All variants (about 1,260)
127 single features x 7 stats (889); 56 five-way cuts (14 features x 4 results); 304 model fits scored by stat; 14 single rules.
The 304: constant, 4 ridge strengths, 2 boosting sizes, boosting on top of ridge, minutes model x rate model, blends, two rescalings,
compact models of 3/6/10/15/20/30 features with and without boosting, combos from parts or direct, 10 group removals, 34 safe-leg
corrections. With that many ideas a single feature needs about |t| > 4.2; every lean kept is past 5.
Model sizes and blends were chosen by looking at 2021-2024 as a whole, so the gains below are slightly flattering. Features inside
each model were picked only from earlier seasons.
## Result, walk-forward (log loss gain x 10,000 per row, t by date, then 2021/22/23/24)
pts 121 t21 (105 107 149 121) | reb 70 t16 (49 80 81 67) | ast 78 t17 (54 87 92 75) | tpm 64 t15 (64 72 55 66)
stl 55 t14 (37 51 59 71) | blk 46 t13 (28 40 54 61) | pra 154 t23 (127 145 185 157) | pr 135 t22 | pa 144 t22 | ra 102 t20 | sb 58 t14
Top tenth of boosts, actual/base: pts 1.13, reb 1.11, ast 1.14, tpm 1.15, stl 1.31, blk 1.31, pra 1.12. Bottom tenth: .86 .89 .85 .49
.84 .78 .87 (tpm bottom tenth is mostly near-non-shooters).
Boosts are if anything too small (slope about 1.0-1.2); not scaled up, on purpose.
## Complex or simple?
- Points: ridge 120, boosting alone 106, both averaged 126. Same pattern in every stat: boosting alone loses or ties, the average adds 1-10%.
- Compact is close to full: 10 features give 93 of 120 in points, 6 give 51 of 53 in steals and 42 of 40 in blocks.
- A shared minutes model times rate models: no better than direct (117 v 120 points, 81 v 81 assists).
- Combos: adding up the parts beats a direct combo model with the same method (pra 159 v 158, so basically equal and simpler).
## What matters (permutation loss on 2024, model fitted to 2020-2023; groups shuffled together)
pts: opponent 100, minutes trend 97, recent rate/shots 88, spread/total 21, regulars out/back 19, own team 17, shooting luck 14
reb: minutes trend 56, opponent 38, long-run rate 18, recent rate 17, own team 6, regulars 4, spread/total 4
ast: opponent (by position) 54, recent rate 45, minutes trend 38, own team 11, spread/total 8, long-run 7
tpm: recent threes and attempts 139, opponent (threes allowed) 47, minutes 27, long-run 27, luck 6
stl: long-run rate 43, opponent 28, minutes 5, regulars out 5, everything else about 0
blk: opponent 37, long-run rate 34, minutes 13, spread 11, regulars 6, everything else about 0
Same sign in all five seasons and picked every time: pts f_pts, ms, ores_pts, blow_f, start_chg; reb mc, ms, ogres_reb, f_reb, opace;
ast ogres_ast, f_ast, ms, tres_ast; tpm ofga3, tpa_f, s_tpm, f_tpm; stl c_stl, ores_stl; blk ores_blk, c_blk, spr.
Surprise: teams whose recent games were blowouts (blow_f) have regulars who do 3-4% more than projected, in every season.
A regular returning costs his teammates about 3-7%.
## Popular ideas that did little once the rest is counted
- Rest and long rest: next to nothing in pts/ast/tpm/stl/blk. Back to back costs a bit of rebounding only (5 of 5 seasons, t -5).
- Home, new team, late season: about 1%, or not steady. Regulars out: the bar already counts most of it; it slightly overdoes
  rebounds and top scorers; steals get a small lift.
- Expected blowout tonight: no effect on points (assists slightly up, 5 of 5 seasons). Hot three point PERCENTAGE fades; hot three point ATTEMPTS carry on.
- Steals and blocks: recent streaks are worth nothing, the multi-season rate is what counts.
## Safe legs
Five likeliest easy legs a night over 593 nights (one per player), 2021-2024:
all legs: bar 98.5%, mine 99.1% (t 3.2, all four seasons up), nearly all threes/blocks unders on non-shooters, so not much use.
big stats only (pts reb ast and combos): 90.7% to 92.5% (t 3.2), all five hit 60.9% to 68.0% of nights.
big-stat overs: 90.5% to 92.3% (t 3.4), all five 60.5% to 67.5%. All overs: 90.8% to 91.5% (t 1.1, not proven).
Within one stat the lift is larger: pra overs 77.3% to about 86.5%, points overs 81.4% to about 86%.
Corrections kept (adj): the bar undersells easy overs in points and points combos (77.2% hit, bar says 75.3%), and players with swingy
minutes are less safe on overs. Two numbers per leg type. None for steals, blocks, sb.
Caution: the bar says 50.0% at line_pts but overs hit 53.2% of the time for everybody (pra, pr, pa 52.8%). Judge the points
leans against that, not against 50% (over_rate_all_rows in leans.csv).
## Frozen
Per stat half ridge (pts, reb, ast 30 features; tpm 15; stl, blk 10) and half boosting (400 trees of 6 leaves) in model.npz, boost
capped at +-0.6; combos from the parts. lib.py reads the count-distribution values from params.json one folder up, which must stay there.
predict.py takes 36 s on five seasons, so about a minute on eight. `why` comes from the ridge half only, so it is a guide.
Leak test: results, starter flags, bench appearances (some bench rows deleted) and scores scrambled on and after 2020-01-15,
2021-03-10, 2022-12-14, 2024-02-07: output for dates up to and including each was identical.
In live use it needs tonight's active list for regulars (who sits out, who is back).
## Expectation on unseen games
About 80-90% of the walk-forward gain: pts ~100, reb ~60, ast ~65, tpm ~55, stl ~48, blk ~40, pra ~130. Big-stat top five
about 1-2 points better than the bar. That is a lean, not certainty.
