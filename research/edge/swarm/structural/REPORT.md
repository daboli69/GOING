# Structural mispricing inside Kalshi sports: report

## Short answer

No. Across 1,816 games (195 NBA, 217 NHL, 58 NFL, 1,346 college basketball) from 2026-11-12 to 2026-12-11, no
pre-game price relationship that must hold regardless of any model was violated by enough to lock a profit after
Kalshi's taker fee. Zero net locks in about 100 million ladder pair-minutes, 265,000 winner-pair minutes and every
exclusive-set minute. Prices cross (the higher rung's bid exceeds the lower rung's ask) a few hundred times, but by at
most 1 to 4 cents gross, and the two taker fees (at least 1 cent per leg, usually 2 to 4 cents a pair near the middle of
the price range) eat all of it. In-play there are a few first-scorer "locks" (stale bids on players who can no longer score
first), but only one game had trade depth of 10 contracts at 1 cent or more (2 cents on 39 contracts, about 80 cents).
The pass bar (>= 1 point after fees, depth >= 10, >= 20 games) is not met by any structure. GOING has nothing to
harvest here. Nothing needs a forward test.

Pre-registration: `PREREG.md`, written before any outcome was touched. No outcomes were ever downloaded, because a
structural lock does not depend on one (the `result` field was dropped at download).

## Data and method

- Markets: Kalshi settled markets closing in the window, from series NBA (GAME, SPREAD, TOTAL, TEAMTOTAL, 1H, 1HSPREAD,
  1HTOTAL, PTS, REB, AST, 3PT, FIRST not available), NHL (GAME, SPREAD, TOTAL, TEAMTOTAL, PTS, FIRSTGOAL), NFL (GAME,
  SPREAD, TOTAL, TEAMTOTAL, 1H, 1HSPREAD, 1HTOTAL, RECYDS, RSHYDS, PASSYDS, FIRSTTD), NCAAMB (GAME, SPREAD, TOTAL,
  TEAMTOTAL, 1H, 1HSPREAD, 1HTOTAL). 172,209 tickers, 172,209 candle series (one-minute yes bid/ask close), fetched for
  5 to 7 hours before each game's last close.
- Series with zero settled markets in the window, so not testable: KXNBAFIRSTBASKET, KXNHLSAVES, KXNBA1HWINNER,
  KXNFLANYTD, KXNFL1HWINNER (the half winner was tested through KXNBA1H, KXNCAAMB1H, KXNFL1H, which have a Tie leg).
  KXNHLGOAL (anytime goal) was not downloaded: it is a single yes/no per player, not a ladder.
- Pre-game phase: start of play detected per game from the winner market (mid move >= 3 points plus 5-minute volume >=
  3000), fallback close minus a sport duration (1,606 detected, 210 fallback), cutoff 5 minutes before. Candles are
  emitted only on updates, so a leg's quote is its last candle (A1 in the PREREG); an opportunity must be created by an
  update. There were zero opportunities before this filter, so it did not matter.
- Fees: ceil(0.07 * P * (1 - P) * 100) / 100 per contract per leg at the price paid, buys at the ask, sells as NO at
  1 - bid. Per-contract ceilings are slightly conservative.
- Structures: ladders (all pairs k_L < k_H: buy YES_L at ask, NO_H at 1 - bid; the winner market counts as rung 0.5 of the
  spread ladder for NBA, NHL, CBB, and the half winner as rung 0.5 of the 1H spread); cross-side (A wins by over x and
  B wins by over y exclusive, buy NO on both); complement winner pairs (YES-YES and NO-NO; NFL YES-YES excluded for
  ties); exclusive sets (NO on the best subset, valid even if the list is not exhaustive: profit = sum(bid_i - fee_i) - 1;
  YES on all legs only as a candidate for first-scorer sets and a true lock for 3-way half winners).
  The NO-subset form is a superset of the pre-registered NO-on-all rule (it picks the legs that add profit); it was
  fixed before counts were computed and is flagged here for transparency.

## Results by test (pregame, primary)

All net locked profits are 0 after fees, so the per-game verified net profit is 0 with interval [0, 0] and p = 1 for every
registered test. "Gross" counts are pair-minutes where the violation exists before fees.

| Test | Games | Pair/set minutes checked | Gross crossings (before fee) | Best gross | Net locks after fee |
|---|---|---|---|---|---|
| T1 NBA player ladders | 195 | 8.0M | 8 | 1c | 0 |
| T2 NHL points ladder | 217 | 0.65M | 0 | n/a | 0 |
| T3 NFL player ladders | 58 | 8.6M | 35 | 3c | 0 |
| T4 NBA lines (+ cross-side) | 195 | 40.8M (+23.0M) | 12 (+24) | 2c | 0 |
| T5 NHL lines (+ cross-side) | 217 | 2.0M (+0.76M) | 0 (+272) | n/a | 0 |
| T6 NFL lines (+ cross-side) | 58 | 6.6M (+5.3M) | 2 (+0) | 1c | 0 |
| T7 CBB lines (+ cross-side) | 1,346 | 39.5M (+16.9M) | 272 (+1,222) | 4c | 0 |
| T8 winner pairs | 1,816 | 265k | 452 YES-YES, 652 NO-NO | 2c | 0 |
| T9 first-goal / first-TD sets | 275 | 51k | max sum of bids 112c (goal), 109c (TD) | best net -2c | 0 |
| T10 3-way half winner | 790 | 62k | max sum of bids 102c (NBA) | best net -2c | 0 |

Why gross crossings do not survive: a lock needs gross edge > fee(ask_L) + fee(bid_H). Fee is at least 1 cent a leg
even at 1 cent or 99 cents, 2 cents at 50, so a pair at mid-range prices needs more than 4 cents of crossing; the
observed crossings are 1 to 4 cents and the 4-cent ones were at prices where fees are 2+2. The YES-on-all
first-goal book showed a best gross of 12c but net -24c, because roughly 35 legs each pay at least 1 cent.
Walk-forward split (before 11-27, from 11-29) is moot: no rule has a parameter and neither half contains a lock.

## In-play (descriptive, exploratory, preregistered: false)

Same detection after the detected start of play (to 5 minutes after the last close). 140 pair-minutes with a net lock,
all but one in the first-goal and first-TD NO-subset (an exclusive set after the first score; stale bids on players who
can no longer score first, plus the scorer's own market quoted 99/100). They collapse to 30 episodes in 16 games.
Same-minute trade depth (takers selling at or above the bid, min over legs): 1 episode with depth >= 10 and net >= 1c
(NFL KC vs BUF, 2 cents, 39 contracts). Best episode in size (96c, NFL ATL vs MIN) has legs on two players both quoted 99,
which contradicts exclusivity (or reflects a settlement or review artefact), and had zero qualifying trades on one leg.
In any case these are a latency race against the scoring play, not a model-free pregame mispricing, and one game
meets the depth bar against the 20-game bar. One live ladder crossing (NFL totals, 1 cent, depth 0). Not a finding.

## Power

A lock has no sampling noise, so the question is frequency. With zero found, the one-sided 95% upper bound on the
share of games with a pregame lock is 3/n: about 1.5% for NBA (195), 1.4% for NHL (217), 5% for NFL (58), 0.22% for
CBB (1,346) and 0.17% pooled (1,816). A rarer opportunity cannot be excluded but at a few cents and under 10 contracts
would not repay engineering effort. Edge the pass bar needed: >= 1 point net at >= 10 contracts on >= 20 games.

## Limits, honestly

- One-minute candle closes are end-of-minute snapshots. A sub-minute dislocation that a faster taker captured would
  show as a trade rather than a standing quote and cannot be seen here. This study speaks to standing quotes, not
  to the race for fleeting ones.
- No historical order book, so depth is only a trade-based lower bound; but nothing needed depth in pregame.
- Detected start of play has ~5 to 15 minutes of error; 210 games use the duration fallback. A pregame lock within 15
  minutes of the cutoff would be mislabelled, but zero locks exist anywhere in the fetched window anyway.
- Untested: first basket (no markets in window), NHL saves (no markets), the real order book for fees on very large size,
  quarter markets, and same-game exclusive sets such as race-to-N and cross-series coherence between totals and team totals
  (no exact relation exists).

## Runs and p-values

Registered: T1 to T10, all p = 1.0 (no verified lock). Exploratory: X1 live first-scorer sets (p about 0.37 for a
positive mean over 275 games, but 1 game and 80 cents, so not a result) and X2 live ladders (nothing). Operational note: the
first candle download hit a JSON size limit at 152k tickers and was resumed in a second file; no data were dropped.
detect.py was run three times (pregame, live, and with extra diagnostics added), each with the same rules and counts.

## Forward test?

No. Not worth a forward test: nothing structural to catch pregame. If someone still wants to watch it, a live monitor on
first-scorer sets after the first score would need sub-second reaction and tens of cents per game at best.

Files: `PREREG.md`, `results.json`, `scripts/` (meta.mjs, build_list.py, fetch_candles.mjs, detect.py, aggregate.py,
fetch_trades.mjs, verify_live.py), `data/diag.json`, `data/diag_live.json`, `data/verify_live.json`.
