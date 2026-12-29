# King of the Court: team totals trends and similar games, results (Dec 29, 2026)

Rules written first: PREREG.md. 1,186 nights (about 835 to find, 340 since 2024-25 to check) and up to 37,000 player games per board.

**Nothing here helps pick the leader, so the site's chances are unchanged.**

- Leaders against expected: 0 of 80 new conditions passed on any of the four boards (team over/under and spread trends, the Trends page's own over/under
  trend, spread x total x defense, similar games).
- Combined model on the later nights, gain in log loss from adding everything: PRA +0.0044 (t 1.6), points +0.0001 (0.1), rebounds -0.0001 (0.0),
  assists -0.0035 (-1.3). Best single part: combinations for points, +0.0022 (t 1.5). The bar was t of 2.
- The Trends page's strongest over/under trend was right 51.0% of the time on the first set and 52.0% on the later one (both teams of a game counted), under the 52.4% needed at -110.
- Result minus projection, two PRA conditions passed: close game against a soft defense (+0.7 and +0.6 PRA) and "falls short in similar games" (-0.6 and
  -0.9). Both are small next to a usual miss of 7.4. Against betting lines (1,093 player games since Nov 2) neither held up: 0.8 below the other players' results
  (t -1.2, the wrong direction) and 1.2 below (t -1.3).
- A player's record in similar games had a small extra effect for PRA (t 3.0, then 1.9 next to his whole record), none on the later set for points, rebounds or assists.

**What does go together, known only afterwards** (`after.py`, all nights): the PRA leader's game went over 66% of the time (50% for top-ten projected
players), points 68%, assists 64%, rebounds 46%. His team covered 57%, 58%, 63% and 57%. The older and later nights agree, except rebounds leaders
(44% over, then 51%). When a top-ten player finished 20%+ above his PRA projection the game went over 64% of the time, 20%+ below 40%; for rebounds 45% and 55%.
Same-game parlay prices usually include such links; no price was tested.

Limits: the check nights had been used for the single conditions before. The Trends page test uses each season's middle total, known only at its end.

Run: `facts.mjs` for each season, `teams.mjs`, then `test.py` for each board, `after.py`, `lines.py`. Inputs are those of `research/king-trends`.
