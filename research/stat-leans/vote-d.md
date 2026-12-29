# D's vote (checked agent A's code; tests below use the four oof.csv files, seasons 2021-2024)
## 1. Agent A: no real leak in predict.py. Things to know
- a/feats.py:55-63: who is out or back comes from tonight's box (did_not_play), but only for regulars (24+ recent minutes, 3+ games). The brief allows this.
  Live it must come from the injury report. A healthy regular who dressed but never played counts as out here; no report shows that.
- a/feats.py:57-63: a player leaves a team's roster only when he shows up in another team's box. Traded, waived or
  season-ending players stay "out" for up to 41 team games (fading). Live code must copy this or drop them in both places.
- a/feats.py:38-48: games come from players.csv. Tonight has no box, so every teammate and opponent feature stays 0.
  Live needs stand-in rows for tonight: each regular of both teams, marked playing or not.
- a/feats.py:145-189: all updates wait until the day is done. Good. model.py PAR is the shared bar's curve, fitted on 2020-2024 (all four of us).
- a/study.py:7 and a/leans.py:3: lean ratios divide by the whole season's total. leans.py:5: "top fifth" is a quantile over all five seasons, no number given.
  Descriptive only, but those two leans need a fixed number first. a/leak.py flips bench players only, so it cannot test regulars.
- My own (D): d/feats.py "crowd" counts regulars from rows.csv, meaning those who played with 5+ games and 24+ projected minutes. Live needs the same gate.
## 2. Vote
a) A + D, plain average x 1.15. Best or tied for pts, reb, ast and combos (pra 30.4 against 28.8 for A alone or A+C). Adding C gives 0.3 more in threes and 0.4 in blocks, less in points and combos:
   not worth a third program. A alone is the fallback if only one can run.
b) D's adj_over / adj_under as they stand (d/predict.py runs anyway). Leg log loss gain x10,000 on top of A+D:
   overs pts 23, pra 20, pr 17, pa 20, ra 11, reb 8, ast 6, threes 3; unders pts, pra, pr, pa 6 to 8. Summed over legs: 136.
   B's steadiness + 0.12 on pts/pra/pr/pa overs: 128, needs B's program, hurts threes unders. Constant 0.10 alone: 65.
   If you want one number only: +0.12 on easy overs in pts, pra, pr, pa (0.10 gives 14 to 17 each, 0.14 about 1 to 2 more).
c) No. About 0.1 to 0.2 on top of 12 to 28 (t 3 at best, chosen among 11 stats). Show the game lean beside the player instead.
d) Cutoffs on the final boost (A+D x 1.15), lean / strong lean:
   pts .12/.21, reb .10/.16, ast .14/.23, threes .12/.19, stl .14/.21, blk .17/.27, pra .11/.19, pr .11/.19, pa .12/.21, ra .10/.17
   Show ast only at projection 1.5+, threes 1.0+, steals 0.6+, blocks 0.5+ (else it is all non-shooters). Leave out stl+blk.
   What they did (over rate at the half-point line, strong up / lean up / everyone / lean down / strong down):
   pts 74/69/53/42/34, reb 65/59/50/40/35, ast 70/63/50/39/34, threes 63/58/50/42/39, stl 60/57/52/45/40, blk 57/55/48/42/36, pra 76/70/53/38/29.
   Blocks "strong up" is only 227 cases: show blocks as "lean" at most.
e) Eight leans, rules exactly as written in each leans.csv:
   1 Passer inherits, ast (A)   2 Next scorers, pts (A)   3 Regulars back, pra, under (D)   4 Usual minutes in this role are lower, pra, under (B)
   5 Getting more shots, pts (B)   6 Long-run steals are better than the bar, stl (B)   7 Opponent gives up threes attempts, tpm (C, fixed 8% cutoff)
   8 Big underdog blocks, blk, under (A)
   Compare pts and pra with the everyday over rate (53%), not 50%.
## 3. Pairs to tell a parlay builder (lift = both hit / expected if independent)
- Yes, same player, same direction: pts + threes 1.12 (partly built in), pts + reb 1.05, pts + ast 1.03, reb + ast 1.03. Warn on opposite directions: 0.93 to 0.98.
- Yes, small: top passer's assists + top scorer's points, over/over 1.016 (t 5.6), under/under 1.029 (t 6.3).
  Top passer's assists + top shooter's threes 1.012 (t 4.9) and 1.025 (t 6.9). Opposing top scorers both under 1.023 (t 4.1).
- Mention only as a mild warning: passer over with scorer under .985, and the reverse .977; opposing top scorers one each way .983.
- Do not tell: opposing scorers both over (1.010, t 2.7), fast or close games (n 386), two rebounders, spreading over games (1.00).
- These lifts are for easy legs and were picked from 191 rules. Books price same-game parlays for this, so say "tend to hit together", not "value".
