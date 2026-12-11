# UFC on Kalshi: report

## Short answer

No edge. Nothing in the winner, method-of-victory or distance markets beats the close after the spread and fee, and
GOING's ensemble is worse than Kalshi, not better.

- Every pre-registered rule has negative net CLV of about -2.3 to -2.8 points (the fee plus half the spread), with
  intervals far below zero. All p-values are about 1.
- The ensemble, rerun walk-forward on 706 past Kalshi-listed fights, has log loss 0.664 against Kalshi's close at
  0.594. The gap (+0.070, 95% interval +0.044 to +0.096) says the model is clearly worse. Adding it to Kalshi's
  price in a regression gives it a coefficient of 0.03.
- Favorite-longshot bias in the winner market is small and not significant (calibration slope 1.08, interval 0.90 to
  1.27). Any gross effect is smaller than the fee.
- Winner, method and distance prices are consistent to within a few points. The only apparent gaps that cover fees
  are 18 of 932 fighter-fights where quotes imply a locked profit of 1 to 3 points (one of 16), with unknown depth. I
  cannot show those were fillable at size.

## Data window and counts

- Kalshi `/markets` plus `/historical/markets` for KXUFCFIGHT, KXUFCMOV, KXUFCROUNDS, KXUFCDISTANCE, all settled
  markets. Winner markets 868 events from 2025-05. MOV 591 events and distance 590 events from 2026-01 (rounds
  markets downloaded for metadata but not analysed beyond that).
- Joined to ESPN UFC bouts by fighter names and date: 717 fights matched (151 Kalshi events unmatched, mostly the
  12-12 card that has not happened, replaced or cancelled bouts, and a few name mismatches). 707 fights (69 cards,
  2025-05-11 to 2026-12-05) have a two-sided closing quote with spread of at most 10 points. 705 have an ensemble
  forecast. 482 fights have MOV plus distance markets.
- Quotes are 1-minute candle bid/ask closes. Candles for settled markets older than the 2026-10-12 historical cutoff
  come from `/historical/markets/{ticker}/candlesticks` (the batch endpoint returns nothing for them).
- Close = last two-sided quote at or before the ESPN scheduled bout start T. Entry = ask at T-6h (primary) or T-24h.
  Median spread at both T-6h and close is 1 point. The standard deviation of the mid move from T-6h to close is 2.5
  points.
- Fee per contract = ceil(0.07 P (1 - P) 100) / 100, on the entry only. Net CLV = 100 * (de-vigged close prob -
  (ask + fee)). De-vig is a / (a + (1 - bid)) on the side's own market. Fights are clustered by card (69 clusters),
  bootstrap 10,000 draws.
- Pre-registration `PREREG.md` was written before any outcome was read (outcome fields were stripped to a separate
  file until then).

## Tests (pre-registered unless marked)

Net CLV in points; "ROI" is the settled return after fee, a second check.

| Test | n sides or fights | Net CLV | 95% CI | p | Result check |
|---|---|---|---|---|---|
| T1a buy sides with ask <= 0.35, T-6h | 381 | -2.28 | -2.43, -2.13 | 1.00 | ROI -11.4% (CI -26.8, +4.7), win 24.5% |
| T1b buy sides with ask >= 0.65, T-6h | 414 | -2.76 | -3.16, -2.51 | 1.00 | ROI -3.5% (CI -8.8, +1.5), win 74.6% |
| T2a ensemble edge >= 3 pts after fee | 529 | -2.34 | -2.49, -2.19 | 1.00 | ROI -12.0% (CI -24.2, +0.5), win 31.2% vs model 49.6% |
| T2b ensemble's favorite every fight | 667 | -2.53 | -2.65, -2.40 | 1.00 | ROI +0.3% (CI -7.3, +7.9) |
| T2c log loss, model minus Kalshi close | 696 fights | n/a | +0.044, +0.096 (diff +0.070) | 1.00 | model 0.664, Kalshi 0.594, Elo 0.687 |
| T3a arbitrage, quotes <= 15 min old | 936 fighter-fights | n/a | n/a | n/a | 8 type A and 14 type B apparent locks, max 18 pts |
| T3a arbitrage, all quotes <= 2 min old | 932 | n/a | n/a | n/a | 5 type A and 13 type B, max 16 pts type A, 3 pts type B |
| T3b distance vs decision legs, gap >= 2 pts | 22 (10 strict) | -2.47 (-1.96) | -3.77, -1.38 (-4.36, +0.33) | 1.00 (0.95) | too few |
| T3c winner vs method-implied, gap >= 2 pts | 14 (2 strict) | -2.78 (-1.20) | -3.34, -2.02 | 1.00 (0.76) | too few |

T1c (descriptive, not gated). By T-6h ask bucket: 0 to 0.20 win rate 11.2% vs close prob 14.9% (n 89, ROI -26.6%);
0.20 to 0.35 28.0% vs 27.2% (n 265); 0.35 to 0.50 36.6% vs 40.9%; 0.50 to 0.65 60.7% vs 56.4%; 0.65 to 0.80 68.9% vs
70.6%; 0.80 to 1.00 88.3% vs 83.5% (n 120, ROI +2.8%). Net CLV is between -1.7 and -2.8 in every bucket (the cheap
buckets have a lower fee). Outcome on logit(close prob): intercept -0.00, slope 1.08, 95% CI 0.90 to 1.27. The very
cheapest bucket winning less often than priced hints at longshot overpricing, but n 89 gives an ROI interval wider
than the fee. Not a finding.

Consistency gaps (T3 descriptive). At T-6h the sum of a fighter's three method mids minus his winner mid averages
+1.2 points (sd 3.3, 5th to 95th percentile -4 to +6.6, n 316; strict-quote subset +1.1, sd 3.0, n 112). The sum of
both fighters' Decision mids minus the distance mid averages -0.75 (sd 3.8, n 141). Quotes sit a few points apart
but the spread, 2 to 4 sets of fees across legs, and the 1 to 3 point residuals leave nothing. Draw/no-contest legs
are priced at 1 to 3 points and not included in the sums.

T3a detail. The scan buys a fighter's three method legs YES plus winner NO (type A, pays $1 unless draw) or winner YES
plus three method NO (type B, pays $3). Apparent locks: strict 18 fighter-fights across 14 cards. Type A: 5 cases (1, 1, 1, 3 and 16 points). Type B: 13 cases of 1 to 3 points. The 16-point one (Cody Brundage, 2026-05-16) came when
method legs were quoted 1 to 2 cents wide with thin books. The candles carry no size and I did not verify fills, so the
best statement is "possible, depth unknown, worth about 1 to 3 cents per set". A spot check of the trade tape for the 16-point case showed real trades at those low leg prices (sizes 1 to 340), but I did not test fillability systematically.

Exploratory (not pre-registered, p-values in results.json): ensemble edge >= 6 points (n 455, net CLV -2.33), edge >= 0
(n 606, -2.37), underdog-side only (n 519, -2.36), T-24h entry for T1 (-2.57 and -2.46). All negative.

Tracked live picks (ufc-ensemble-v1, 22 fights with Kalshi quotes, 2026-11-14 to 2026-12-05): net CLV -2.42 vs T-6h
ask; log loss 0.652 against Kalshi 0.601 on 21 settled. These forecasts are blended with sportsbook closing lines
(see below) and are too few to test.

## Which ensemble was tested

`scripts/ufc-ensemble.mjs` copied unchanged except it also returns each test-year row with fighter ids and date
(`scripts/ens.mjs`). Inputs: ESPN UFC scoreboard 2020 to 2026, UFC Stats archive (stats through 2026-06-27) and ESPN
bout statistics after that, fighter details CSV for age, reach, height and stance. Features for each fight use only
fights dated before that fight's day. The joint model and calibration for each year are fitted on earlier years only
(walk-forward by year, test years 2024, 2025, 2026). The ensemble's own report shows log loss 0.6594 and accuracy 60.3%
over 1,552 fights (2024 to 2026) versus Elo 0.6827.

What I did not run: the site's final forecast blends in the median sportsbook closing line from ESPN odds (needs
about 5,000 historical ESPN odds calls and is lookahead against a T-6h entry). The stats-only part is the clean,
market-free signal, and it is far worse than the market, so a blend can only be as good as its market input. A blend
that mostly copies a sportsbook line will track Kalshi, and then the question is vig, not edge.

## Power

- CLV tests: SE of mean net CLV about 0.1 points per rule (sd of the 6-hour mid move is 2.5 points over 700 fights), so
  an edge of +0.5 points would have shown. The point estimates are -2.3 to -2.8: a fee and half-spread cost with no
  offsetting gross CLV. CLV is mechanically at its best against Kalshi's own close, so this is a strong "no".
- Result tests (ROI, win rate) are weak. One bet has sd about 50 points. With 400 to 530 bets in 66 clusters the ROI
  interval is about +/-15 points, so a true +5% ROI could not be told from zero. The result check only guards against
  contradiction, not detection.
- T3b/T3c: 22 and 14 trades (2 and 10 under the strict clock). Cannot detect anything below several points. T3a needs
  no statistics but needs depth, which this data lacks.
- Bucket-level FLB: about 90 to 310 sides per bucket. Cannot see biases under about 5 points per bucket.

## Deviations from the pre-registration

- T3a scanned every 5 minutes (73 points) rather than every minute, and the quote used is the last one up to 15 minutes
  old (also reported with a 2 minute limit).
- The tracked-picks check uses the T-6h ask for the Kalshi leg of the fight (not the time GOING captured the pick).
- Candle windows cover 30 hours before bout start only, so the T-24h entry is available for most fights but not all.
- The half-split pass condition was never needed, as no rule had CLV above zero.

## Failures, abandoned runs, and all p-values

Every run is in `results.json`. Pre-registered: T1a, T1b, T2a, T2b, T2c, T3a (two variants), T3b, T3c (each with two
quote clocks, counted once for the family). All p about 1.00 except T3b strict 0.95 and T3c strict 0.76 (n 10 and 2).
Exploratory and not counted: T-24h versions of T1, three ensemble threshold variants, blend regression. I did not
abandon a test. An early run on partial data (91 fights, before the historical candles loaded) was discarded because
the batch candle endpoint returned nothing for settled markets in the historical tier; it showed nothing different.

## Forward tests

Nothing deserves a CLV forward test. Two cheap forward checks are possible, and each must grade only fights from
2026-12-12 onward:
1. Record order-book depth (not just quotes) on Kalshi UFC MOV legs and the winner market from T-6h to T. Grade
   whether the type A/B locks reported here exist at size at least 25 contracts after fees on 4 legs. Rule: buy at
   the posted asks only if cost + fees <= payoff - 1 cent. Pass if at least 10 fillable locks across at least 10 cards.
2. Keep logging GOING's UFC ensemble against the Kalshi close and require net CLV > 0 over at least 200 fights
   before any rule is adopted; at current form (log loss worse than Kalshi by 0.07) expect it to fail.

## Files

`PREREG.md`, `results.json`, `analyze.log`, `t3-age900.log`, `t3-age120.log`, `tracked.log`, `t1-detail.json`,
`scripts/` (dlmarkets.mjs, runens.mjs, ens.mjs, mapk.py, hcandles.mjs, prep.py, prep_lib.py, analyze.py, t3.py,
tracked.py). Raw downloads stay in the scratch folder and are not committed.
