# Vote A
## 1. Agent D's code: no leak found that breaks the rules
Tonight's own box line is never read (every history value is lagged one game or uses earlier dates), last season uses full past seasons only.
Points to know, none blocking:
- feats.py 141-150 (`crowd_`, `back_`, `o_crowd`): sums over players with a row tonight, so it reads who played. Only 24+ projected minutes
  count, which the brief allows. Live it needs a guess per regular: use everyone not ruled out. One wrong regular moves it about 30 minutes.
- feats.py 128-131: "missed" = not in that team's box. A newly traded player "missed" the games before he arrived, so teammates see
  a "regular coming back". Works live, but it is a mislabel. A regular with under 5 games has no row and is not counted.
- leak.py: scrambles box scores and results but never the list of rows, so it cannot test `crowd_`. I checked that part by reading.
- model.py / line 114 constants and params.json curve values come from 2020-2024 together: harmless in size; the seasons to 2024 are
  slightly flattered, the held-back ones are clean.
- adj.py 20: 2020 boosts used to fit the 2021 leg adjustment are in-sample (x0.7). Affects only D's 2021 adj numbers.
Same live limits in my own code: out = regular (24+ min recent average) not playing, up to 41 missed games; waived players linger until faded.
My "top fifth" lean cutoffs were taken over all seasons together; fixed number given below.

## 2. Vote
a) Boost = 1.15 x (A + D) / 2. Best or tied for pts, reb, ast and all points combos (pts 23.5, pra 30.4). Two programs, about 40 s together.
   A+C is a bit better in tpm, stl, blk (0.3 to 0.8), not worth a third program. I may favour my own; the table is the reason.
b) One shared +0.10 log odds on easy overs in pts, pra, pr, pa. Nothing else. On top of (a) it gains 1.7 per 1,000 legs (t 9).
   B's steadiness is real (reb +0.8, ra +1.0, pts/pra +0.6 to 1.0) but the nightly top five hits the same: 92.1 none, 91.9 plus, 92.1 plus with B.
c) Yes, .01 x game lean on pts, ast, pa, pra. It is small (at most 2%, gain 0.1 to 0.3), so do not present it as a big reason.
d) Cutoffs of |boost| after (a), lean / strong lean (made from 2021-2024, 1 in 5 and 1 in 20):
   pts .12/.20 | reb .10/.16 | ast .14/.23 | pra .11/.19 | pr .11/.19 | pa .12/.21 | ra .10/.17
   tpm .12/.19 only if projected 1.0+ threes; stl .13/.21 only if 0.7+; sb .13/.21.
   Without the floor the strong threes leans are non-shooters (typical projection 0.04). Leave out blocks (or .17/.27 with 0.5+ projected).
   Lean side beats line_S: pts 64% / 68% strong, reb 61/65, ast 63/66, pra 67/73, against 50% for the bar. Overs run 53% in pts for everybody.
e) Eight leans, each graded once:
   1 Next scorers (A), pts OVER: top-2 remaining regular scorer, freshly lost 15+ point teammate.
   2 Passer inherits (A), ast OVER: best remaining passer, freshly lost 5+ assist teammate.
   3 Regulars back (D), pra UNDER: teammates' projected minutes x share of last 5 missed adds up to 30+.
   4 Lost his start (D), pra UNDER: bench last game, started at least half of his last 10.
   5 Usual minutes in this role are lower (B), pra UNDER: 9.5%+ below projected.
   6 Threes allowed (A), tpm OVER: opponent allows 4.4%+ more three attempts than average (od_fga3 >= .0428).
   7 Long-run steals better than the bar (B), stl OVER: 10.5%+ above.
   8 Big underdog blocks (A), blk UNDER: underdog by 8 or more.
## 3. Pairs worth telling a parlay builder
- Same player, same direction: pts + threes 1.12 (threes are part of points), pts + reb 1.05, pts + ast 1.03, reb + ast 1.03. Opposite: 0.93 to 0.98, warn.
- Teammates: passer's assists with top scorer's points, 1.02 over / 1.03 under: mention, do not sell. Mixing directions 0.98.
- Everything else (opponents, different games, two teammates' points): call it independent.
