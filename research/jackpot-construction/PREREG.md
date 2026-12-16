# Forward tests for Jackpot entry construction (written 2026-12-16, before any archived Fanatics NBA data)

Data: GOING's archive of Fanatics' NBA prop board (tracker `fanatics-nba-props-YYYY-MM-DD.json`, every deploy,
from 2026-12-16), GOING's tracked Kalshi legs with their price paths (tracker `parlay-legs-*`), and graded results.
Matching: same game, player, stat and strike; Kalshi price = the last price on its path at or before the Fanatics
minute, and only when Kalshi's two sides sum to 1.06 or less. Fair chance = Kalshi midpoint, or the ask corrected
by the ask calibration in `REPORT.md` when only the ask is known. Only Overs and milestones (the promo legs).
Games from 2026-12-17 on.

## Test A: builders cost more win chance per unit of price (margin curve holds)

Each week (Monday to Sunday ET), use each Fanatics offer's last pregame price. Compute the band table of `REPORT.md`
section 1: win chance lost per unit of log price.

Pass: in at least 3 of the first 4 weeks with 500 or more matched offers, the −999 to −300 bands combined cost at
least twice as much per unit of price as the −149 to +399 bands combined.

If it passes, the page keeps preferring legs from −150 to +400. If it fails, the curve in `site/market-chance.mjs`
is refit from the archive and the construction rules are compared again.

## Test B: legs Fanatics prices longer than Kalshi are real edges

Flag every Fanatics offer whose price, when captured at least 2 hours before tip, implies a chance at least 3%
below Kalshi's fair chance at that minute (fair ÷ implied ≥ 1.03). For each flagged leg, compute its closing value:
the log of Kalshi's last pregame fair chance divided by Fanatics' implied chance at capture.

Pass: over the first 300 flagged legs, mean closing value above 0 with a 95% interval (resampling whole game-dates)
entirely above 0, and realized hit rate ÷ Fanatics-implied rate of at least 1.00.

If it passes, the page adds a "Fanatics longer than fair" marker and ranks those legs first. If it fails, the page
states that apparent Fanatics edges did not hold to tip, and keeps ranking by the curve.

## Test C: the chosen tickets' chances are calibrated

For every ticket the page shows first each night, compare the sum of estimated chances with the number of wins.

Pass: after 100 or more nights, wins within the 95% Poisson range of the summed estimate.

This test cannot rank construction rules. That would take about 7,800 ticket-nights per rule (REPORT.md section 3).
It only checks that the chances shown are not inflated.

## Reporting

Every test is reported when its sample is reached, pass or fail, in `REPORT.md` and on the Jackpot page's Track
Record box. Thresholds and samples do not change after 2026-12-16.
