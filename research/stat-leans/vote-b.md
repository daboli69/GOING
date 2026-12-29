# Vote of agent B (checked agent C)
## 1. Leaks and errors in C
No leak found. My own test at 2023-01-18 (all box lines of players who played shuffled among themselves, regulars too, starter flags,
scores, results scrambled from that date on): output up to and including the date identical. Weights, feature choice and leg
corrections in the walk-forward use earlier seasons only (freeze.py 13-28).
Problems, no leak, but they matter live:
- **Who is out is mostly missed.** feats.py 66-74 finds outs only among players LISTED as did-not-play in tonight's box. Of 4,255
  first missed games of 24+ minute regulars, only 28% are listed (20-25% since 2022; count includes a few traded players). The rest
  are neither out nor counted: line 154 adds a miss only for listed players, so `back` (74, 139-141) also misses most returns. This is why
  C finds absences unimportant while A and D find them the biggest group. A compares with the team's roster instead (a/feats.py 55-64).
- Live trap: if we feed the injury report in as did-not-play rows, C sees about 4 times as many outs as it was trained on. Its out/back
  columns must be built the same way as in training, or set to 0 (untested).
- `back` counts anyone listed and not marked did-not-play, before we know he plays (640 such rows in the file have no minutes).
- feats.py 79 and 164: a missing closing spread or total would turn the team's average into NaN for the rest of the season
  (none missing here; a live file may have them).
- Small: lib.py 5 opens ../params.json: breaks if the folder is moved. leak.py 13-15 only scrambles bench players under 18 minutes.
- Shared by all: rows exist only for players who played, so late scratches are not tested. A and D lean hard on the true list of who
  plays (d/feats.py 141-150 reads it from tonight's rows). Live gains fall when that list is a guess; nobody has measured how far.
## 2. Vote
a) **(A + D) / 2 x 1.15.** Two programs, no trees. pts 23.5, reb 12.5, ast 16.7, pra 30.4: best or level with the best mix in the big
   stats; only tpm, stl, blk gain 0.2-0.4 from adding C. My own boost adds nothing on top. Boosts of the mix must be recomputed when a
   regular's status changes, and marked "waiting for lineups" while a regular is questionable.
b) **D's leg corrections as they are** (adj_over, adj_under from d/predict.py), nothing from B or A. Gain on top of the mix, all legs, x1000:
   shared +0.1 on overs 0.34, mine 0.44, mine plus +0.1 0.65, D's 0.71 (t 10.7). D runs anyway and brings the average chance closest to the hit rate
   (pts overs says 76.4%, hit 77.1%; pts unders says 73.3%, hit 73.4%). Top five a night: no clear winner. If one number is wanted: +0.1 on easy overs in pts, pra, pr, pa.
c) **No.** The gain is 0.09-0.27 on top of about 20, and 11,007 rows lean Over against 1,114 Under, so it mostly lifts everyone. Show the game
   lean beside the player as a note. Player leans do not predict the total (t 1.0), so do not build total leans from them.
d) Cutoffs of |boost| for (A+D)/2 x 1.15, 1 in 5 / 1 in 20: pts .12/.21, reb .10/.16, ast .14/.24, pra .11/.19, pr .11/.19, pa .12/.21, ra .10/.17,
   stl .155/.25, sb .13/.21. tpm .12/.19 only with projection 1.0+, blk .17/.265 only with projection 0.5+ (otherwise the list fills with
   non-shooters). Lean/strong actual vs bar: pra 1.17/1.33 up, 0.86/0.75 down. Leave out sb (say stl or blk) and steal/block easy legs.
e) Single leans, exact rules in the named leans.csv:
   1 Passer inherits, ast over (A). 2 Next scorers, pts over (A). 3 Regulars back, pra under (D).
   4 Usual minutes in this role are lower, pra under (B). 5 Usual minutes in this role are higher, pra over (B).
   6 Getting more shots, pts over (B). 7 Long-run steals better than the bar, stl over (B). 8 Threes allowed, tpm over (A).
## 3. Correlated legs worth telling a parlay builder
- Yes, same player and same direction: pts + threes 1.12 (partly built in), pts + reb 1.05, pts + ast 1.03, reb + ast 1.03. Warn on opposite
  directions: pts over + threes under 0.94, pts over + reb under 0.96.
- As a small note only: top passer ast + top scorer pts, both under 1.03, both over 1.016; passer + threes shooter 1.01-1.025; avoid mixing (0.98).
- Nothing for opponents, two teammates' points or rebounders: under 2.5%, mostly under 1%. Different games: 1.00.
