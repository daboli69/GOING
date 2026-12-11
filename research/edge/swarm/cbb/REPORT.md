# Men's college basketball game lines on Kalshi: report

## Short answer

No edge. GOING's college basketball picks, taken as Kalshi orders at the ask when the pick was captured, lose about
2.4 to 2.7 points per contract to Kalshi's de-vigged close after the fee. The GOING model adds nothing to the
de-vigged market in walk-forward tests, in any liquidity tier. Low-volume games are not stale: their prices at capture are
within about 0.3 points of the close on average and do not drift toward GOING's number. Kalshi college basketball
books are tight (median capture spread 1 cent) and deep (median 118,000 contracts traded even in the lowest third of
games), so the premise that small-conference books are thin and stale does not hold for this window.
Nothing here deserves a forward test.

## Data window and counts

- Kalshi settled markets closed 2026-11-03 to 2026-12-11: KXNCAAMBGAME 1,772 events (3,544 markets), KXNCAAMBSPREAD
  1,724 events (24,661 markets), KXNCAAMBTOTAL 1,724 events (31,402 markets). KXNCAAMB1HWINNER has none; 1H spread
  (253 events) and 1H total (259 events) are mostly zero volume and were not tested.
- GOING cbb picks in the tracker branch: 1,454 Winner, 621 Spread, 639 Game total, dated 2026-11-13 to 2026-12-16.
  Spread and total capture was retired on 2026-12-11. The forward cbb record and ensemble log (cbb-record.json,
  cbb-ensemble.json) start 2026-12-10/11 and have 0 graded games, so there is nothing forward to test yet.
- Mapped to a Kalshi game event: 1,205 of 1,454 games (the rest are mostly non-Division I opponents with no Kalshi
  market, a few are name-matching misses). With an entry and a close two-sided quote: 1,120 Winner games.
- Spread and total: Kalshi ladders are sparse (a strike every 4 to 5 points), so only 271 spread and 253 total picks have a
  contract at exactly the DraftKings line. Net CLV is tested on those. Model-information tests use all picks via
  interpolation across the ladder (607 spread, 622 total).
- Liquidity (Winner games, contracts traded over the event): terciles split at 241,000 and 708,000; medians 119,000,
  437,000 and 1,573,000. Capture spread: median 1 cent, 97% of captures at 1 cent or less. Spread and total ladder
  markets are thinner (spread market median volume about 3,000 contracts) but the picked-strike books were still 1.1
  cents wide on average.

## Costs used

Buy at the ask (NO at 1 - yes_bid). Fee ceil(0.07 * P * (1 - P) * 100) / 100: mean 1.7 cents on winners, 2.0 on
spread and total picks. De-vigged close by proportional de-vig of the yes_ask / no_ask pair. Capture time is the pick's
timestamp (median 48 minutes before start for Winner, 22 for spread and total); close is the last quote at least one
minute before start.

## Tests (all pre-registered in PREREG.md before outcomes were opened; every test is also in results.json)

(a) Net CLV of GOING picks versus the Kalshi close (one-sided p for net CLV > 0; game-clustered 95% interval):

| Test | n games | Net CLV (pts) | 95% interval | p | Gross CLV | ROI per contract (95%) |
|---|---|---|---|---|---|---|
| T1 Winner, all | 1,120 | -2.42 | -2.48, -2.37 | 1.00 | -0.75 | -6.0% (-10.6, -1.4) |
| T2 Winner, model above market by 3+ pts | 288 | -2.42 | -2.54, -2.30 | 1.00 | -0.45 | -12.9% (-26.5, 0.6) |
| T3 Spread, exact strike | 271 | -2.60 | -2.76, -2.44 | 1.00 | -0.60 | +2.8% (-8.4, 13.8) |
| T4 Total, exact strike | 253 | -2.70 | -2.86, -2.54 | 1.00 | -0.70 | -12.1% (-23.9, -1.0) |
| T5 Winner, low volume third | 374 | -2.36 | -2.46, -2.26 | 1.00 | -0.80 | +2.6% (-3.9, 9.0) |
| T6 Winner, mid volume third | 373 | -2.38 | -2.45, -2.30 | 1.00 | -0.68 | -9.1% (-16.8, -0.7) |
| T7 Winner, high volume third | 373 | -2.54 | -2.64, -2.44 | 1.00 | -0.77 | -11.4% (-19.6, -2.6) |
| T8 Winner, capture spread 2c+ | 27 | -2.69 | -2.97, -2.42 | 1.00 | -0.76 | +0.5% (-28.4, 32.1) |

Gross CLV is the close minus the ask before the fee. It is negative everywhere because the ask sits half a spread
above the mid and the mid does not move toward GOING's side. The spread and total ROI points (+2.8% on spreads) are
inside the noise of a 271-game sample and disagree with the CLV sign, which is why the pre-registered rule judges CLV first.
Exploratory cuts (preregistered false) all lose too: capture spread at most 1 cent -2.42 (n 1,093), model gap of 5+ points
-2.43 (244), model below the market -2.40 (709), home-side picks -2.39 (922), away-side picks -2.59 (198).
DraftKings's posted implied probability on spread and total picks was 2.3 to 2.6 points worse than Kalshi's fair close
(sportsbook vig), so the sportsbook is not a cheaper way to take the same side.

(b) Does the model add information (walk-forward by date, two-day training gap, minimum 200 training games, 100 for
ladder tests):

| Test | n test games | Log loss diff, model minus market (95%) | p (model improves) | Fitted slope b |
|---|---|---|---|---|
| T9 Winner | 845 | +0.0004 (-0.0018, +0.0025) | 0.66 | -0.03 |
| T11 Spread (Kalshi ladder-implied cover probability vs GOING edge) | 453 | +0.0048 (-0.0023, +0.0120) | 0.91 | -0.02 |
| T12 Total | 499 | +0.0010 (-0.0053, +0.0077) | 0.60 | -0.03 |

The fitted weight on the GOING model is zero to slightly negative in every fit (in-sample over all spread picks b is
-0.003 per point of edge and over all totals -0.028). T10 (the bet rule from the T9 adjustment) found only 4 bets with
at least 2 cents of adjusted edge out of 845, so it cannot be tested; the adjustment is essentially the market
unchanged. Across all 607 spread and 622 total picks Kalshi's ladder-implied cover probability at the DraftKings line
averages 50.1%, and the actual cover rates are 50.2% and 48.1%: the sportsbook line and Kalshi agree and the GOING edge
value (mean 5 to 6 points) did not predict covers.

(c) Staleness in low-volume games:

| Test | n | Result |
|---|---|---|
| T13 Low-volume third, model above market by 3+ pts, buy at capture ask | 74 | net CLV -2.36 (-2.52, -2.21), p 1.00 |
| T14 Slope of (close - capture mid) on (GOING - capture mid), low third | 374 | -0.001 (-0.005, +0.002), p 0.78 |
| T15 Same slope, mid and high thirds | 746 | +0.001 (-0.002, +0.004), p 0.22 |
| T16 Slope of (close - opening mid) on (GOING - opening mid), all / low / mid+high | 1,120 / 374 / 746 | +0.044 / +0.058 / +0.047, p 0.0015 / 0.035 / 0.0015 |

At capture, the close differs from the mid by 0.30 points on average in the low third, 0.28 in the mid and 0.52 in the high
third: there is almost no price movement left for a taker to harvest. Over the whole life of the market (opening quote at
least 6 hours before start, median 95 hours) prices do move toward GOING's number, by about 4 to 6 percent of the gap
(T16, descriptive in the plan). That is the market learning what the Barttorvik-style model already knew, and it is not
tradable: the exploratory rule of taking the opening ask on the side GOING prefers (gap at least 3, 5 and 8 points) loses
-11.3, -10.5 and -9.0 points net (n 963, 861, 702) because the opening books are wide, and GOING's number did not exist at
the open. A 4% convergence of a 5-point gap is 0.2 points, against 2.4 points of cost.

## Power

Net CLV per pick has sd about 0.9 to 1.4 points. Standard error is about 0.03 points at n 1,120, about 0.05 for a tercile
and about 0.08 for the 271 spread and 253 total picks. At alpha 0.05/16 and 80% power the minimum detectable net CLV is
about 0.15 points (T1), 0.25 (terciles) and 0.3 (spread, total, T13 about 0.5 at n 74). Every observed value is more than 2
points below zero, so the sample is far larger than needed to say no realistic positive edge exists for the picks as
captured. Weak points: the result checks (ROI) only exclude strongly negative returns (SE 3% to 6%); the log loss tests
detect improvements of roughly 0.002 at n about 850; the low-volume spread and total cut is not examined because the exact
strike sample is small; spread and total picks cover Nov 13 to Dec 11 only.

## What failed and caveats

- Every net CLV test failed (p about 1.0). No test passed, so the Benjamini-Hochberg step has nothing to rescue. The only
  small p-values are T16 (descriptive, 0.0015 to 0.035) and they do not translate into a positive net CLV bet.
- Volume tier uses final contract volume, which is known only after the game. Capture spread and quote age were also checked
  and give the same picture.
- "Low volume" here is relative; the lowest third still traded a median 119,000 contracts. Very small games (under 20,000
  contracts, 10th percentile about 15,000 over all game markets) are too few among GOING's picks to split further.
- Winner picks were mapped by ESPN abbreviation and fuzzy name; 249 unmapped games were dropped without checking
  outcomes, so a mapping bias is unlikely but untested. Spread picks with Kalshi strikes at exactly the DraftKings line
  are about 44% of all spread picks.
- The GOING "model" probability for Winner is a pregame baseline, not the margin ensemble. The ensemble only exists
  from 2026-12-10 and cannot be graded yet.
- Not tested: 1H markets, sub-minute order-book timing, resting-order (maker) strategies, other Kalshi college sports.

## Forward test

None recommended. If the coordinator wants a cheap monitor anyway: grade only games from 2026-12-12 onward, buying at the
ask at capture whichever side GOING's ensemble prefers by 3 or more points over the de-vigged Kalshi mid, and require net
CLV above zero with a game-clustered interval above zero after 300 games. Given a 2.4 point shortfall, the expected
outcome is a clean fail.

Scripts: `research/edge/swarm/cbb/scripts/` (kmk.mjs, map.py, build_tickers.py, ladder_list.py, kcandles.mjs,
kcandles_h.mjs, lib.py, an_ac.py, an_b.py, an_c2.py, an_c3.py). Raw downloads stay in the scratch folder.
