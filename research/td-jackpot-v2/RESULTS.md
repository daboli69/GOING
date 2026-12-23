# Fanatics TD Jackpot refit: results (December 23, 2026)

Rules: PREREG.md, committed before any fit (6ed6812a). Scripts: `legs.py`, `scoring.py`, `pairs.py`. Data: 1,694 graded Kalshi Anytime TD legs in 87 games (weeks 10 to 15); team touchdowns against closing lines, 2019 to 2026.

## What went wrong in the first test
* **Single chances.** December 10 to 21 ran 3.7 points low (clustered t 2.5). The four weeks before ran 0.4 low (t 0.4); all six weeks, 1.6 low (t 1.8).
* **High scoring.** Weeks 14 and 15 had 163 offensive touchdowns against about 149 implied by the closing lines. The season is 2.4% over the model, inside the range of the previous seven years (0.97 to 1.03).
* **Players scoring together was not a separate failure.** If single chances are 1.2 times low, pairs look 1.4 times low. Scaled to match, December 10 to 21 gives teammates 0.94 and opponents 1.03 against the model's 0.90 and 1.03. All six weeks: 0.93 and 1.04. The page's claim that same-team stacks were worth more than shown was wrong.

## Decisions, by the rules
| Leg chance | Log loss, week left out | Average error | Against C0 |
|---|---|---|---|
| C0: Yes ask less 0.10 (before) | 0.43789 | +1.6 | |
| **C1: Yes ask as it is** | **0.43700** | **+0.2** | t 1.03: adopted |
| C2: midpoint | 0.43808 | +1.3 | t -0.5 |
| C3: midpoint plus a constant | 0.43820 | 0.0 | t -0.3 |
| C4: constant and slope | 0.43834 | 0.0 | t -0.4 |

C1 only just clears its bar of 1.0, so this is a modest correction. No upward boost was added: the constant did worse on weeks it had not seen.

**Same-game model:** refit on 2019 to 2024 gave nearly the same constants and no gain on 509 held-out games (t -0.01). Kept as it was.

## What this does not show
On the first-round games the new chances still ran 2.3 points low (20.2% against 22.5%, 95% range -0.6 to 5.2), and those games helped choose C1. The clean test starts December 24. 48 regular-season games are left, so it should be ready around Week 18.
