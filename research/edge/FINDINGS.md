# Where GOING could beat the market: results

Plan: `research/edge/PREREGISTRATION.md` (commit b97b28b, written before any outcome data was downloaded).
Scripts: `research/edge/scripts/`. Raw downloads are not committed; every script re-fetches from public sources.
Window: Kalshi markets that closed 2026-11-12 to 2026-12-10.

## Short answer

Nothing beats the market. No test passes on its own, and after the false-discovery correction across the family
none comes close (the smallest pre-registered p-value is 0.93). Kalshi's player-prop prices are well calibrated,
GOING's captures lose about 3 cents per contract to the close once the spread and fee are paid, and no model of the
market's error, lineup-news rule or cross-venue rule recovers that.

The closest thing to an edge is on the other side of same-game combos. Combo buyers pay about 1.8 cents above the
Same-Game Pricer's fair price. That makes selling combos (buying NO) slightly positive at fair value, but only by
0.3 cents after the fee, over 6 games, and only at the price a resting order would get. Forward-test rules for it are
committed in `research/edge/FORWARD-COMBOS.md` before any of the games they grade.

## Baseline: what GOING's current Kalshi captures are worth

21,850 GOING Kalshi prop picks, captured a median of 22 minutes before start. Gross closing-line value is about
−1 point, which is half the bid-ask spread. Net of the taker fee:

| Market | Net CLV (points) |
|---|---|
| NBA points | −2.92 |
| NBA rebounds | −3.00 |
| NBA assists | −3.09 |
| NBA threes | −2.89 |
| NHL goals | −1.79 |
| NHL points | −3.04 |
| NHL saves | −3.47 |
| NHL picks GOING rated as an edge (≥ fee + 2 points), n 3,149 | −2.46 |

Quoted asks at capture and one-minute candle asks differ by 0.16 points on average, so the candle data stands in for
what GOING saw.

## Test 1: de-vigging (no pass or fail)

14,775 captures with both sides quoted. Log loss against results:

| Half | Sport | Proportional | Power | Shin |
|---|---|---|---|---|
| Fit (before 11-27) | NBA | **0.67481** | 0.67493 | 0.67504 |
| Fit | NHL | **0.53125** | 0.53232 | 0.53165 |
| Confirm | NBA | 0.66470 | **0.66418** | |
| Confirm | NHL | **0.53575** | | |

Mean overround is 1.8 points. The methods differ in the fourth decimal and none wins both halves in both sports.
Proportional won the fit half and is used throughout. There is no longshot bias in NHL props, so Shin's correction
has nothing to fix.

## Test 2: model of the market's error

The market's de-vigged probability is a fixed offset, and only the adjustment is fitted (logistic regression with an
offset, LightGBM with an initial score). Walk-forward by day with a one-day gap. Log loss difference is model minus
market, so positive means worse than the market.

| Variant | Predictions | Log loss diff | p (log loss) | Bets selected | Net CLV | Return |
|---|---|---|---|---|---|---|
| NBA, logistic | 5,803 | +0.0029 | 0.99 | 1,022 | −2.94 | −7.6% |
| NBA, LightGBM | 5,803 | +0.0060 | 1.00 | 1,993 | −2.95 | −6.3% |
| NHL, logistic | 4,595 | +0.0034 | 1.00 | 279 | −3.35 | −13.4% |
| NHL, LightGBM | 4,595 | +0.0067 | 1.00 | 1,288 | −2.73 | −4.5% |

FAIL in all four. Every adjustment made the market's forecast worse out of sample.

## Test 3: reaction to lineup news

112 events in which a player averaging 20+ minutes was newly listed Out on the official NBA injury report at least
30 minutes before tip (73 had been Questionable, 25 Doubtful, 13 newly listed). 601 teammate points markets.

- Kalshi is slow. The median share of the eventual move completed after the report is 9% at 5 minutes, 21% at 15,
  37% at 30 and 84% at 60. Prices in the hour before the report show no anticipation.
- The move has no reliable direction. The mean move from report to close is +0.34 points, and teammates' over prices
  rise only 46% of the time.
- Buying teammates' YES at the report: net CLV −3.64 points (n 568). Buying 15 minutes after the report, as
  pre-registered: −4.33 (n 506), p = 1.00.

FAIL. The speed condition passes (21% at 15 minutes, under the 50% bar), but the betting condition fails because the
direction of the move cannot be known when the report comes out. DraftKings' reaction speed could not be measured,
since GOING sees DraftKings only at 15-minute captures.

## Test 4: cross-venue stale quotes

3,887 captures where DraftKings and Kalshi quoted the same player, stat and line in the same minute with both sides.
DraftKings holds 6.7%.

- DraftKings minus Kalshi probability: mean +0.6 points, standard deviation 2.1.
- Mean absolute miss against the Kalshi close: DraftKings 2.4 points, Kalshi at capture 1.3.
- Log loss against results: DraftKings 0.6797, Kalshi at capture 0.6769, Kalshi close 0.6765.
- 109 Kalshi asks flagged as stale (DraftKings ≥ ask + fee + 2 points): net CLV −2.51 (95% range −3.00 to −2.02),
  return −21%.

FAIL. Kalshi leads DraftKings on these props, not the other way round. The fill check is moot.

## Test 5: same-game combos against the Same-Game Pricer

2,000 traded, prop-only, single-game NBA combos (2 to 4 legs) were sampled from KXMVECROSSCATEGORY between
2026-11-18 and 2026-12-05. 583 had trades before tip; 473 combos and 923 trades had every leg quoted within 15 minutes
of the trade and a yes or no result. They come from only 6 games, so every range below rests on 6 clusters and is
fragile.

| Comparison | Mean | 95% range (by game) |
|---|---|---|
| YES traded price − pricer fair | +1.79 points | +1.45 to +2.55 |
| YES traded price − product of legs | +1.61 | +1.30 to +2.26 |
| Pricer fair − product of legs | −0.18 | −0.26 to −0.12 |
| Value of the side taken at pricer fair, after fee (all trades) | −3.13 | −4.10 to −2.60 |

Combo-level hit rates: traded price 23.1%, pricer 21.2%, product of legs 21.4%, actual 13.3%. By log loss the pricer
beats the traded price by 0.009 (range −0.018 to +0.005, not significant).

Pre-registered rule. The pricer flagged 20 trades as cheap (fair ≥ cost + fee + 2 points). Their mean value at fair is
+3.4 points, which is true by construction of the flag, and their results (−4.5 points against fair, range −19.5 to
+15.8) do not contradict the fair price. Read literally, that passes. The first condition was badly written: it cannot
fail for flagged trades. The only evidence that can fail is the result, and those 20 bets returned −50% (p 0.93).
The independence version is the same: 22 flagged, −55% (p 0.96). Both are counted as FAIL, and the p-values from
results go into the correction. This is a stricter reading than the plan, recorded here rather than after the fact
in the plan.

Exploratory (not pre-registered). Since YES buyers pay a premium, the other side is worth checking. Taking NO at the
traded price: value at pricer fair +0.32 points after fee (range +0.10 to +0.85), realized return +13.5% (range −0.2%
to +24.1%, p 0.025). Five of six games were positive (−35% to +33%). Two caveats: the NO side of a YES-taker trade is a
resting order, so a taker would pay the wider NO ask instead; and the correlation table in the pricer was measured on
2026-11-13 to 12-08, which overlaps these games.

## False discoveries

One family, Benjamini-Hochberg at 0.05. A Test 2 variant needs both conditions, so its p-value is the larger of the two.

| Test | p | BH adjusted |
|---|---|---|
| T5 pricer, flagged results | 0.931 | 1.00 |
| T5 independence, flagged results | 0.956 | 1.00 |
| T2 NBA logistic | 1.00 | 1.00 |
| T2 NBA LightGBM | 1.00 | 1.00 |
| T2 NHL logistic | 1.00 | 1.00 |
| T2 NHL LightGBM | 1.00 | 1.00 |
| T3 lineup news | 1.00 | 1.00 |
| T4 stale quotes | 1.00 | 1.00 |

No stat subgroups were cut, so the family is 8 of the allowed 12. Adding the exploratory combo-selling p-value (0.025)
makes 9 tests; its BH threshold is 0.05 / 9 = 0.0056, so it does not survive either.

## Deviations from the plan

- NBA picks carry no GOING model probability, so Test 2's "GOING probability" feature for NBA is GOING's earlier NBA
  estimate: the season hit rate over the line, shrunk as (hits + 3) / (games + 6).
- Test 3's "direction of the eventual move" was read as a direction knowable when the report comes out (teammates'
  overs go up when a starter is ruled out). Using the realized direction would look into the future.
- Test 5 used KXMVECROSSCATEGORY, where Kalshi now lists combos; the series named in the plan holds none.
- Not tested: NHL starting-goalie confirmations (no timestamped public source found), Kalshi order-book depth (not
  public historically), DraftKings same-game parlay prices (would need getting past geofencing), and college totals
  after opening (no open-to-close history). The Fanatics jackpot was left out as planned.

## What would settle it

Combo selling is the market closest to working. The data that would settle it:

1. Combo order books: yes bid and ask by minute for each traded combo, so the NO side can be priced at what a taker
   pays and at what a resting order gets. Kalshi's candlestick endpoint provides this.
2. At least 40 games, not 6, so the range is not resting on a handful of clusters.
3. A correlation table measured only on games before each graded game.
4. Fills for resting NO orders: whether an order at the traded price would have been hit, which needs either live
   orders or the full trade tape at that price level.

For lineup news, the timing gap is real (Kalshi completes a fifth of the move in 15 minutes) but useless without
knowing the direction. Timestamped beat-reporter news and minute-level DraftKings prices would show whether anyone
knows the direction sooner.
