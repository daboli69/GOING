# Edge swarm: combined results

Eight agents each tested one market family the first edge study (`research/edge/FINDINGS.md`) had left out. They all
followed `BRIEF.md`: rules written before any outcome data, Kalshi taker fee and bookmaker margin counted, net
closing-line value (CLV) as the main test, walk-forward splits, and a power estimate. Each folder holds that agent's
PREREG.md, REPORT.md, results.json and scripts. `bh.json` has the false-discovery correction across all of them.

## Short answer

No market tested here can be beaten with the data GOING has. Every bet rule that placed enough bets to judge lost
between about 1.3 and 2.8 points per contract to the close after the spread and the fee. GOING's own models (NBA, NFL,
NHL, college basketball, UFC, TD and yardage) never added information to the Kalshi price, and where the sample was
large enough to tell, the model was worse than the market. A scan of about 106 million ladder pair-minutes found no
model-free lock that paid after fees before tip-off.

## Results by market

| Market | Sample | Best pre-registered bet rule, net CLV (points) | GOING model vs market | Verdict |
|---|---|---|---|---|
| NBA first basket | 181 games | not testable: Kalshi has never listed a first-basket market | calibrated on its own (slope 0.98) | no market to trade |
| NFL touchdowns | 135 games | GOING anytime TD picks −2.02 (−2.07 to −1.96); longshot NO −1.59 | raw model worse by 0.015 log loss | no edge |
| NBA game lines | 354 games | 1H total gap −2.55, 1Q total gap −2.59, GOING winner −2.50 | GOING 0.713 vs Kalshi 0.660 log loss | no edge |
| NHL games, first goal | 474 games | GOING winner −1.73 (14 games); first-goal buy-all −1.32 | weight on model 0.05 | no edge, model test underpowered |
| College basketball | 1,120 games | GOING winner −2.42 (−2.48 to −2.37); spread −2.60; total −2.70 | adds nothing (log loss diff +0.0004) | no edge, well powered |
| UFC | 707 fights | longshots −2.28, favorites −2.76, ensemble edge rule −2.34 | ensemble 0.664 vs Kalshi 0.594 | no edge |
| NFL games and yards | 41 games (winner), 54 (yards) | winner −2.43, yardage picks −2.48 | yardage model worse by 0.020 | no edge; wind test underpowered |
| Structural (model-free) | 1,816 games | zero after-fee locks before tip-off | n/a | no lock |

## The false-discovery correction

There were 120 pre-registered tests with p-values. After Benjamini-Hochberg at 10%, five survive. None of them is a
bet:

- NBA 1Q and 1H total ladders drift slightly toward the full-game total in the last hour (slope about −0.04). The
  gaps close only 2 to 4%, far too little to pay a 2.5-point cost.
- College basketball prices drift toward GOING's number over a market's whole life (slope +0.044). GOING's number
  doesn't exist when the market opens, and an exploratory taker at the opening ask lost 9 to 11 points.
- NHL Over prices rise about 0.5 points more when a backup goalie starts. It's a real reaction but a fifth of the cost.

The smallest p-value from any pre-registered bet rule was 0.15, on 3 games (the NFL wind Under without retractable
roofs), and its q-value is 1.

## What is worth keeping an eye on

Three small leads came up, none strong enough to bet:

1. **UFC method-of-victory locks.** With every quote at most 2 minutes old, 18 of 932 fighter-fights showed a
   locked profit after fees between the winner market and the three method markets, mostly 1 to 3 points. These
   were exploratory, and candles carry no order sizes, so nobody knows whether they would fill. A cheap forward
   check would log order-book depth on those legs for fights from 2026-12-12 onward and see whether a lock fills at
   25 or more contracts.
2. **NFL wind.** Outdoor games forecast at 12 mph or more lost 1.37 points instead of the 2.89-point calm baseline,
   so the market seems to price wind late, though not enough to trade. A forward test needs about 24 qualifying
   games.
3. **In-play first-scorer bids.** After the first score, stale bids briefly let you buy NO on every remaining player
   for a profit. Only one episode had depth (2 cents on 39 contracts). It's a latency race against market makers,
   not something GOING can win.

## Why everything lands at about −2.5

The figure barely depends on the rule. Half the bid-ask spread plus the taker fee comes to roughly 2 to 3 points on a
typical Kalshi sports contract, and closing prices in these markets move very little in the final hour. A rule has
to predict where the close will go by more than that amount. None of GOING's models do, and the market's own
calibration is close to perfect (slope 1.08 for both NFL TDs and UFC, with intervals that include 1).

## Limits

- Kalshi has no listed markets for NBA first basket, NFL anytime TD under its own series, NHL saves ladders, NBA
  1H/1Q winners or NHL 1P both-teams-to-score in the windows, so those were not tested.
- The NHL ensemble (14 usable games), NFL winner (41 games) and NFL wind (6 games) tests are too small to say "no
  edge". The answer there is "can't detect one".
- Results-based checks (ROI) are weak everywhere. Their intervals run about ±2 to ±40%. The verdicts rest on CLV,
  which is precise.
- The structural scan used one-minute candles and trade sizes, not the historical order book, so a sub-minute lock
  could have been missed.
