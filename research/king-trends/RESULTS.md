# King of the Court trends: results (Dec 29, 2026)

1,186 nights with three or more games, 2018-19 to Dec 27, 2026: 843 to find trends, 343 since 2024-25 to check them. Method and the change made after
the first run: PREREG.md. `site/nba-king-trends-data.mjs` has every number the page shows.

- The top projected player led PRA on 27% of nights, points 20%, rebounds 23%, assists 29%. For PRA, 34% of leaders came from outside the top five.
- **Missing teammates are the strongest trend.** Teammates worth 50+ PRA out: PRA leaders 1.56x expected, then 1.58x on the later nights. Points 1.60x and
  1.86x, assists 1.50x and 1.30x, rebounds 1.24x and 1.42x. A teammate newly out also held up for PRA, points and assists.
- Having led a slate in the last two weeks held up for PRA (1.19x, 1.22x) and assists. The opponent's star out lowered PRA leaders (0.87x, 0.82x).
- Close games, favorites, blowouts, home court and back-to-backs showed nothing reliable for PRA. High totals helped assists
  (1.10x, 1.17x); low totals hurt rebounds (0.86x, 0.81x).
- Past games against the same team held up for points only.

Combined model on the later nights (log loss, lower is better), starting chance to with trends: PRA 2.703 to 2.630, points 3.145 to 3.044,
rebounds 3.061 to 3.039, assists 2.936 to 2.894. The gain is clear for PRA, points and assists (t 4.1, 4.8, 3.1), weak for rebounds (1.8).
The top pick itself did not win clearly more often (PRA 109 against 103 of 341, points 64 against 71).

Sneaky picks (outside the top five, 3% or more, raised by a quarter), later nights: points 41.8 leads against 23.0 expected without trends (686 picks), assists
26.6 against 17.2 (484), PRA 19.3 against 16.3 (483), rebounds 12.8 against 13.0 (347). So: useful for points and assists, not shown for PRA and rebounds.

**With betting lines** (`lines.mjs`, 33 nights): lines alone 2.414 for PRA, lines with full trends 2.449, with half 2.421. The lines already know who is out.
Points were better with trends (2.851 to 2.724), rebounds and assists about even. The page therefore counts trends half when lines are out. That choice
rests on 33 nights and is not a tested edge. No sportsbook price was used in any of this.

Limits: absences are the final inactives, known only near tip. The later nights had been seen once before the opponent weight was changed.
Trends overlap, so their lifts cannot be multiplied; the model handles that.

`DATA/trg.json` is a copy of the site’s data/nba-trends-games.json; `DATA/cond.json` is id, group and label of each entry in `CONDITIONS`.

Run: download `player_box_YYYY.csv` (sportsdataverse, 2019 to 2027), then `box.py`, `old-lines.mjs`, `build.mjs`, `test.py`, `publish.mjs`.
