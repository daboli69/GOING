# King of the Court leans: results (Dec 29, 2026)

Goal: narrow the field for the jackpot on most points + rebounds + assists of a slate. It is not about beating betting lines. Rules first: PREREG.md. Four searches built apart on 2018-19 to 2023-24
(about 5,300 variants in all), frozen (`scripts/king-leans/{matchup,roster,schedule,player}.py`), then run once on the nights since. Output: `judged.txt`; leaders: `leaders.txt`.
Scrambling every result from Feb 10, 2026 on changed nothing before it.

| Held-back players at 25+ projected | Slope (t) | Strongest fifth up / down, PRA against the rest |
|---|---|---|
| A. Matchup and position | +0.83 (4.9) | +0.9 / -0.7 |
| B. Minutes and roster | +1.01 (18.5) | +3.1 / -2.9 |
| C. Schedule and setting | +0.87 (6.5) | +1.0 / -1.1 |
| D. The player himself | +0.91 (13.1) | +1.9 / -1.8 |
| Average of the four | +3.27 per step (19.0) | +3.0 / -3.2 |

**Who leads the night** (nights with three or more games; expected = our chances, trends included):

| | 2018-19 to 2023-24 (846 nights) | Held back (345 nights) |
|---|---|---|
| Ten highest projected, leaning up | 191 of 1,462, expected 119 | 45 of 371, expected 27 |
| no clear lean | 421 of 4,895, expected 346 | 155 of 1,896, expected 126 |
| leaning down | 124 of 2,075, expected 142 | 86 of 1,169, expected 88 |
| Outside the ten, leaning up | 52 of 3,677, expected 37 | 18 of 1,137, expected 12 |
| leaning down | 10 of 3,058, expected 24 | 5 of 1,823, expected 14 |

This table was made after the grading. The first pick hardly changes: 109 correct nights without the leans, 110 to 111 with them; top three 189 against 192 to 194. So the leans narrow the field, they do not find a better first pick.

**Single reasons** that held up (same direction, Holm over 47 labels; the programs' own labels were graded, not the rules in `leans-*.csv`): regulars out, teammates back, off the bench, does well without tonight's
missing players, recent minutes cut short or above normal, shares the ball with strong teammates, first game back, strong or weak opponent, soft defense, long form above or below the projection, shooting below his norm.
**No help:** back-to-backs, travel, time zones, rest, tip time, weekday, favorite or underdog alone, history against this team, his own splits, volatility, guard or big man, defense trending lately.
**Did not repeat:** late-season losing teams, team overtime last game, opponent's best rebounder out, short rotation.

**With betting lines** (33 nights, 1,093 players): the leans did not predict results beyond the line (t -0.7), and adding them to chances made with lines gave no clear gain. So the chances on the page stay as they are.
The rules would have allowed a change; we left it because the first pick did not improve.

**Doubts.** Later nights had been used for single conditions before. "Who played" is known only afterwards; bench players appear in blowouts, so search B counts only regulars of 24+ minutes. Search A uses 18+ minutes in small terms.
Live runs guess starters and use two seasons of box scores: on two replayed nights the sizes matched the tested ones at 0.95 to 0.97, with the same call for 98% and 85% of players.

**Forward record from Dec 29, 2026:** `tracker/nba-leans.json`, last lean before tip, nights with three or more games. Frozen; judge after 60 nights: keep "Leaning Up" if they lead more often than the other favorites.

## One color per player (`tiers.py`, same day, after the grading above)

Chance after everything on the page: power 1.195 on the chance to lead, .508 per unit of the average lean, .621 more on a minus lean outside the ten highest projected, .097 per unit of the game's over/under lean. Fitted on
2018-19 to 2023-24 only, log loss on the 354 later nights 2.718 to 2.642 (t 4.1; most of the first step is the power alone, 2.669). The over/under lean adds nothing by itself. Colors: Top Target 10%+, Worth a Look 4%+, Long Shot 1%+, Avoid below.
Three sets of cutoffs were looked at on both periods; all told the same story. The later nights held 2.3 top targets on average with 49 to 50% of the kings, 3.8 worth a look (19%), 8.4 long shots (19%), the rest 11%.
Live (`site/nba-king-calls.mjs`): the chance to lead is the geometric mean of the chart's and the trends'; with betting lines the leans count half and the power is 1. Neither could be tested on older seasons.
`scripts/track-king-calls.mjs` saves the colors before the first tip and grades them: `tracker/nba-king-calls.json`, by slate size. Do not move the cutoffs before 60 nights are in.

## How much PRA wins (`winning_number.py`)

1,307 nights with two or more games, October 2018 to December 28, 2026. Points in the box scores match the final score for 19,815 of 19,822 teams; the 7 nights with a difference are left out and change nothing. All 64 nights this season that are
in the site's own archive give the same winning number. One more game adds about 0.74 PRA (t 8.9 to 2023-24, t 5.9 since; the same sign in all nine seasons). Later nights against older ones: 2-4 games 53.3 and 52.8, 5-7 55.9 and 55.5,
8-10 58.5 and 56.5 (t -3.1), 11+ 59.3 and 61.2. Slate size says little about one night: it cuts the average miss from 6.1 to 5.8 PRA.

## Must he have been there already this season? (`been_there.py`)

No, but it helps to sort the field. Season high before tonight against the average winning number for the slate size, winners with 5+ games played (1,331, ties counted; 393 since October 2024): 62% had reached it, 78% were within 5,
89% within 10, 95% within 15; since October 2024 61, 78, 92, 95. 34% of winners set a new season high that night. Early in the season it means less: 41% had reached it 5 to 14 games in, 70% after 30.
Since October 2024: reached it 6.7 players a night, 61% of kings, 10.1% each; under 5 short 5.5, 17%, 3.4%; 5-10 short 9.3, 14%, 1.6%; 10-15 short 13.3, 4%, .3%; 15+ short 98, 5%, .05%.
Most of this is already in Final %. Added to it (fitted on older seasons) the gap moves held-back loss 2.6416 to 2.6275 (t 2.2), but the older seasons themselves show t 1.9 and five versions were tried, so Final % stays as it is.

## New season highs: three searches and a joint vote (`HIGHS-PREREG.md`, `highs-judged.txt`)

About 1,730 variants on 2018-19 to 2023-24 by three searches (tonight's situation, the player's own range, machine learning plus a look back at long shots who won). All voted for the mean of the last two, a mark at boost .5 and no change to Final %.
Graded once on 354 nights since October 2024: log loss .13338 to .12919 (t 6.6; t 4 in each of the three seasons). Strongest fifth 201 new highs against 127 expected, weakest fifth 45 against 110. Marked players 110 against 55 (5.3% each; others 3.1%).
Single leans that held up after Holm: 2+ regulars out 1.35x, 3+ 1.61x, recently out regulars worth 40+ PRA 1.60x, 2+ out with a fast opponent 1.46x; no regular out .60x, slow opponent .77x, first game after 10+ days .25x. Did not: hot last three, bigger role lately, cold shooting,
better last season, a fast opponent alone. **Winning the slate:** marked long shots (Final % .2 to 4) won 20 against 9.3 expected (2.4% each, the others 1.6%); older seasons 21 against 15.2. Long shots without the mark also won more than expected on the later nights (86 against 65), and marked
favorites did not (25 against 28.6). Final % stays as it is, as voted. Looked at afterwards: marked long shots with under a 2% chance of a new high (their high is far away) won 10 against 2.4, older 8 against 4.9, so the mark is about a big night, not the high itself.
Live: `scripts/king-leans/highs.py`; the page version agrees with the tested one on 99.4% of marks, and on three replayed nights with expected rosters on all of them. Forward record in `tracker/nba-leans.json` (`highs`) from December 29. Do not move the mark before 60 nights are in.
