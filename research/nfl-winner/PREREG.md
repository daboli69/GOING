# NFL winners: the NBA method on the NFL (written Dec 30, 2026, before any result)

**Why.** The NBA pick made of three separate methods had better chances than the six-model feed (`research/nba-winner`). The NFL six-model feed is also fitted elsewhere, shares its inputs and is published once a day. This repeats the NBA test on the NFL.

**Three methods.** None may use the line of the game it forecasts.
- **Teams:** ratings from scores and team efficiency (expected points added), home field, rest. No player information.
- **Players:** who should play and what each is worth, added up to a margin: starting quarterback, injury report, roster. No team results as such.
- **Market memory:** team strength read from EARLIER closing spreads and how teams did against them.

**Data.** nflverse games, team and player stats, snap counts, injury reports and rosters, 2012 to week 16 of 2026 or later if finished. Settings are chosen on forecasts for 2015 to 2023. Every forecast uses earlier weeks only. The games of 2024, 2025 and 2026 are held back; the frozen programs are run on them once.

**Judged on the held-back games:** share of winners picked and log loss, against the closing favorite (spread turned into a chance with a curve fitted on 2012 to 2023). Errors by week. Ties are left out.

**Together.** The plain average of the three chances in log-odds, no fitted weights. A blend with weights fitted on the older games is reported too.

**The rule for showing it as GOING's NFL pick (the same as the NBA rule).** On this season's games with a saved six-model forecast, its log loss is lower with a one-sided p below .05 (by week) and it picks at least as many winners; and on all held-back games it is within 2 winners per 100 of the favorite. If a single method does better, that is reported, not swapped in.

**Known differences from the NBA test.** One person builds all three methods, one after another, instead of three separate builders. The players method uses the final injury report instead of who actually played. The starting quarterback is the one who started, known about 90 minutes before kickoff; a version with the expected starter is also reported. An NFL season has 285 games against the NBA's 1,230, so ranges are about twice as wide.
