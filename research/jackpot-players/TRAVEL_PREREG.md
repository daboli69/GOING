# Travel, time zones, altitude and back-to-back order on player props (written 2026-12-17, before any fit)

Published studies find travel and circadian effects on NBA team results: back-to-back order (away then home better than
home then away or away then away), distance, eastward vs westward travel, time zones crossed, and altitude. This tests
whether they change individual player stats beyond what GOING already uses (C1-D projection with teammates out, home,
back-to-back and 3+ days of rest, `effects.py`), and whether they beat the book price.

## Data and definitions

hoopR/ESPN player box scores, seasons 2023-2027. Arena latitude, longitude, standard UTC offset and altitude flag: the
table in going-labs `labs/nba-ensemble/nba_lab/strength.py` (2020 restart games at Orlando). For each team game:
previous game venue (own arena if home, else the opponent's), this game's venue.

- **Distance**: great-circle km from the previous venue (per 1,000 km).
- **East / west shift**: time zones moved since the previous game, eastward and westward counted separately (0 to 3).
- **Altitude**: visiting team playing at Denver or Utah.
- **Back-to-back order**: on the second night of a back-to-back, the four orders home-home, home-away, away-home,
  away-away (home-home as reference), on top of the existing back-to-back term.
- **3 games in 4 nights.**

## Tests

1. **Projection.** Poisson model on each stat (points, rebounds, assists, threes) with the C1-D mean as offset and
   the existing effects; add the travel terms. Fit 2024-2025, score the 2026 season (negative log-likelihood of the
   exact stat). Pass per stat: improvement with a 95% interval (bootstrap over dates) entirely below 0.
2. **Minutes.** Same design on minutes played, to see where an effect works (playing time or per-minute production).
3. **Against the price.** For stats that pass 1, the blend of Kalshi's fair chance and the model with travel terms
   against the blend without them, on graded Kalshi Overs: fit Nov 13-30, scored Dec 1-16, 2026.

Terms that pass test 1 enter GOING's prop projection. A pass in test 3 is reported but not required, since the
projection is always blended with the price. Results go in TRAVEL_RESULTS.md, pass or fail.
