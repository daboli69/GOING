# NBA over/under: three separate tests, results (Dec 29, 2026)

Rules written first: PREREG.md. Three methods were built apart on 2018-19 to 2023-24 (6,971 games) and frozen; each was then run once on the 2,940 games since.
`judged.txt` is the full output of `judge.py`. Notes of each: `notes-*.md`. Scrambling every result from Feb 10, 2026 on changed no earlier prediction.

| Held-back games | Slope of result on edge | Own bets | Strongest 10% |
|---|---|---|---|
| A. Team scoring | +0.90 (t 2.3) | 541-497 (52.1%) | 161-133 (54.8%) |
| B. Who is playing | +1.38 (t 4.0) | 425-381 (52.7%) | 165-131 (55.7%) |
| C. Line and schedule | +1.25 (t 3.3) | 295-236 (55.6%) | 165-129 (56.1%) |
| Average of the three | +1.96 (t 4.7) | | 171-123 (58.2%) |

All three slopes pass after Holm. A's bets did not clear 52.4%, so it fails alone; B and C pass. The average was the planned combination and did better than any part.
Where all three pointed the same way: 482-415 (53.7%), otherwise 934-874 (51.7%).

**With cutoffs from the older games only** (`lean.py`; these sizes were looked at after the grading): strongest 20% 383-282 (57.6%, range 54 to 61), strongest 10% 228-158 (59.1%).
By season for the 20%: 163-128, 179-119, and 41-35 this season. 87% are Overs. Not only big spreads: 175-118 with a spread under 10.

**Live version** (`scripts/nba-totals/`): the same frozen programs, the current total, the injury report, and starters guessed from the last game (91% right). With
guessed starters the 20% went 379-285 (57.1%), 39-39 this season. The code reproduces the frozen programs exactly; a replay of six nights through the live path made the same call on 50 of 51 games.
Games this season before a team's fifth (B: tenth) game get no edge from that method.

**King of the Court.** The combined edge did not raise the leader's chance on any board (t 0.6 PRA, 0.9 points, 0.0 rebounds, 0.0 assists), and top players did not
beat their projection more in those games (+0.04 PRA per step, t 0.5). It is not in the chances. The page shows the lean beside the players it suits, for pairing.

**Doubts.** Closing totals are hard to beat, so expect less than 57%. The three share data and partly the same finding (Overs with big spreads and late in the season; B and C edges correlate 0.50).
ESPN's closing total matched the DraftKings total we read in the last hour within 0.4 on average (169 games this season); older seasons cannot be checked.
Every bet is counted at -110, which was not always the price.

**Forward test, from Dec 29, 2026.** Rule frozen: average edge of 0.954 or more; the last lean and total before tip count, at -110. `tracker/nba-totals.json`. Judge after 200 leans:
keep it if above 52.4%; drop the lean from the page if it is below 50%.

## Which players to target (`targets.py`, Dec 29, 2026, after the grading above)

PRA beyond projection, games leaning Over against games with no lean: the ten highest projected players of the night +0.56 (t 1.9) on the older games, +0.44 (t 1.0) on the
held-back ones, +0.50 (t 2.0, 2,158 player games) together. All players at 25+ projected: +0.18 (t 1.3). Under leans, top ten: -1.30 (t -1.8, 283). First options, second options and lead guards
showed no steady extra. When a game does go over (known only afterwards) first options finish 3.3 to 3.4 PRA higher than when it goes under, second options 2.5, third 2.4. A lean moves the chance of the
Over by about 9 in 100, so an effect of a few tenths is what the link should give. The page uses it to choose between similar players; the lead chances are unchanged.
