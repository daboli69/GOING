# King of the Court trends: what do slate leaders have in common? (written Dec 29, 2026, before any result)

**Data.** Every regular-season NBA slate from 2018-19 to Dec 27, 2026 with three or more games. ESPN box scores (hoopR) and ESPN closing spreads and
totals. The 2020 restart games are left out. All days of the week.

**Four boards.** Most points + rebounds + assists (PRA), points, rebounds, assists on the slate. Ties split.

**Baseline.** Each player who played gets a chance to lead from numbers known before tip: the King of the Court projection (rate per minute x minutes in
his last five x opponent) and a spread that follows it. A trend only counts for what it adds to that. Being good is not a trend.

**Measure.** For each condition: leaders it produced / leaders the baseline expected (lift). Tested by slate, t = sum(actual - expected) / its spread
over slates. Reported next to the plain share of leaders, because that share alone misleads: if 30% of the top players are in close games, 30% of
leaders will be too.

**Conditions** (all known before tip; for absences the final inactives):
spread size (0-3, 3.5-6.5, 7-9.5, 10+), favorite or underdog, total against the slate and the season, the team's implied points, home or away,
back-to-back, 3+ days of rest, day of the week, slate size, a regular teammate out (by how much PRA is missing, and whether he is newly out),
the opponent's best player out, opponent's defense against the position, opponent's pace, his past games against this opponent, last five
against his season, minutes rising, shots rising, position, his best game this season, led a slate already, led in the last two weeks, coming back
from a layoff, last game far above or below his average.

**Split.** Found on 2018-19 to 2023-24. Confirmed on 2024-25 to 2026-27. A trend is "confirmed" only if it has the same direction in both, passes a
5% false discovery rate (Benjamini-Hochberg, all conditions of a board together) on the first set, and one-sided p < 0.05 on the second.

**Model.** The baseline chance adjusted by all trends together (a slate-level choice model with a penalty, fitted on the first set). It goes on the site
only if it gives the actual leader a higher chance than the baseline on the second set, by board.

**Sneaky picks.** Players outside the baseline's top five whose adjusted chance is well above it. Judged on the second set: leads against expected.

## Addendum (Dec 29, after a first run)

- The first run showed that players against "soft" defenses led less often than expected and those against "hard" ones more often: the baseline trusted
  small opponent samples too much. On the first set only, the opponent's weight was cut from 1 to 0.3 and the minutes became half last five, half season
  (seven settings tried, `v` runs of build.mjs). Every test was then run again. The second set had been looked at once by then.
- The baseline chance is raised to a power fitted on the first set, because it was too sure of the favorites.
- Day of the week and slate size are the same for everyone on a slate, so they cannot say who leads. They are described, not tested.
