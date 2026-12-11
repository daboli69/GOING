# Edge swarm: shared brief

Goal: find out whether GOING could realistically beat a sportsbook or exchange market that the first edge study
(`research/edge/FINDINGS.md`) did not test. Each agent takes one market family. A clean "no edge" is a valid result.

## Already tested (do not repeat)

Kalshi NBA player props (PTS, REB, AST, 3PT), Kalshi NHL props (GOAL, PTS, SAVE baseline CLV), NBA same-game
combos, DraftKings-vs-Kalshi stale quotes, the injury-news event study. Result: nothing beat the market; GOING's
captures lose about 3 points per contract to the close after spread and fee.

## Rules every agent follows

1. **Pre-register first.** Before downloading any outcome (results, settlements, final scores), write
   `research/edge/swarm/<market>/PREREG.md`: the hypotheses, the exact bet rule, the metric, the split, the pass bar,
   and the power calculation. Prices and market metadata can be looked at first; outcomes cannot.
2. **Costs.** Kalshi taker fee per contract = ceil(0.07 * P * (1 - P) * 100) / 100. Buy at the ask, not the mid.
   Sportsbook prices carry their vig: compare against de-vigged probabilities (proportional de-vig) and pay the full
   posted price when betting.
3. **Judge on net CLV first**: de-vigged closing probability minus (entry ask + fee), in points. Then results
   (log loss vs market, ROI) as a second check. A rule passes only if net CLV > 0 with a game-clustered bootstrap
   95% interval above zero AND the result check does not contradict it.
4. **Validation.** Walk-forward by date with a gap of at least one day. No fitting on the test half. Report every
   test run, including failed and abandoned ones, with its p-value, for the false-discovery (Benjamini-Hochberg)
   correction the coordinator will apply across all agents.
5. **Power.** State the edge you would need to see and how many independent games it would take (see
   `research/edge/power.py`). If the sample cannot detect a realistic edge, say so plainly instead of reading noise.
6. **Data.** Public sources only. Kalshi public API: https://api.elections.kalshi.com/trade-api/v2 (markets, trades,
   events, series, `/markets/candlesticks` batch, `/series/{s}/markets/{m}/candlesticks`). GOING data:
   https://goingplaybook.com/data/... and the `tracker` branch (`git -C /home/user/GOING show origin/tracker:<file>`,
   e.g. picks-2026-12.json, first-basket-2026-12.json, td-board-2026-12.json, cbb-record.json, nhl-ensemble.json,
   nba-game-markets.json, nba-closing-lines.json). Existing helpers: `research/edge/scripts/klib.mjs`,
   `kcandles.mjs`, `common.py`. User-Agent: `Mozilla/5.0 (compatible; sports-research-script)`. Respect robots.txt
   and rate limits (sleep between Kalshi calls, at most ~8 requests/second). Never evade geofences, bot checks or
   sportsbook anti-scraping. Do not use DraftKings same-game parlay prices.
7. **Hygiene.** Downloads go in a fresh directory under your scratch folder; run Python that reads them with
   `python3 -I`. Scripts you write go in `research/edge/swarm/<market>/scripts/`. Do not commit raw downloads.
8. **Scope.** Do not edit anything outside `research/edge/swarm/<market>/`. Do not run git commit, push, or
   checkout; the coordinator commits. Do not change the site.
9. **Report.** Finish with `research/edge/swarm/<market>/REPORT.md`: short answer first, then data window and
   counts, costs used, each test with numbers (net CLV, interval, p-value, n games), power, what failed, and whether
   anything deserves a forward test (with rules that grade only games from 2026-12-12 onward). Plain prose,
   straight quotes, no em dashes. Also write `results.json`: a list of {test, n_games, net_clv_pts, ci_lo, ci_hi,
   p_value, preregistered: true/false}.
