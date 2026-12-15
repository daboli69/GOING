# Where is the market wrong? Results (2026-12-15)

Pre-registration: PREREG.md (amendments 1 and 2 dated there). Raw store on the lab server: 3,955 official NBA injury
reports (2026-10-21 to 2026-12-15) and 1,512 Kalshi prop ladders (points, rebounds, assists, threes) with every
strike's minute-level bid and ask from 6 hours before tip. CLV is in dollars per contract (0.01 = 1 cent), net of
Kalshi's fee. Intervals resample whole game dates, or whole events for S2.

## S1. Ladder shape: not decidable, and nothing suggests an edge

Kalshi's ladders are internally very consistent. At tip minus 60 minutes, 9,234 ladders with 37,219 usable strikes
were fitted with a negative binomial; only 24 strikes sat 4 cents or more off the fitted curve (113 at 3 cents, 1 at
6 cents). The pre-registered minimum is 300 signals, so S1 is **not decidable yet**. At the current rate, reaching
300 would take most of the season.

| Threshold | Signals | Taker CLV | Interval | Maker fill rate | Maker CLV (filled) |
|---|---|---|---|---|---|
| 3 cents | 113 | -3.37 c | -5.11 to -1.78 | 12% | -0.48 c (-3.23 to +3.88) |
| 4 cents (primary) | 24 | -3.40 c | -7.59 to +0.09 | 17% | -3.25 c (-4.72 to 0.00) |
| 6 cents | 1 | -3.46 c | | 0% | |

Placebo at 4 cents (random usable strikes, random side): mean -1.91 c, 95th percentile -0.70 c, which is roughly
the cost of crossing the spread and paying the fee. The off-curve strikes did worse than random, so these deviations
do not revert toward the fitted shape by the close. Where Kalshi's ladder looks bent, the bend is information, not
a pricing error.

## S3. Joint pricing: GOING's copula beats independence for the same player; the market side is not decidable

Pairs of strikes nearest 50% in the same game, scored on whether both settled Yes. Out of sample means games from
2026-12-09, after GOING's correlation table was fitted (5 dates).

| Pairs | Out of sample | Both hit | Independence | Copula | Copula minus independence (log loss) |
|---|---|---|---|---|---|
| Same player | 2,729 | 28.8% | 24.8% | 28.4% | -0.0081 (-0.0121 to -0.0047) |
| Teammates | 21,023 | 24.8% | 24.6% | 24.3% | -0.0001 (-0.0003 to +0.0003) |

Same-player legs hit together far more than independence assumes, and the copula captures nearly all of it.
Teammates are close to independent. Any book that prices same-player combinations as independent is underpricing
them by about 4 points of probability on a pair near 50/50. Whether books or Kalshi actually do is **not
decidable**: no permitted source of same-game combo prices exists (Kalshi shows combo quotes only to logged-in
requesters, and sportsbook prices are not collected).

## S2. Availability: the news is real, but what's left after it is smaller than the cost of trading

Events: a key player (C1-D projected minutes of at least 20) newly listed Out or Doubtful in the official report,
at least 20 minutes before tip. Contracts: each teammate's (projected 15+ minutes) points, rebounds and assists
strike nearest 50%, bought at the ask 2 minutes after the report's publication time.

| Run | Events | Contracts | Mean CLV per event | Interval | Placebo 95th percentile | Verdict |
|---|---|---|---|---|---|---|
| Corrected (amendment 2) | 147 | 1,971 | -1.82 c | -2.22 to -1.39 | -0.66 c | **Priced in** |
| First run (bug: ruled-out players missing from ESPN's box score were skipped) | 40 | 538 | -1.33 c | -2.14 to -0.42 | +0.23 c | Priced in |

What happens around the report, averaged over events (corrected run):
- Teammates' Yes prices do rise: +1.75 cents on average from 5 minutes before the report to the close (points +1.99,
  assists +1.35, rebounds +1.01).
- Only about a fifth of that move (median 21%) has happened 2 minutes after publication, so the market is not
  instant.
- But the move still to come, roughly 1.4 cents, is smaller than the spread plus Kalshi's fee. Buying at the ask
  loses about 1.8 cents per contract, more than buying the same contracts at random pregame times (placebo).

The informational edge here is real but thin: the official report moves teammates' prices by about 2 cents on a
50-cent contract, and taking liquidity costs more than that. A maker strategy (resting bids placed before the
report) is not tested by this design and would face adverse selection; it would need its own pre-registration.

## Decision (fixed in PREREG.md)

| Signal | Verdict | Next |
|---|---|---|
| S1 ladder shape | Not decidable (24 of 300 signals); every reading negative | Forward capture continues; expect several months to reach 300 |
| S2 availability | Priced in (fails, below placebo) | Paper log continues as forward evidence; no money |
| S3 joint pricing | Model side: copula beats independence for same-player pairs; market side not decidable | Needs a permitted source of combo prices |

Benjamini-Hochberg across the two primary families: neither S1 nor S2 passes. Nothing here supports betting with
money. The most promising direction is S3: if a permitted source of same-game prices becomes available, the
same-player correlation (about 4 points of probability on a 50/50 pair) is large enough to matter.
