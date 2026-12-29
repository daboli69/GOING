# Vote of C (read B's code; also ran all four predict.py on 2024-02-07 with that night's box removed)
## 1. Leaks and errors
B: no leak found. Box rows only while dates[j] < d (feats.py:62), bar history only from rows before d (feats.py:71), no use of tonight's roster.
With tonight's box deleted its output is identical, so it is the easiest one to run live. B counts nobody as out or back. Small points:
- posrates.csv uses all of 2019 and 2020 (model.py:13): 2020 training rows see their own season's position averages. Tests from 2021 on are clean.
- shape weights are fitted on in-sample boosts (core.py:24). Settings (LAM 8000, 0.9, feature sets) were picked on 2021-24, as B says.
- ctx_ medians use the whole file (model.py:78), but no ctx_ column is in the frozen model.
- a past row with a blank result makes that player's bar history blank from then on (feats.py:72); core/model then puts in 0 silently.
Live inputs of the others, seen in the same run:
- A: any regular not marked as playing in tonight's box counts as OUT (a/feats.py:55, 63). Without tonight's box the mean pts boost shifts by
  +0.08 (biggest change 0.33); with only the DNP rows present by +0.29. The live job must write one row per expected ACTIVE player.
  This is known before tip only if it comes from the injury report. It is not a leak in my view, but it is A's main dependence.
- D: reads who plays from tonight's rows.csv ("crowd", "back"; d/feats.py:141-150). rows.csv must hold only expected actives.
- C (mine): only DNP-flagged regulars count as out (c/feats.py:73). In 2024 I counted 457 such regular absences and 2,568 regulars absent from the
  box altogether whose latest team was still this one. So my teammate signal misses most absences; that is a likely reason A and D beat me. Blank past results also poison my
  team and opponent sums (c/feats.py:144-145). D counts a blank past result as 0 (d/feats.py:108). Drop ungraded past rows first.
## 2. Votes
a) A+D averaged, stretch 1.15. Best on pts, ast, pra, pr, pa; ra 20.6, reb 12.5; positive in every season. A+C x1.15 is better on threes, stl, blk by
   0.3 to 0.8 only, not worth a third program. My model is left out. The stretch was chosen on the test seasons.
b) Use D's own adj_over/adj_under (d/weights.json): no extra program. On top of A+D x1.15, log loss gain x10,000 (shared +0.10 / B / D):
   pts over 16.5/15.3/23.0, pra over 16.8/12.4/19.5, pa over 16.9/13.1/20.0, ra over 0/10.3/11.2, pts under 0/1.2/7.5.
   Second choice: +0.12 on easy overs in pts, pra, pr, pa. Neither clearly improves the nightly top five (all 91.8% to 92.2% on big stats).
c) No. It adds 0.1 to 0.2 on a base near 20. Show the game lean beside the player lean instead of inside the number.
d) |boost| after a), lean / strong lean; projection floor in brackets, since below it big boosts are only level corrections:
   pts .12/.21, reb .095/.155 (3), ast .135/.23 (1.5), tpm .125/.195 (1), stl .135/.21 (.7), blk .17/.265 (.5), pra .11/.19, pr .11/.185,
   pa .12/.205, ra .10/.17, sb .12/.19 (1). 2021-24 line overs: pts lean up 69%, down 42%; strong 74% and 34% (all rows 53%).
   No stat left out, but blk only above its floor (40% of rows). Without the floor strong threes are 0.1-type projections and mean nothing.
e) Eight, rules exactly as in the owner's leans.csv: 1 Next scorers (A, pts over) 2 Passer inherits (A, ast over) 3 Bench loses room (A, pra under)
   4 Usual minutes in this role are lower (B, pra under) 5 Getting more shots (B, pts over) 6 Long-run steals better than the bar (B, stl over)
   7 Threes allowed (A, tpm over) 8 Tough opponent assists (D, ast under). Grade 1 and 5 against 53% overs, not 50%.
## 3. Pairs worth telling a parlay builder
Same player, same direction: pts+threes 1.12, pts+reb 1.05, pts+ast 1.03, reb+ast 1.03. Warn on opposite directions of pts+threes (.93-.94), pts+reb (.96).
Overlapping combos (pts with pra) are partly the same bet: do not sell them as extra support. Teammates: only a small note for top passer assists + top
scorer points (1.016 over, 1.029 under). All others, opponents and different games: treat as independent.
