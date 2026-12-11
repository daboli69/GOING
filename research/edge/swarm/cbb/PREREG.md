# Pre-registration: men's college basketball game lines on Kalshi

Written 2026-12-11 before any outcome (settlement, final score, GOING graded result) was opened. What was downloaded
and looked at before this file: Kalshi market metadata (tickers, titles, strikes, open and close times, volume), Kalshi
one-minute and hourly candlestick quotes, GOING pick rows (market, side, line, odds, probability, edge, capture time).
Kalshi settlement results were downloaded in the same API response and were split into a separate file
(`OUTCOMES_DO_NOT_OPEN_BEFORE_PREREG.json` in the scratch folder) that was not read. GOING `result` and `value`
fields in the picks rows are not used until this file exists. Price-only descriptives used for power (below) were
computed from quotes alone.

## Data

- Kalshi series KXNCAAMBGAME (winner), KXNCAAMBSPREAD, KXNCAAMBTOTAL, settled, closed 2026-11-03 to 2026-12-11.
  KXNCAAMB1HWINNER has no settled markets; 1H spread and total (about 255 events, mostly zero volume) are not
  tested and only counted.
- GOING picks (tracker branch picks-2026-11.json and picks-2026-12.json), sport cbb: kind model Winner
  (model probability of the picked side), kind game Spread and Game total (DraftKings line, model margin or total in
  `proj`, `edge` in points). Spread and total picks were retired by GOING on 2026-12-11 (college-core.mjs) so the
  sample ends there; the ensemble log (cbb-ensemble.json) only starts 2026-12-10 and has no graded games, so it is
  not testable here.
- Picks are mapped to Kalshi events by ESPN team abbreviations (fallback: fuzzy team name) on the pick date +-1 day.
  Unmapped games (mostly non-Division I opponents with no Kalshi market) are dropped and counted.

## Entry and close definitions (fixed now)

- Capture time = the pick's `at` timestamp. Entry quote = last two-sided quote (0 < bid < ask < 1) with candle end
  at most 3 hours before capture (one-minute candles, hourly candles if the capture is earlier than 12 hours before
  start). Buy at the ask (YES at yes_ask; NO at 1 - yes_bid). Fee = ceil(0.07 * P * (1 - P) * 100) / 100 at the entry
  price P.
- Close = last two-sided quote at or before start - 1 minute (start = pick `start`), at most 2 hours old.
  Fair closing probability of the side bought = proportional de-vig of the yes_ask and no_ask quotes of that market
  (yes_ask / (yes_ask + 1 - yes_bid)), complemented for NO.
- Net CLV (points) = 100 * (fair closing probability - (entry ask + fee)). Pairs with no entry or no close quote
  are dropped and counted.
- Result check: ROI per contract = (settlement - ask - fee) / (ask + fee) from the Kalshi settlement of the bought
  market. A rule fails the result check if the 95% bootstrap interval of ROI lies entirely below zero.
- Intervals: game-clustered (one pick per game, so a plain game bootstrap), 4,000 resamples, percentile 95%
  interval; p-value one-sided for H1: net CLV > 0 (resampled mean shifted to zero).

## Mapping of GOING picks to Kalshi contracts

- Winner: YES on the picked team's KXNCAAMBGAME market.
- Spread, DraftKings line L on the picked side: if L < 0, YES on "picked team wins by over |L| points"; if L > 0,
  NO on "opponent wins by over L points". Only picks whose line has an exact Kalshi strike are tested for net CLV
  (Kalshi ladders are sparse, roughly every 4 to 5 points), so this is a sub-sample.
- Total, Over L: YES on the "Over L" market with the same strike; Under L: NO on it. Exact strikes only.
- Integer lines: none exist among GOING's spread and total picks (all half-points), so no push handling is needed.

## Tiers

Volume tier = tercile of the event's total contracts traded (both team markets, final volume) among mapped Winner
games: low, mid, high. Book tier: capture-time bid-ask spread of the bought market, at most 1 cent versus 2 cents or
more. Low volume is the staleness hypothesis population.

## Tests (every one is one-sided, H1: net CLV > 0 unless stated; all counted for FDR)

(a) GOING picks versus Kalshi close
- T1 Winner picks, all mapped.
- T2 Winner picks where GOING's probability minus the de-vigged Kalshi mid at capture is at least 3 points
  (GOING's "edge" subset).
- T3 Spread picks, exact strike.
- T4 Game total picks, exact strike.
- T5, T6, T7 T1 split by volume tier (low, mid, high).
- T8 T1 restricted to books with capture spread of 2 cents or more.

(b) Does the GOING model add to the de-vigged market (walk-forward)
- T9 Winner: logit(P_adj) = logit(P_mkt) + a + b * (logit(P_going) - logit(P_mkt)), P_mkt = de-vigged mid at capture of
  the picked team, outcome = picked team wins (Kalshi settlement). For each test day d, a and b are fitted by maximum
  likelihood (two parameters, no penalty) on all games dated at most d - 2 (a gap of one full day); testing starts on the
  first day with at least 200 training games. Statistic: mean log loss of P_adj minus mean log loss of P_mkt on the
  test games (negative = the model adds information), one-sided H1: diff < 0, game bootstrap.
- T10 Same fitted adjustment used as a bet rule: buy whichever side has (P_adj - ask - fee) at least 0.02 at the
  capture quotes; net CLV of those bets (the side's ask and fee, close from that market).
- T11 Spread and T12 Total (all mapped picks, not only exact strikes): P_mkt = Kalshi-implied probability that the
  picked side covers the DraftKings line, obtained by linear interpolation of capture-time de-vigged mids over the
  strike ladder (spread ladder expressed as P(home margin > x); total ladder as P(total > x)); dropped if the line is
  not bracketed by two quotes at most 3 hours old. Feature x = GOING `edge` in points (always signed toward the
  picked side). logit(P_adj) = logit(P_mkt) + a + b * x, same walk-forward and gap, outcome = GOING graded
  result (won or lost; pushes impossible), log loss difference with game bootstrap.

(c) Staleness in low-volume games (winner market, games with a GOING probability)
- T13 Taker rule: low-volume tier winner picks with GOING minus market at least 3 points, bought at the capture
  ask; net CLV versus close.
- T14 Drift slope, low-volume tier: regress (close fair prob of home - capture mid of home) on (GOING home prob -
  capture mid of home); H1 slope > 0, game bootstrap. A slope near zero means the market does not move toward GOING's
  number. Reported in probability points per point of gap.
- T15 Same slope in the mid and high tiers combined (comparison, not a pass condition) and T16 the slope measured
  from the market's opening quote (first two-sided hourly quote after open) to close against GOING minus opening mid
  (descriptive; GOING's number did not exist at open so this only shows whether the market converges to the model
  over its life).

Descriptive only, not hypothesis tests: DraftKings posted price versus Kalshi close for spread and total picks
(sportsbook CLV against Kalshi), the market structure (spreads, volume, age of quotes), 1H counts.

## Pass bar

A rule passes only if net CLV > 0 with game-clustered 95% interval above zero and the ROI result check does not
contradict it. Log loss tests (T9, T11, T12, T14) pass if the one-sided p < 0.05 and, for T9, T11, T12 they must
also convert into a passing bet-rule (T10, or a net CLV test on the same rule for T11 and T12). All 16 tests go
to the coordinator's Benjamini-Hochberg correction. Any extra exploratory cut is labelled preregistered=false.

## Power

Price-only descriptives (computed before this file, no outcomes): net CLV per pick has mean about -2.4 to -2.7
points and standard deviation about 0.9 to 1.4 points (Winner n 1,120: mean -2.42, sd 0.93; Spread exact strike n 271:
mean -2.60, sd 1.39; Total n 253: mean -2.70, sd 1.30). The median capture spread is about 1 cent. The edge needed is
therefore gross closing value of more than about 2.4 points (half spread plus the fee, 1.7 to 1.8 cents at mid prices).
With sd 1 and 1,120 games the standard error of mean net CLV is about 0.03 points; with 260 games about 0.08. At alpha
0.05 / 16 (one-sided) and 80% power the minimum detectable net CLV is about 0.15 points for T1 and about 0.3 points
for T3 and T4, and about 0.25 points for a tercile (n about 370). Those are far smaller than the 2.4 point
shortfall, so the CLV tests are very well powered against any realistic edge. The result check is weak: ROI per
contract has sd near 1, so SE is about 3% at n 1,120 and 6% at n 260, and it can only exclude strongly negative
returns. The log loss tests need roughly a 0.002 improvement in mean log loss to be detected at n about 900 test games
(per-game difference sd about 0.03 to 0.05).
