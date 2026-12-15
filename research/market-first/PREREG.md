# Where is the market wrong? Pre-registration

Written 2026-12-15, before any of the outcome data named below was downloaded. Every signal is judged first by closing
line value (CLV) at Kalshi, an exchange whose order books, trades and settlements are public. Results at settlement
come second. No market here is traded; the paper-trading log records orders that would have been placed.

## Raw material (all timestamped with when it became knowable)

| Source | What | Knowable at |
|---|---|---|
| Official NBA injury report (ak-static.cms.nba.com, published every 15 minutes) | raw PDF, parsed rows | the file's Last-Modified time |
| Kalshi public API: NBA player prop ladders (KXNBAPTS, KXNBAREB, KXNBAAST, KXNBA3PT) | 1-minute bid/ask candles, every trade with taker side | the candle's end time; the trade's time |
| hoopR/ESPN box scores (tip times, minutes, results) | per game and player | after the game; used only for outcomes and pre-game history |

Raw files are stored unchanged (gzip) with the time GOING fetched them. Point-in-time rule: a decision at time t uses
only records knowable at or before t. Terms: both sources are public; nothing is fetched behind a login or a block.
Sportsbook prices are not collected for this study.

## Common definitions

- Mid = (best Yes bid + best Yes ask) / 2 from the last 1-minute candle closing at or before the time (see amendment 1). A quote is usable when bid > 0, ask < 1 and ask - bid <= 0.06.
- Close = mid at tip - 2 minutes. Tip = the ESPN scheduled start.
- Taker cost = ask (buying Yes) or 1 - bid (buying No) plus the fee 0.07 x P x (1 - P) per contract (100-lot orders, so
  rounding is negligible). Maker: a resting buy at the bid fills only if a later trade before tip printed at or below
  that price with the taker selling into it; maker fee 0.0175 x P x (1 - P).
- CLV (cents) = close mid - entry cost for Yes (1 - close mid - entry cost for No).
- Intervals: bootstrap over whole game dates (2,000 draws). Placebos: 200 draws.

## S1. Ladder shape: market-implied distribution

At decision time Td = tip - 60 minutes, for each (player, stat) ladder with at least 3 usable strikes, fit a negative
binomial (mean, size) to the strike mids, P(X >= k), by least squares. Deviation d = mid - fitted for each strike.
Signal: |d| >= 0.04 (primary; 0.03 and 0.06 reported, not chosen). Buy Yes when d < 0, No when d > 0.

- Window: games 2026-11-15 to 2026-12-14 (backfill), then forward from 2026-12-16.
- Pass (taker): mean CLV net of fee > 0 with interval above 0, at least 300 signals, and above the placebo's 95th
  percentile (placebo: the same number of usable strikes chosen at random from the same ladders, with a random side).
- Maker variant reported alongside, with its fill rate.
- Secondary (descriptive): does the GOING UP model (C1-D) distribution agree with the direction of d?

## S2. Availability: official report changes

Event: a player listed Out or Doubtful in report n who was Questionable, Probable, Available or absent in report n - 1
for the same game, with t0 = report n's Last-Modified time, at least 20 minutes before tip, and C1-D projected minutes
of at least 20. Affected contracts: teammates (C1-D minutes >= 15) on the Points, Rebounds and Assists ladders, the strike
whose mid at t0 - 1 minute is nearest 0.5 and between 0.25 and 0.75. Expected direction: Yes rises.

- Measures: signed mid changes from t0 - 5 minutes to t0, t0 + 2, + 5, + 15, + 30 and close; share already moved by
  t0 + 2 minutes (the earliest a 2-minute capture could act).
- Trade: buy Yes at the ask at t0 + 2 minutes; CLV to close net of fee. Events are the bootstrap unit.
- Window: the 2026-27 season through 2026-12-14 (backfill), then forward.
- Pass: mean CLV > 0 with interval above 0 over at least 30 events, and above the placebo's 95th percentile (placebo: the
  same contracts at random pregame times with no report change for that team in the prior 60 minutes).

## S3. Joint pricing (same-game)

Kalshi publishes no NBA combo prices (combo quotes go only to logged-in requesters) and sportsbook same-game prices are
not collected, so the market comparison is **not decidable** with permitted data. The model side is tested: for pairs
of a player's stats and teammate pairs, the observed joint hit rate of two Overs at their Kalshi strikes nearest 0.5,
against (a) independence and (b) GOING's same-game copula, on 2026-27 games, scored by log loss with game-date
bootstrap.

## Decisions fixed now

- A signal that passes gets a paper-trading log from its first forward slate and is reported weekly; nothing is
  traded with money unless the owner decides so after at least 30 forward slates.
- A signal that fails is reported as "priced in" with its numbers. One not yet at its minimum sample is "not
  decidable yet" with the count still needed.
- Multiple testing: S1 and S2 primary tests are two families; Benjamini-Hochberg at 10% across them.

## Amendment 1 (2026-12-15, before any analysis of the downloaded prices)

Kalshi returns a candle only for minutes in which the quote or a trade changed: in a sample market all 32 gaps between
candles opened exactly at the previous close. A 3-minute staleness cap would therefore discard valid unchanged quotes.
The as-of price is the last candle at or before the time, with no cap, and no price before a market's first candle.

## Amendment 2 (2026-12-15, after the first S2 run; disclosed as a post-hoc implementation fix)

The first S2 run skipped 392 of 466 report changes as "player not in box score": ESPN's box scores omit players who
did not dress, so the code could not look up the ruled-out player's projected minutes, which the pre-registered
rule requires. The fix takes his team and C1-D projected minutes from his most recent earlier game when he is absent
from this game's box score. No threshold, measure or pass rule changed. Both runs are reported: the first run had 40
events, mean CLV -1.33 cents (interval -2.14 to -0.42), placebo 95th percentile +0.23 cents, not passing.
