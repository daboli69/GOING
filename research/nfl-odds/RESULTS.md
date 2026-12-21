# NFL: what the free data says (Dec 21, 2026)

Scripts: `closing_line_tests.py` (7,468 games with closing lines, 1999 to 2026), `kalshi_nfl_tests.py` (15,180 graded Kalshi legs, 86 games, Nov 15 to Dec 20).

## 1. The closing line is efficient
Margin = 1.04 x spread (se 0.04) in every era; points = 1.00 x total in 2018 to 2026. Home teams cover 48.7% to 49.4%, overs hit 49.1% to 50.4%.

## 2. A model does not beat it
Elo gap, rest difference, division and dome, fit on earlier seasons and bet the following season (2010 to 2026, 4,439 games): the side it prefers covers 50.4% (z +0.6 against 50%). Its most confident 5% covers 47.3%. At -110 it loses the margin, as a coin flip does.

## 3. Seventeen common angles: none clears break-even
Home and road dogs, big favorites, rest edges, short weeks, division games, domes, outdoor Unders, high and low totals, late season, Week 1. Best Benjamini-Hochberg adjusted p is 0.09 over 1999 to 2026 and 0.29 over the last ten seasons. No angle's better side clears the 52.4% break-even by 2 standard errors. The least-bad: big home underdogs (7+) covering 55.6% over 520 games, 55.9% over the last 220; worth a forward test, not a bet.

## 4. How much data an edge needs (bets at -110, 80% power)
+5 points over break-even: about 610 bets (2.3 seasons of every game). +3: about 1,700 (6 seasons). +2: about 3,800 (14 seasons). +1: about 15,000. Sides and totals cannot be validated on a few seasons unless the edge is large; the large ones do not exist in this history.

## 5. Kalshi NFL props
* Calibration: all yardage and volume Overs hit 1.8 points under their price and Unders 1.7 under (both are the spread on an ask price); anytime TD is on its price (+0.2). No systematic Over bias.
* Rush-attempt Unders hit 6.3 points over price (t +2.1) and Overs 8.9 under (t -3.3) over 86 games. This is the same data the pattern was found on, so it is not independent confirmation.
* GOING's own TD chance adds nothing to the Kalshi price in tradeable bands (anytime TD t +0.2; first TD t -3.2).
* Only one provider is in these legs. A lag test needs at least two books, which is what the feed would provide.
* Props are far easier to test than sides: about 114 priced legs per game. A selective edge on a handful of legs per game would still take most of a season to show.

## What this means for buying a feed
The free tests say do not buy it to look for a model edge on sides and totals. The case for buying is the prop lag test only, and only if a one-week sample passes `intake.mjs`.
