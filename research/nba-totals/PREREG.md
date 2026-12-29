# NBA over/under: three separate tests (written Dec 29, 2026, before any result)

**Question.** Can anything known before tip say whether a game goes over or under its closing total? And does that help King of the Court?

**Three approaches, built apart, without seeing each other's work.**
- **A. Build the score:** pace and shooting efficiency of both teams, a total of its own, compared with the line.
- **B. Players:** who is playing, their minutes and production, added up to a total, compared with the line.
- **C. The line itself and the schedule:** when closing totals have been wrong (size, spread, month, rest, travel, streaks, trends), without a score model.

**Data.** 9,911 regular-season games from 2018-19 to Dec 27, 2026 with ESPN's closing spread and total, and box scores. The three get 2018-19 to 2023-24 only.
The later games (2024-25 to now, 2,940) are held back. Each hands in one frozen program, which is then run once on everything.

**Each program gives, for every game,** an edge in points (its own guess of final total minus closing total), a chance of the Over, and whether it would bet
(at most 40% of games). Only earlier dates may be used, plus tonight's schedule, lines and who played (known shortly before tip).

**Judged on the held-back games.**
1. Slope of (final total minus line) on the edge, t clustered by date.
2. Record of its bets, against 52.4% (the break-even at -110), and of its strongest 10% of all games.
3. Accuracy of its chances against a flat 50% (log loss).

An approach passes with slope t of 1.65 or more and a bet record above 52.4%, Holm-corrected over the three on the slope.

**Together.** The three edges, each divided by its spread on the older games, are averaged with equal weight; no weights are fitted. Same measures. Also games where all three agree
against the rest.

**King of the Court.** (1) Does the combined edge explain result minus projection for top players, or raise the real leader's chance, next to the page's model? It is added to the
chances only with t of 2 or more on the held-back nights. (2) If a total edge passes, the page shows tonight's totals lean beside the players it suits. If nothing passes, the
page says so and shows no lean.
