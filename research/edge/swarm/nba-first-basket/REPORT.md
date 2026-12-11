# NBA first basket: report

## Short answer
The core questions cannot be tested. Kalshi series KXNBAFIRSTBASKET returns zero markets through the public API
(markets, events, historical markets, settled, closed, open, and direct event lookups all empty; the series record
exists, last updated 2026-10-26). GOING's tracker logs hold only model probabilities, not Kalshi prices, and no
GOING pick file contains a First Basket market. Without a bid or ask there is no overround, no net CLV and no
fee-adjusted rule test. Questions (a), (b) and (c) are therefore recorded as not testable, with no p-values.
Some requests during the check hit HTTP 429, so I could not rule out a transient empty response from a rate
limit, but repeated calls over several minutes with different parameters were consistently empty (not 429).

What I could test is how well GOING's model is calibrated against 181 graded games. It is roughly calibrated,
beats a naive "uniform across the 10 starters" baseline, and shows no longshot bias in its own probabilities.
None of this says anything about beating a market.

## Data
Tracker first-basket-2026-11.json (129 games) and first-basket-2026-12.json (52 of 53 graded), last pregame capture
per game, 2026-11-01 to 2026-12-11, 181 games. Winner (ESPN play-by-play, free throws count) was among the 10 listed
starters in 86.2 percent of games. The model assigns the 10 starters a mean total of 95.5 percent, so it leaves too
little mass for bench or unlisted scorers (13.8 percent observed). Disclosure in PREREG.md: I saw 3 actuals in a
schema peek before analysis; no result was used.

## Costs
Kalshi fee table (quadratic, 7 percent): contracts at 3 to 15 cents pay 1 cent each, which is 33 percent of a
3-cent price, 20 percent of 5 cents, 10 percent of 10 cents, 6.7 percent of 15 cents. A typical first-basket
contract (about 8 to 10 cents, each starter ~8 percent) therefore gives away 10 to 12 percent of stake in fee
before any spread. Note the 1-cent minimum granularity means a fair 10-percent contract needs the true
probability above about 11 percent just to break even on the fee, before spread.

## Tests (all model-only, preregistered, none is a CLV test; net_clv_pts is null)
| Test | n games | Result | 95% interval | p |
|---|---|---|---|---|
| H1 log loss vs uniform-over-starters (nats, positive = GOING better) | 181 | +0.054 (Nov +0.070, Dec +0.014) | 0.006 to 0.103 | 0.015 one-sided |
| H2 calibration slope (1 = calibrated) | 181 | 0.98 | 0.51 to 1.44 | 0.86 |
| H2 longshot bin p<0.06: predicted 4.9 pct, observed 4.3 pct (255 player rows) | 181 | -0.6 pts | Wilson 2.4 to 7.6 pct | 0.64 |
| H3 favored team scores first: 101/181 = 55.8 pct vs model 57.4 pct | 181 | -1.6 pts | 48.5 to 62.9 pct | 0.66 |
| H3 home team scores first: 98/181 = 54.1 pct vs 0.5 | 181 | +4.1 pts | 47.0 to 61.1 pct | 0.26 |
| H4 top-ranked player hits 26/181 = 14.4 pct vs mean p 16.3 pct | 181 | -1.9 pts | 10.0 to 20.2 pct | 0.48 |

Bins (predicted vs observed hit rate): <0.06 4.9/4.3 pct; 0.06-0.10 8.1/7.1; 0.10-0.14 11.7/10.3; >=0.14 16.8/17.0.
The model is a touch high in the middle bins (about 1 point) but within sampling error. H1 clears its own bar but
the baseline is naive; it only shows the model contains information about who starts and shoots, which the market
also knows. Nothing here tests a market. For the false-discovery family, treat H1 as the only nominally
significant test and note that it is not an edge claim.

## Power
One first basket per game. With 181 games the hit-rate SE for a ~0.14 player is about 0.026, and bin SEs are 1 to
3 points, so only miscalibration of roughly 5 points is visible. A 1-point net CLV edge on a 10-cent first-basket
contract (fee 10 percent of price) would need thousands of games, which the roughly 1,230-game season only
reaches for the very noisiest estimates. A realistic edge here is not detectable with one season of data.

## What failed
All market tests: no Kalshi first-basket quotes exist publicly in the window. No walk-forward was run since nothing
was fit.

## Forward test
If Kalshi lists KXNBAFIRSTBASKET markets, record yes bid/ask at the last pre-tip minute and the close for games on
or after 2026-12-12, then run: (a) overround per game = sum of asks minus 1 and bucket by price; (b) bet the top
model-minus-ask contract when model p exceeds ask + fee by 2 points, net CLV against proportional de-vig of the
close; (c) no structural rule is justified yet, since home-team and favorite-team rates above show no deviation.
Grade only games from 2026-12-12. Also ask GOING to log the Kalshi quote beside the model probability in the
hourly tracker so this becomes testable.
