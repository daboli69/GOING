# Fanatics TD Jackpot: refit and new forward tests

Written December 23, 2026, before any fitting. What was already known: the public forward-test totals for December 10 to 21 (590 legs, 18.9% stated, 22.5% scored; teammate pairs 1.34 times independent, opponents 1.47). No other cut of the data had been looked at. Those games are therefore not a clean test of anything fitted here. The clean test starts December 24.

## A. Diagnosis (no pass rule)
1. Stated against actual by week, with errors clustered by game.
2. League scoring: offensive player touchdowns against what the closing lines imply, by week.
3. Pairs again, after scaling each leg so single chances match what happened. If both ratios then fall near the model's 0.90 and 1.03, the pair failure was the single-leg failure counted twice.

## B. Leg chance
Data: latest pregame Kalshi price per player and game, graded, November 15 to December 21. Candidates:
* C0, now: Yes ask less 0.10 log-odds.
* C1: Yes ask as it is.
* C2: midpoint of the Yes and No asks when they are 6 points or less apart, else C0.
* C3: C2 plus a constant. C4: C2 with a constant and a slope.

Scored by log loss, leaving one week out, compared with C0 by a game-clustered t.
Rule: adopt C1 or C2 only if it beats C0 with t of at least 1.0 and is not worse on average error. Adopt C3 or C4 only if it beats the better of C1 and C2 with t of at least 2.0. Otherwise keep C0. A short run of high scoring is not a reason to add a constant.

## C. Same-game model
Refit team touchdowns on implied points, the number of tries, and the link between the two teams on 2019 to 2024. Score on 2025 and 2026.
Rule: adopt the refit only if its held-out likelihood beats the current constants with a game-clustered t of at least 2.0. Otherwise keep them.

## D. New forward tests, games from December 24, 2026
The old rules ignored that legs in one game rise and fall together, so a correct model could fail them on two high-scoring weeks. The new ones do not.
1. **Leg chances.** Ready at 600 legs and 40 games. Pass: the average gap is within 2 points. Fail: the gap is over 2 points and its 95% range, clustered by game, excludes zero. Anything else: Unclear, keep collecting.
2. **Same-game scoring.** Ready at 600 teammate pairs and 40 games. Ratios are taken after scaling for the single-leg gap, so this tests only whether players score together. Pass: the teammate and opponent ratios are each within 0.10 of the model's, or their 95% ranges, resampling games, contain it. Fail otherwise.
3. Four-ticket sets, price freshness and Fanatics pricing: unchanged, restarted.

The December 10 to 21 failures stay on the page as the old model's record.
