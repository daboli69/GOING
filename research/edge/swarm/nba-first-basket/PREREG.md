# NBA first basket: pre-registration

Written before any outcome analysis. Disclosure: while inspecting the file schema I saw the first few rows of
first-basket-2026-12.json, including 3 games' `actual` fields (2026-12-01), and the first rows of the backtest file.
No analysis was run on them. Kalshi metadata was checked first: the public API (markets, events, historical
markets, series KXNBAFIRSTBASKET) returns zero markets for this series, so no Kalshi price exists to download.

## Consequence for the questions
(a) overround, (b) net CLV of a model bet versus the de-vigged Kalshi close, and (c) a structural rule priced after
fees all need Kalshi prices. They are recorded as NOT TESTABLE with public data (no test, no p-value). If markets
appear later, forward rules go in the report.

## Tests that remain (model-only, no market price, so none is a CLV test)
Data: tracker first-basket-2026-11/12.json, last pregame capture per game, games with `actual` graded, 2026-11-01
to 2026-12-11. Unit: game. Player probability p_i from `players` (10 starters, sum < 1; remainder = bench or
unlisted scorer).
- H1 (log loss vs naive): per game log loss of the winner, -ln(p_winner) (floored at 0.005; games whose winner is
  not in the listed players get -ln(max(1-sum,0.005)) pooled "other"), compared with the uniform baseline 1/10
  scaled by the model's own sum. Paired difference, game-clustered bootstrap (10,000 draws) 95% CI, one-sided
  p that GOING is better. Pass bar: CI above zero.
- H2 (calibration / longshot bias): pool all player-game rows, bin p into <0.06, 0.06-0.10, 0.10-0.14, >=0.14.
  Report predicted vs observed hit rate with Wilson intervals. Slope of logit(outcome) on logit(p) by logistic
  regression with game-clustered bootstrap. Pass: slope CI contains 1 (calibrated); a longshot-bias claim needs
  the <0.06 bin observed rate outside its Wilson interval.
- H3 (team side): observed share of first baskets by the model's favored team versus mean teamFirst of that team;
  and home-team first-basket rate versus 0.5. Binomial test, two-sided.
- H4 (structural rule: highest-p player on the favored team vs model): hit rate of the model's top-ranked player
  versus mean of their p. Binomial test.
Splits: no fitting is done, so no walk-forward is needed; I additionally report Nov versus Dec halves.
Fees: a fee table by price is reported for context (ceil(0.07*P*(1-P)*100)/100); break-even needs price, so no
betting ROI is computed because no ask exists.

## Power
One first basket per game, about 180 games. Top-player hit rate near 0.14 gives an SE of about 0.026, so only
miscalibration of roughly 5 points or more in a bin is detectable; a 1-point CLV edge on a 10-cent contract
(fee about 1 cent) would need on the order of thousands of games. The sample cannot detect a realistic edge.

Tests registered: H1, H2 (slope), H2 (longshot bin), H3 (favored team), H3 (home), H4. Six tests, all model-only.
