# NFL Book Lag and Price Finder: results

Run on 2026-12-27. Prices, closing lines and results come from the odds provider's stored history, which keeps 30 days. Raw prices are not published here.

## NFL Book Lag: 63 games, November 27 to December 26, 2026

1,949 first flags.

| Plays | n | Closing value | Result minus price |
| --- | --- | --- | --- |
| Primary: same price 15 minutes later | 808 | +2.39 pts (t 3.2) | +4.78 pts (t 2.0) |
| Still open after 1 minute | 1,228 | +2.23 pts (t 6.8) | +5.84 pts (t 2.6) |
| Placebo: no gap required | all quotes | -3.19 pts | -1.6 pts |

The primary test passed. By stat, for plays open 1 minute: rushing yards +3.9, receptions +2.2, receiving yards +2.0, anytime TD +1.6 (results -1.5), passing yards +0.4, passing TDs +0.2.

About 35% of plays were gone within a minute and about 25% lasted 7 minutes or more.

What this does not show:

- It is one month of one season. The one-minute cut was chosen after seeing the replay; the 15-minute row is the test fixed beforehand.
- Part of the closing value is the gap that triggers a flag.
- Plays in one game move together, so the number of games matters more than the number of plays.
- An early version graded some full-game bets with first-half results. Results are now graded from the player's full-game stat.

## Price Finder: value of 2% to 15%

| Sport | Plays | Games | Closing value | Result minus price |
| --- | --- | --- | --- | --- |
| NBA | 118 (93 with a close) | 63 (54) | +1.82 pts (t 5.9) | -3.3 pts (t -0.7), return -8.7% |
| NFL | 37 | 25 | +1.20 pts (t 5.3) | +13.4 pts (t 1.8) |

Both passed on closing value. Neither shows a profit, so the pages call it a way to get a better price, not an edge. The page also lists values from 0% to 2%, which showed little or no closing value.
