# Agent D: backwards from legs and tickets

Walk-forward: fit on seasons before the test season, test on 2021, 2022, 2023, 2024. Gains are log loss x 10,000 per row against the bar.

## What misses looked like
- After the fact it is minutes. For PRA easy overs, 47% of misses had under 80% of projected minutes (8% of hits did).
  For PRA easy unders, 46% of misses had over 115% of projected minutes (13% of hits did).
- Before tip, the best clue is how many other regulars play beside him. Easy overs (pts/reb/ast/PRA, bar says 77%):
  other 24+ minute regulars total under 60 projected minutes: 84% hit; 150 or more: 75%. Easy unders (bar 76%): 65% and 79%.
- Regulars coming back after missed games: easy overs fall to 72% at the high end, easy unders rise to 81%.
- Lost his starting spot last game: easy overs 73%, easy unders 80%.
- Uneven minutes (spread of last 10 at 30%+ of projection): easy overs 76% against 79% for steady players. No help for unders.

## Gain per stat, seasons 2021 / 2022 / 2023 / 2024 (average, t by date)
pts 165/202/211/170 (188, t 26) | reb 67/102/96/72 (85, t 16) | ast 100/145/145/108 (125, t 20) | tpm 68/76/39/56 (60, t 14)
stl 35/45/58/59 (50, t 13) | blk 25/25/40/46 (34, t 10) | pra 198/258/257/220 (234, t 26) | pr 170/218/222/186 (200, t 25)
pa 197/254/255/212 (230, t 27) | ra 120/166/162/124 (143, t 23) | sb 43/42/64/59 (52, t 12)
Average gain left when a group is taken out (pts, reb, ast, tpm, stl, blk, pra; full = 188, 85, 125, 60, 50, 34, 234):
- teammates (regulars playing, back, out): 90, 47, 45, 48, 40, 31, 111. The largest group for pts, reb, ast and combos.
- opponent allows more or less: 184, 74, 114, 46, 43, 23, 230. Matters most for blk, tpm, reb, ast.
- own season, recent form, last season: 154, 74, 114, 42, 40, 31, 199. Season-long gaps matter more than the last 5 games.
- spread and total: 181, 86, 126, 60, 50, 30, 224. Real for blk (favorites up, underdogs down), nothing for reb, ast, tpm, stl.
- steady minutes, starter, fouls: 180, 77, 122, 55, 48, 34, 221.

## Ideas that did not matter
- Size of the spread (blowout risk) on easy legs: 78% to 79% overs in every group, unders flat too.
- Foul trouble, home/away, back to back, weekend, late season: under 1 point once the rest is counted.
- "Cleared it in 9 or 10 of his last 10": overs hit 82.5% against the bar's 79.8%, but the boost already says 81.8%. About half a
  point per typical step is left over. The raw streak overstates it.
- Hot or cold shooting: near nothing. Opponent regulars out: small.
- Trees instead of a straight-line model: no better for pts and stl, slightly better averaged for reb and ast; not worth it.

## Which leg at the same stated chance (0.74 to 0.76 from the bar)
- Easy overs in pts, pra, pr, pa hit 77%; their unders 74%. The rest are within about a point.
- After the correction, 0.78 to 0.82 legs hit 79% to 81% in every stat and side (blk overs 78%, n 657). No stat is safer by itself.

## Five likeliest legs a night (450 nights with 6+ games)
- All stats: 99.3% against 99.1% for the bar (t 2.1). These are nearly all trivial unders on blocks and threes, so it says little.
- Bar chance 0.72 to 0.78 only: 88.3% against 77.1% (t 10); by season 86.9/89.5/88.3/88.5 against 79.1/75.9/76.7/76.6.
  All five hit 54% against 27%. Three: 71% against 44%. Six: 48% against 22%.
- The very top picks fall 1 to 2 points short per leg of the stated chance (picking the best of many), so quote a little under.

## Tickets and pairs (191 pair rules in pairs.csv)
- Legs from different games: lift 1.00. One leg per game did not help: five hit 52% against 54%, because the legs are weaker.
- Same player, same direction, hits together: pts + threes 1.12, pts + reb 1.05, pts + ast 1.03, reb + ast 1.03. Opposite directions
  0.93 to 0.98. Points contain threes, so that one is partly built in.
- Three players x pts + reb: all six hit 44% against 40% expected if independent.
- Teammates: top passer's assists + top scorer's points 1.016 (over), 1.029 (under); + top shooter's threes 1.012 and 1.025.
  Mixing directions 0.98 to 0.99. Two teammates' points unders 0.989. Two top rebounders: nothing.
- Opponents: both top scorers over 1.010, both under 1.023, one each way 0.983. Close, fast games did not add to it (n 386).
- Every lift outside one player's own legs is under 3%, except small slices. Choose better legs first.

## Frozen
- boost: one ridge model per stat, fitted on 2020-2024, multiplied by 0.92, capped at +/-0.40. Weights in weights.json.
- adj: overs for pts reb ast tpm pra pr pa ra, unders for pts pra pr pa, multiplied by 0.9. All other legs 0: no proven gain.
- predict.py takes about 12 seconds. Leak test passed on 2020-03-01, 2021-02-10, 2022-11-20, 2024-01-15, 2024-04-05.

## Count of variants: about 2,800
1,903 single looks (stat x feature x mean/over/under), 462 repeats after the boost, about 170 model and drop-one fits, 191 pairs,
63 ticket pools, a few dozen bucket tables. Bar for belief: about t 4.5 and the same sign in both halves. All 8 leans have the same
sign in both halves; 'Fresh starter' (t 4.0) is just under that bar.
Not a clean test: features and settings were chosen while looking at the same 2021-2024 results, so expect some loss.

## Expectation on unseen games
70% to 90% of the gains above; ticket legs at bar chance 0.72 to 0.78 near 86% to 88%. It needs the final list of which regulars play.
Without that list, expect about half the gain in pts, ast and combos.
