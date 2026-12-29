# Prop leans: results

Which players land above or below their projection, stat by stat. Not a test against sportsbook prices. Rules in `PREREG.md`.

**Searches** (2018-19 to 2023-24, four separate methods): situations (`notes-situations.md`), the player himself (`notes-player.md`), a new projection (`notes-projection.md`), backwards from tickets (`notes-tickets.md`). All four voted for the average of the first and the fourth, times 1.15.

**Held back** (367 nights, 38,534 player games since October 2024, graded once, `out/judged*.txt`): all ten stats passed, in each of three seasons. Six stats together t 25.1; against a projection that knows every absence, t 23.9.

| Over the middle line | Strong up | Up | None | Down | Strong down |
|---|---|---|---|---|---|
| Points | 74% | 65% | 54% | 42% | 35% |
| Rebounds | 64% | 60% | 51% | 40% | 35% |
| Assists | 68% | 60% | 49% | 41% | 32% |
| Threes | 62% | 56% | 50% | 42% | 35% |
| Steals | 65% | 62% | 54% | 45% | 41% |
| Blocks | - | 55% | 49% | 40% | - |
| PRA | 74% | 67% | 53% | 39% | 29% |

**Did not pass:** the over/under lean before tip as a push on a player's number (t 2.0 for points, not enough after counting the other tests). Games that did go Over had points and assists +6%, threes +8%, rebounds -3%. The page shows this and does not count it.

**Checks after freezing**
- Live path replayed on past nights without that night's box score (`out/replayed.txt`): same gains, correlation .88 to .99 with the graded version.
- Chances at ordinary rungs (10+, 15+ ...) match what happened within about 3 in 100 (`out/milestones.txt`).
- At posted book lines this season, 90,243 graded Overs (`at_book_lines.py`): the leans improve the projection (log loss .5245 to .5189) but the price is better still (.5159). This is not an edge over the price.
- Likeliest legs, the rule on the page (`ladder_legs.py`): players leaning up, highest rung with a 75% chance, the ten likeliest. Said 90%, hit 90%; three from different games 79%, five 64%. The page uses the plain chance, not the frozen safe-leg extras, which picked legs like "1+ rebound" and did not do better.

**Live:** `scripts/stat-leans/tonight.py`, record from 2026-12-29 in `tracker/nba-stat-leans.json`. Do not refit before 60 nights have settled.
