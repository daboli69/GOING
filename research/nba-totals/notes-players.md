# Approach B "Players": who plays, who is missing

Files: predict.py (frozen, only file needed), leak.py (leak test), feats.py/fit.py (build + walk-forward), t1.py/t2.py/t3.py/t4.py (experiments).
t1-t3 were run with "regular" = 15+ projected minutes; feats.py now uses 20, so rerunning them gives slightly different numbers.

## How it works
Each player carries projected minutes and per-minute production from earlier games only. For tonight the men who play are
added up, and regulars (20+ projected minutes) who don't play are counted as missing: points, assists, threes, blocks,
steals; newly out (played last game) or long out; new starters; line-up changes against the last 10 games.
Only the regulars' and starters' status is read from tonight's list. Whether a bench man got in can give away a blowout, so that is ignored.
First cut-off (15 minutes) showed a trace of this problem (regulars available vs. margin surprise, t about 3), so it was raised to 20.

## What was tried: about 200 looks
- 51 single facts at 15 minutes, the same 51 at 20, 9 more specific ones at three cut-offs (27), 30 yes/no situations, 9 small regressions.
- 33 walk-forward models: 23 in the first round (ridge, boosting, trees on 17 groups of facts), 9 in the second, then the frozen rule.

## What player news does beyond the closing total (2019-24, 6,036 games after each team has 10)
- Newly missing shot blockers: strongest. About +1.4 points over the line per block per game missing (t 4.8; the best of
  51 facts would reach only about 3.1 by luck). Right sign in all six seasons, tiny in 2020 and 2021. Holds without overtime games.
- Long-missing blockers: nothing clear (t 0.8). The market has caught up by then.
- Newly missing regulars and new starters: slightly over (t 3.9 and 3.3). Mostly the same games as the blockers; weak in 2020-21.
- Missing scorers: no under value. The line is not too high when scorers sit; if anything the game goes over.
- Missing ball handlers, returning players, top scorer out: nothing.
- Players' own over/under history and with/without history: nothing (t -1.5 and 1.1 at the 15 cut-off).
- Added-up player points or top players' points+rebounds+assists against the line: nothing.
- Big spreads also lean over (t 3.9). That is not a player fact; it is a control and carries part of the result.

## Frozen rule
Ridge regression (penalty 300) on 24 facts with |t| > 1.7 in training. The fact picking was repeated inside every
walk-forward step. Bet when the raw score is in the strongest 25% of training games (raw 1.61 points or more), max 40% of a season.
Printed edge = raw score x 0.55, because raw scores were about twice too big. Weights come from 2019-24, so output
for those seasons is in-sample. Chosen because it was best or near best AND picked its facts without seeing the test season.

## Walk-forward result (fit on earlier seasons, bet on the next)
| season | bets | won |
|---|---|---|
| 2020 | 227 | 60.4% |
| 2021 | 292 | 51.4% |
| 2022 | 348 | 55.7% |
| 2023 | 310 | 56.5% |
| 2024 | 332 | 54.5% |
| all | 1,509 | 55.5% (95% range 53.0-58.0), +5.9% per bet at -110 |
Overs 76% of bets (55.3%), unders 56.0% on 359. All games, no filter: 52.6%.
Shuffling results within seasons and repeating the procedure 300 times never matched it (shuffled average 51.0%).
That shuffle does not cover my choice among 33 models or the design choices made after seeing all six seasons
(the 20-minute cut-off, the block facts). The other models hit 53-56% on their top picks.
A one-line control using only the spread did about as well (55.5% on its top 30%), so player news adds only a little to it.

## Leak test
Scrambled all scores, overtimes, minutes and stats from date D on (who played kept for D, scrambled after D).
8 dates, Jan 2019 to Mar 2024: 0 predictions changed on or before D; later ones did change. Full run takes 5 seconds.

## Expectation on unseen games
53% on bets, plausible range 50-56% over a couple of seasons: close to break-even (52.4%), not a proven money maker.
Reasons: many looks, a choice made with hindsight, 3 of 4 bets are overs, and the blocker effect was smaller in 2024 than 2022-23.
Needs final inactives: part of the edge may be news that arrived just before or after the recorded close, which nobody could bet.
