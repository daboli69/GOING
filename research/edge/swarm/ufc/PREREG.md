# UFC on Kalshi: pre-registration

Written before any outcome (result, settlement, ESPN winner) was read. At writing time only market metadata (tickers,
titles, open/close times, counts) had been downloaded; the outcome fields were split into a separate file
(`outcomes-DONOTREAD.json` in the scratch folder) that has not been opened. Prices (candlesticks) may be looked at.

## Data

- Kalshi series KXUFCFIGHT (winner, two markets per fight), KXUFCMOV (method of victory, per fighter KO/TKO, Submission,
  Decision plus draw-type legs), KXUFCROUNDS (fight ends before round r), KXUFCDISTANCE (goes the distance). Live and
  `/historical` endpoints, all settled markets. Winner markets from 2025-05, MOV/distance from 2026-01 onward (counts
  in the report).
- Fight start time: scheduled bout start from the ESPN UFC scoreboard (public), joined to Kalshi by fighter names and
  date. Kalshi's own close_time is the early-close time (a winner was declared), so it cannot define the close.
- 1-minute candlesticks (yes bid/ask close) for the last 30 hours before bout start.
- Tracked GOING picks: sport 'ufc', kind 'model' on the tracker branch (about 39), used only as a secondary check.

## Prices and costs

- Entry price = yes ask at the last two-sided quote at or before T-6h (T = scheduled bout start). Secondary entry T-24h.
- Close = last two-sided 1-minute quote at or before T. Close probability for a side = proportional de-vig
  a/(a + c), a = yes ask of that side's market, c = no ask (1 - yes bid) of that market. Closing quote must have spread
  <= 10 points, else the fight is dropped from CLV tests (counted).
- Fee per contract = ceil(0.07 * P * (1 - P) * 100) / 100, paid on the entry. Settlement fee not charged (held to
  settlement, no exit trade). Net CLV (points) = 100 * (close prob - (entry ask + fee)). Draw/no-contest resolves
  to $0.50 per the rules; in return checks it is scored 0.5.
- Independent unit = the fight (event-clustered bootstrap: resample events with replacement, 10,000 draws; the 95%
  interval is the 2.5th to 97.5th percentile of the clustered mean). p-value = one-sided share of bootstrap means <= 0.

## Split

All rules below are fixed, nothing is fitted on outcomes except where stated. For reporting, fights are split in time:
earlier half (first half of fights by date) and later half. A rule passes only if the full-sample net CLV > 0 with the
95% clustered interval above zero, the later-half point estimate is > 0, and the settled-result check does not
contradict it (ROI sign agrees or is not significantly opposite). The GOING ensemble is itself walk-forward by calendar
year (see T2).

## Tests (9 pre-registered, BH family within this agent = 9)

Favorite-longshot bias (KXUFCFIGHT), question (a):
- T1a: buy YES on every side with entry ask <= 0.35. Net CLV; check ROI after fee at settlement.
- T1b: buy YES on every side with entry ask >= 0.65. Net CLV; check ROI.
- T1c (descriptive, not gated, no p-value counted): table by ask bucket (0-0.2, 0.2-0.35, 0.35-0.5, 0.5-0.65, 0.65-0.8,
  0.8-1): n, mean de-vigged close, win rate, ROI net of fee; logistic calibration of outcome on logit(close prob)
  (slope > 1 means favorites are underpriced).

GOING ensemble, question (b). The ensemble (`scripts/ufc-ensemble.mjs` logic) is rerun on public ESPN card history from
2020 and the UFC Stats archive, with a copy in `scripts/` that also emits each test-year fight's pre-fight
forecast. Each year >= 2024 is scored by a joint model and calibration fitted only on earlier years (the code's own
walk-forward, a gap of at least one day since the previous year ends on 12-31 and the forecast year starts later; fighter state
is updated only with fights dated strictly before each fight's day). The "stats-only" forecast (no sportsbook
blend) is the primary forecast, because the site's blend uses a sportsbook consensus that cannot be reconstructed at
T-6h. The blended forecast is not rerun (budget of about 5,000 ESPN odds calls); tracked live picks (ufc-ensemble
versions, which are blended) are the secondary check.
- T2a: edge rule. Buy the side where model prob - (entry ask + fee) >= 0.03. Net CLV and ROI.
- T2b: buy the model's favorite side of every fight at the entry ask. Net CLV and ROI.
- T2c: log loss of stats-only forecast minus log loss of Kalshi de-vigged close on the same fights (positive = worse
  than Kalshi). Paired, event-clustered bootstrap, one-sided p that the model is better. Also report log loss
  vs entry-time probability.
- Secondary (not in the BH count): tracked live picks, net CLV against the Kalshi close where a Kalshi match exists.

Internal consistency, question (c) (MOV from 2026-01, distance from 2026-01):
- T3a: executable arbitrage, per fighter. Type A: buy YES on the fighter's three method legs and buy NO on his winner
  market; payoff is $1 whenever it is not a draw. Type B: buy YES winner and NO on the three method legs; payoff $3.
  Entry at ask/bid with fees on every leg at T-6h and at each 1-minute quote in the last 6 hours (best minute
  counted once per fighter). Net result = payoff - cost - fees. Report count of locked profits > 0 and the sum.
- T3b: distance vs decision. Fair value of "goes the distance" = sum over both fighters of the Decision leg mids (and
  1 minus the sum of the not-decision legs as a cross-check). Buy DISTANCE YES when ask + fee <= fair value - 0.02, and
  buy DISTANCE NO symmetrically; net CLV against DISTANCE's own de-vigged close.
- T3c: MOV vs winner. For each fighter, fair winner prob = sum of his three method mids, de-vigged across the two
  fighters to sum to one. Buy the winner YES whose ask + fee <= fair - 0.02. Net CLV against winner close.
- The descriptive statistic for T3: mean and distribution of the gap (sum of method mids minus winner mid) and of
  (sum of both Decision mids minus distance mid), reported with no p-value.

## Power

Net CLV of a held-to-close ask entry has a standard deviation of about 3 to 5 points per fight (6 hours of movement).
Detecting a true +1 point net CLV at alpha = 0.05/9 and 80% power needs about 180 (sd 3) to 490 (sd 5) independent
fights; +2 points needs 45 to 125. Winner markets give about 860 fights (T1), so T1 can detect about +1 point on the full
sample but only about +2 points within a bucket (a bucket holds roughly a third of the sides). Ensemble edge-rule bets
will be roughly 100 to 300 from 2025-05 on and cannot detect less than about +2 points. MOV/distance has about 115
fights since 2026-01 (fewer with quotes), enough only for locked arbitrage (which needs no statistics) or a gap of
several points. Result-based checks (win rate, ROI) have sd about 50 points per bet; 300 bets detect only +10 points ROI.
Any shortfall is stated in the report; a non-significant result is "cannot tell", not "no edge", where power is short.

## Reporting

All runs, including exploratory ones, are listed in the report with p-values. results.json carries every test with
`preregistered: true/false`; anything not above is false.
