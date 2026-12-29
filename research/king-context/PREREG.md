# King of the Court: team totals trends and similar games (written Dec 29, 2026, before any result)

**Question.** Do team trends (above all over/under) and a player's own record in similar games (spread, total, defense against his position) say who
leads the slate, beyond the projection and the trends the page already uses?

**Data and split.** As in `research/king-trends`: 2018-19 to 2023-24 to find, 2024-25 to Dec 27, 2026 to check, four boards. The single conditions
(spread, total, defense, pace) were tested there and are not new. The check nights have been seen before for those, not for anything below.
Only facts known before the date are used.

**A. Team trends** (his team, the opponent; this season, before the date; at least 10 games):
7+ of the last 10 over or under the total; 7+ of the last 10 covered or missed; last 10 games on average 6+ above or below the total; three straight
overs or unders; season over rate 58%+ or 42% and less (15+ games); both teams 6+ of 10 over, both 6+ of 10 under. And the GOING UP Trends page itself: its
strongest over/under trend for the game (40+ earlier games, 60%+) points to the Over or the Under, rebuilt night by night from earlier games only.

**B. Combinations.** Spread (within 4.5, favorite by 5+, underdog by 5+) x total (4+ above the slate average, within, 4+ below) x defense against his
position (gives 4%+ more, average, 4%+ less): 27 cells and the 27 two-way cells.

**C. Similar games.** For each player, his earlier games since 2018-19 (three seasons back) that look like tonight: his team's spread within 4, total within 6 of
tonight's (both against the season's middle total), defense against his position within 0.05. In those, how far above or below that night's projection he
finished, shrunk by n / (n + 10). Control: the same over all his earlier games, so the similar games must add something of their own. As a condition: similar games
(4 or more) averaging 10%+ above or below his projection, and more than 5% apart from his other games.

**Measures.**
1. Leaders against expected (lift), t by night, 5% false discovery rate on the first set over all new conditions of a board together, then the same direction and
   one-sided p < 0.05 on the second set.
2. Result minus projection for players projected at 25+ PRA, 18+ points, 8+ rebounds or 5+ assists, same rule. This has far more data than leaders.
3. The combined model: today's trends against today's trends plus the new ones (penalty chosen on the first set). It is used on the site only if the leader's
   chance improves on the second set with t of 2 or more on that board, and does not get worse on the nights with betting lines.

**Description only.** How the leaders' games ended (over or under, margin), which is known only afterwards. It can say which bets go together, not who leads.
