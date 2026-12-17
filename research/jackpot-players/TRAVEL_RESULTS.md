# Travel, time zones, altitude and back-to-back order: results (2026-12-17)

Rules: `TRAVEL_PREREG.md`, written before any fit. Scripts: `travel.py` (tests 1 and 2), `travel_vs_price.py` (test 3).
Fit on 2024-25 player-games, scored on the 2026 season, on top of C1-D with teammates out, home, back-to-back and
rest. Multipliers: `travel.json`.

## Test 1: does the projection improve? (2026 season, change in negative log-likelihood; lower is better)

| Stat | Change [95% interval] | Result |
|---|---|---|
| Points | −0.00028 [−0.00055, −0.00005] | pass |
| Assists | −0.00058 [−0.00096, −0.00020] | pass |
| Rebounds | +0.00017 [−0.00001, +0.00037] | fail |
| Threes | −0.00013 [−0.00042, +0.00014] | fail |

Fitted multipliers (points / assists / threes):

| Spot | Points | Assists | Threes | Minutes |
|---|---|---|---|---|
| Back-to-back, away then away | ×0.984 | ×0.971 | ×0.972 | ×1.026 |
| Back-to-back, home then away | ×1.011 | ×1.030 | ×1.003 | ×1.030 |
| Back-to-back, away then home | ×1.010 | ×1.018 | ×1.027 | ×1.017 |
| Per 1,000 km traveled | ×0.997 | ×0.995 | ×0.992 | ×1.003 |
| Per time zone east | ×1.000 | ×0.991 | ×1.001 | ×0.995 |
| Per time zone west | ×1.003 | ×1.010 | ×1.018 | ×0.997 |
| Visiting Denver or Utah | ×1.046 | ×1.094 | ×1.097 | ×1.025 |
| 3 games in 4 nights | ×1.007 | ×0.998 | ×1.004 | ×1.014 |

(Back-to-back orders are relative to home-then-home, on top of the existing back-to-back term.)

What it says, in line with the team studies but much smaller for individual players:
- **Away-then-away back-to-backs** cost about 2-3% of a player's points, assists and threes. Other orders don't.
- **Distance and time zones** barely move individual stats (under 1% per 1,000 km or per time zone).
- **Visiting Denver or Utah** comes with more points and assists, not fewer. That is probably those games' pace and,
  for Utah, a weak defense, which the projection does not model; it is not evidence that altitude helps visitors.
- Minutes barely change: the effects are in production per minute, not playing time.

## Test 3: beyond the price (graded Kalshi Overs, fit Nov 13-30, scored Dec 1-16 2026)

| Stat | Blend with travel minus without [95%] |
|---|---|
| Points | +0.00003 [−0.00002, +0.00009] (no gain: the price already has it) |
| Assists | −0.00027 [−0.00048, −0.00009] (small gain) |

## Implemented

Points and assists (test 1 passes) use the travel terms in GOING's prop projection on the Jackpot. Rebounds and threes
do not. Each leg shows tonight's schedule spot, and the Schedule Spots page charts every team on the slate.
