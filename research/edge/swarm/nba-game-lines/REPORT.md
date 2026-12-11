# NBA game lines on Kalshi: report

## Short answer

No edge. Every bet rule has negative net CLV, and the confidence intervals sit entirely below zero. Buying GOING's
winner side loses about 2.5 to 2.7 points per contract to the close, and GOING's probability is clearly worse than the
Kalshi closing price (log loss 0.713 vs 0.660). The full-game ladders, the winner market, the 1H and 1Q ladders and the team-total ladders are
consistent enough that the only gaps big enough to trade are 1H and 1Q totals, and trading those loses about 2.6 points.
The period markets do lag a little, but not by an amount a taker can collect after the spread and fee.

## Data window and counts

Kalshi settled markets closing 2026-10-21 to 2026-12-11: 354 games. Series with settled markets: KXNBAGAME (708 tickers),
KXNBASPREAD (11,906), KXNBATOTAL (10,863), KXNBATEAMTOTAL (14,333), KXNBA1HSPREAD and KXNBA1HTOTAL (6,726 each),
KXNBA1QSPREAD and KXNBA1QTOTAL (4,602 each). **KXNBA1HWINNER and KXNBA1QWINNER returned zero settled markets in the window,
so period winners were not testable.** One-minute candles from tip minus 4 hours to tip (tip from the ESPN scoreboard). GOING picks:
182 NBA "combined" Winner rows, 2026-11-12 to 2026-12-10 (177 had a quote at the capture minute). Walk-forward tests
(B, C) start once 40 earlier games exist with a one-day gap: 303 games tested (about 2026-10-27 onward).
Plan: `PREREG.md` (written before outcomes; one pick row's `result` was seen by accident, disclosed there). Code: `scripts/`; raw output `results_raw.txt`.

## Costs used

Taker fee ceil(0.07*P*(1-P)*100)/100, buy at the ask (NO at 1 - bid). Net CLV = 100 * (closing mid of the same ticker at tip
[winner: normalized pair of mids] - ask - fee). Around P = 0.5 the fee is 2 cents, and half the spread is 0.5 to 1 cent, so
a rule with zero information scores about -2.5 to -3. All p-values below are one-sided (edge > 0), game-clustered bootstrap, 10,000 resamples.

## Test A: GOING winner model vs Kalshi

| Test | n games | net CLV | 95% CI | p | realized net P&L / contract |
|---|---|---|---|---|---|
| A1 buy lean at capture time | 177 | -2.66 | -2.93 to -2.42 | 1.000 | -8.5 |
| A1b buy lean at T-60 | 182 | -2.50 | -2.79 to -2.23 | 1.000 | -9.1 |
| A2 lean only if GOING exceeds market by 5+ pts | 65 | -2.78 | -3.39 to -2.23 | 1.000 | -15.2 |
| A3 fade (buy other side) when GOING exceeds market by 5+ | 65 | -2.14 | -2.68 to -1.51 | 1.000 | +10.2 |
| A4 log loss GOING minus Kalshi close (lower is better) | 182 | +0.0533 | +0.016 to +0.091 | 0.997 (GOING better) | n/a |

GOING log loss 0.7133 vs market 0.6600. The market is the better model with a confidence interval above zero, which agrees
with the earlier finding that GOING's raw combined NBA winner probability is worse than a coin. When GOING disagrees with the
market by 5+ points, the market is closer to right (A3's fade has positive realized P&L, +10 points over 65 games, but its CLV is
still -2.1 and the result is within noise: the CLV check fails, so it is not a pass).

## Test B: internal consistency, bet in the thin market toward the anchor-implied value

Thresholds, fits and strike choice as in PREREG. Gap quantiles are the walk-forward |observed - predicted| medians in points.

| Rule (entry T-60) | n bets / games tested | net CLV | 95% CI | p | realized P&L | |gap| q25/50/90 |
|---|---|---|---|---|---|---|
| B1 1H total vs game total, thr 1.5 | 278 / 303 | -2.55 | -2.75 to -2.35 | 1.000 | +2.6 | 2.1/2.9/4.0 |
| B2 1Q total vs game total, thr 0.75 | 258 / 303 | -2.59 | -2.76 to -2.42 | 1.000 | -0.2 | 0.9/1.3/2.1 |
| B3 1H margin vs game margin, thr 1.0 | 2 / 303 | 1.00 | -2.50 to 4.50 | 0.249 | +52.5 | 0.12/0.26/0.56 |
| B4 1Q margin vs game margin, thr 0.6 | 4 / 303 | -2.25 | -2.75 to -1.75 | 1.000 | -2.8 | 0.09/0.18/0.43 |
| B5a game total toward team-total sum, thr 1.5 | 0 / 303 | n/a | n/a | n/a | n/a | 0.14/0.27/0.66 |
| B5b team total toward (G+-M)/2, thr 1.5 | 0 / 319 | n/a | n/a | n/a | n/a | 0.20/0.31/0.61 |
| B6 winner vs spread ladder, thr 3 pts of prob | 0 / 354 | n/a | n/a | n/a | n/a | 0.7 median, max 3.0 pts |

Secondary entries: T-180 (1H total n 290, -2.30 [-2.67,-1.92]; 1Q total n 273, -2.54 [-2.80,-2.27]) and T-30 (1H total n 274,
-2.58 [-2.72,-2.44]; 1Q total n 261, -2.67 [-2.80,-2.54]); the tiny-n spread rows are in `results.json`. A probit-interpolation variant of
the ladder median (not pre-registered) gives the same numbers to two decimals, so interpolation noise is not the cause of the 1H/1Q total gaps.

Reading: the spread, team-total and winner ladders agree with the full-game ladder to well under a point (winner vs
spread ladder: median 0.7 points of probability, never over 3). Consistency gaps that big do not exist to trade. The
1H and 1Q total ladders differ from a walk-forward fit on the game total by 2.9 and 1.3 points at the median, which is real
disagreement between thin and thick markets, but trading it into the thin market's own close loses 2.5 to 2.7 points, and
realized P&L is roughly zero, so the gap carries no information that the thin market's close does not already hold.

## Test C: staleness (catch-up)

Slope of the change in the gap (T-60 to T-5) on the gap at T-60; -1 would be full closure.

| Market | n games | slope | 95% CI | p (slope < 0) |
|---|---|---|---|---|
| 1H total, |gap| >= 1.5 | 278 | -0.023 | -0.038 to -0.008 | 0.001 |
| 1Q total, |gap| >= 0.75 | 258 | -0.044 | -0.063 to -0.026 | <0.001 |
| 1H margin, all games (not pre-registered) | 303 | -0.20 | -0.28 to -0.14 | <0.001 |
| 1Q margin, all games (not pre-registered) | 303 | -0.15 | -0.21 to -0.08 | <0.001 |
| game total vs team-total sum, all games (not pre-registered) | 303 | -0.57 | -0.67 to -0.46 | <0.001 |

There is a statistically visible but small tendency for gaps to close, mostly by the anchor and period markets
converging, in the last hour. For the totals that matter (large gaps) only 2 to 4 percent closes, far too little to pay a
2-point cost. For margins and team totals the gaps are tiny (below 0.3 points at the median), so 15 to 57 percent closure is
too small in absolute terms to trade. Liquidity: the winner market traded in 98 percent of the last 60 minutes, the full-game
spread in 79 percent, the full-game total in 61 percent; the 1H and 1Q ladders in about 20 to 29 percent (median 5 to 12 minutes
since the last trade at T-60), and team totals in 5 percent (median 23 minutes). So period markets are slower, and so are
the team-total markets, but the spread and fee cost more than the lag is worth. Closing time structure (taken from market metadata): 1Q
and 1H markets stop trading when the quarter or half ends, long after the tip, so no pre-tip "close" is imposed on them; the CLV here is to the last quote at
the tip.

## Power

Observed per-bet standard deviation of net CLV was 1.1 to 2.4 points (smaller than the 3 to 4 assumed in the pre-registration, because
the entry-to-close move is small). At alpha 0.05/25 and 80 percent power the minimum detectable true net CLV is
3.93 * sd / sqrt(n): about 0.5 to 0.7 points for A (n 65 to 182, sd 1.7 to 2.4) and about 0.4 points for B1, B2 (n about 260 to 280, sd 1.4 to 1.7). B3, B4 and all
spread, team-total and winner-ladder rules had 0 to 6 bets and say nothing about edges smaller than the threshold: the gaps simply
are not there. With observed net CLV between -2.1 and -2.8 and intervals well below zero, the sample is not marginal for any
rule that placed bets.

## What failed and abandoned runs

Every test run is in `results.json` (45 entries), including secondary entry times, the probit variant and the not-pre-registered C rows. Nothing was dropped. Rules
that never triggered (B5a, B5b, B6) are listed above with their gap distributions. Period winner markets (1H, 1Q) do not exist
in the settled data for this window.

## Forward test

Nothing deserves one. The only positive realized number (A3 fade, +10 points over 65 games) has net CLV -2.1 and no
mechanism beyond the market simply being better than GOING; testing it forward would just measure noise.
If a forward test were wanted, the only candidate would be "1H or 1Q total versus game total with a gap above 3 points, using resting limit orders rather than the
ask", graded only on games from 2026-12-12 onward, but the data above give no reason to expect that a resting order would earn more than the 2.5
points the taker rule loses.
