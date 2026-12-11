# Pre-registration: NFL game lines and yardage props on Kalshi

Written 2026-12-11 before any outcome was downloaded. Allowed so far: GOING pick files with the result/value/graded
fields not read, Kalshi market metadata (tickers, strikes, titles), and prices. Kalshi market downloads drop the
`result`, `settlement_value` and `expiration_value` fields on receipt. Outcomes (Kalshi results, nfl.json final scores)
are touched only after this file is written.

Series: KXNFLGAME, KXNFLSPREAD, KXNFLTOTAL, KXNFLRECYDS, KXNFLRSHYDS, KXNFLPASSYDS. Window: games from 2026-09-01 to
2026-12-11. Touchdown props are out of scope.

## Costs and definitions

- Fee per contract = ceil(0.07 * P * (1 - P) * 100) / 100, paid on entry at the ask (YES at yes_ask, NO at 1 - yes_bid).
- Prices are 1-minute candle bid/ask closes (kcandles.mjs). Entry quote = last two-sided candle at or before the entry
  time. Close quote = last two-sided candle at or before kickoff minus 1 minute (kickoff from the market's
  occurrence_datetime or nfl.json kickoff_utc). A bet with no two-sided close within 120 minutes before kickoff is
  dropped and counted.
- De-vigged close for a binary market: p = yes_ask / (yes_ask + (1 - yes_bid)) (proportional, same as common.py prop(a,c)).
  For KXNFLGAME the close of the team market is used on its own; the opposite-team market is a cross-check only.
- Net CLV (points) = 100 * (devigged close prob of the side bought - (entry ask + fee)). Positive is good.
- Inference: game-clustered bootstrap (10,000 resamples of games, mean of per-game mean CLV weights by bet count, i.e.
  resample games, pool their bets), 95% percentile interval, one-sided p = share of resampled means <= 0.
- Result check: log loss of the side's probability vs market close probability (positive diff = worse than market) and
  ROI at the entry price, using Kalshi settlement. A test passes only if net CLV > 0 with interval lower bound > 0
  and the result check does not contradict it (ROI > 0 and log loss diff <= 0 at the point estimate).
- Walk-forward: all rules below are fixed in advance with no fitted parameters, so nothing is fitted on any half. I still
  report the first half (games before 2026-11-15) and second half (from 2026-11-16, one day gap) separately as a stability
  check. No threshold is tuned.

## Tests (all pre-registered; each is counted in the false-discovery family whether it passes or not)

T1 Winner, all games. For every game in nfl.json with a forecast and a KXNFLGAME market, bet the champion's
predicted winner (champion p_home vs 0.5) at the Kalshi yes ask at the forecast archive time (archived_at, about 30
minutes before kickoff). Metric: net CLV vs close.

T2 Winner, disagreement. Same, but only when champion probability minus the de-vigged Kalshi probability at archive time is
>= 3.0 points (fixed). Side bought is the side the champion likes more than the market does (may be the underdog).

T3 Winner, ensemble. Same as T2 but using the mean probability of the six non-champion models instead of the champion.

T4 Yardage picks pooled. Tracker prop rows (sport nfl, kind prop, market Receiving/Rushing/Passing, side Over,
tools['nfl-best'].lean true) mapped to the Kalshi ticker with the same player and strike = line. Entry at the ask in
the candle at the pick's `at` timestamp (not the pick's own odds). Games with kickoff after 2026-12-11 are excluded.
T5, T6, T7: the same split by stat (Receiving, Rushing, Passing).
T4b (secondary, same family): all Over rows regardless of lean flag.

T8 Weather, totals. Outdoor stadiums only (roof 'dome' per weather.mjs excluded; retractable counted as outdoor
and also reported with them excluded). Forecast = Open-Meteo Previous Runs API wind_speed_10m_previous_day1 (the
forecast issued one day before) at the kickoff hour, in mph. Rule: sustained forecast wind >= 15 mph. Action: at
kickoff minus 24 hours buy NO (Under) on the KXNFLTOTAL strike whose yes mid is closest to 0.50 with both sides
quoted. Metric: net CLV vs close. A second condition for the rule: gust >= 25 mph is exploratory only.

T9 Weather, passing yards. Same wind rule and entry time. Action: for each starting QB's KXNFLPASSYDS ladder in a
windy game, buy NO on the rung whose yes mid is closest to 0.50 at entry (one rung per QB-game). Net CLV vs close.

T10 Weather placebo. Same actions as T8 in games with wind < 8 mph (should show no systematic CLV; a nonzero result
here would indicate the test measures drift, not weather). Reported only, not a pass condition.

T11 Ladder consistency (descriptive, outcome-free). For each yardage event (player, stat), spread event and total
event, at every 5-minute mark in the 4 hours before kickoff, take rung pairs (low strike L, high strike H) and test
the locked arbitrage: bid(H) - ask(L) - fee(ask L) - fee(1 - bid H) > 0, where the fee on the NO leg is evaluated at its
price. Report counts of snapshots, events with at least one violation, and the best locked profit per contract. Also
report raw monotonicity violations (bid(H) > ask(L)) before fees. No p-value is possible for a guaranteed profit; it is
reported as a count, with a note that depth and fill cannot be verified from candles. The test's registration p-value is 1.0
for the BH family if no violation survives fees.

## Power

Edge needed: the all-in cost of buying at the ask is about half the bid-ask spread (1 point in liquid game
markets, 2 to 4 in props) plus the fee (1.0 to 1.8 points, 1.75 at 50 cents). A rule beating the close needs a gross
CLV above about 3 points in props and 2 points in game lines. Per-bet CLV standard deviation is estimated from data:
game lines about 2.5 points from entry to close at 30 minutes, props about 4 points. Required games:
n = (1.96 + 0.84)^2 * sd^2 / delta^2 * deff, with delta the target net CLV (1 point) and deff 1.5 for clustering. At
sd = 2.5 that is about 74 games; at sd = 4 about 190 independent bet-clusters. With roughly 57 finished games the winner
tests can only detect net CLV near 1.3 points or larger, and wind tests (about 10 to 25 windy games) can only detect
effects near 2 to 4 points. Realised standard deviations will be reported in REPORT.md and a null in an underpowered test is
reported as "cannot detect", not as "no edge".

## Abandonment rules

If Kalshi has no candles for a market, it is counted as dropped, not imputed. If the Open-Meteo previous-runs API is
unreachable, T8 to T10 are reported as not run. Any extra analysis added after seeing outcomes is labelled
exploratory and listed in results.json with preregistered: false.
