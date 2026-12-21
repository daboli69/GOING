# Parlay v2: live-price quote book, ticket builder, data check

Dec 21, 2026. Question: why did auto-built parlays feel worse than picking by hand, and what is the right way to build them?

## 1. Why the old auto picks were wrong: they priced from archives

The price archives (`tracker/fanatics-nba-props-*`, `parlay-legs-*`) keep every row they ever saw and store only price changes. A line a
book had taken down still looked like a live price. Cases found in one afternoon:

| Leg shown | What the book was doing |
|---|---|
| Harper Over 19.5 points +100 | Kalshi moved him from 56% to 72%; Fanatics repriced to -300 |
| Oubre Under 2.5 threes -195 | Fanatics moved the line to 1.5 three hours earlier |
| LaVine Over 14.5, Randle Over 3.5, Towns Under 13.5 | Rows 3 to 15 hours old; the live prices were worse than Kalshi |
| Wells and Wolf assists | Not on Fanatics' board at all |

Fix: `site/quote-core.mjs` builds quotes only from each book's current board (`market-watch/ladder-fanatics-nba.json`, live DraftKings files),
and gates every row: checked within 30 minutes, whole snapshot under 45 minutes, game not about to start, Kalshi spread 4 cents or less at the
same line, Kalshi and DraftKings within 8 points, ladder consistent, player not out, and a price more than 10 points off the market treated as
a stale row or news. Book Lag's open flags now use the same board. Of 5,700 Fanatics lines on the board, about 1,700 pass.

## 2. What chance to use: the market's

135,000 graded NBA legs, Nov 13 to Dec 20.

* Kalshi midpoint (22,207 legs with both sides): logistic slope 1.04, intercept 0.00; no bucket off by more than 1.7 points.
* DraftKings raw implied chance is about 3 points above the hit rate (the margin); no-vig is close to even.

## 3. Do player stats add to the market? No, not measurably

Walk-forward (train before Dec 6, test after; Kalshi legs, 37,878 test legs, 96 games). Gain in log loss over the recalibrated market, game-clustered t:

| Added to the market price | Gain (x1e-3) | t |
|---|---|---|
| season hit rate | +0.11 | +0.5 |
| last 10 | +0.12 | +1.0 |
| venue | +0.08 | +0.5 |
| average vs line | -0.17 | -1.1 |
| all of them | -0.24 | -0.8 |

Matchup features (Dec 14 to 20 only, where tracked: 20,682 legs, 55 games, 5-fold by whole game): defense vs position +0.12 (t +0.4), pace and
total +0.15 (+0.2), blowout risk +0.04 (+0.2), the old engine's own signal count -0.14 (t -2.9). Nothing helps; the old engine's reads hurt a little.

When the season hit rate sat far from the market's chance, the market was the better guide:

| Season rate minus market | Legs | Realized minus market |
|---|---|---|
| below -25 pts | 159 | +6.9 (se 3.9) |
| -15 to -5 | 2,168 | -0.8 (1.1) |
| -5 to +5 | 3,878 | +0.6 (0.4) |
| +15 to +25 | 591 | -3.2 (2.1) |
| above +25 | 102 | -8.5 (5.6) |

So the chance shown is Kalshi's, and the data check (`site/data-check.mjs`) does not move it. It is a second opinion and an optional filter
("hide legs where the data disagrees": season hit rate under 40%, or average on the wrong side with a hit rate under 50%). That filter is
set before the forward test and is scored there: every ticket the tool builds is logged and graded, and legs are scored by verdict against their own market chance.

## 4. Ticket construction backtest (small)

`backtest.mjs`: 11 days, 83 games with price paths. At 60 minutes before tip, DraftKings price and Kalshi midpoint, tickets built one leg per game, graded with real results.

| Target | Method | Tickets | Market chance | Hit rate | ROI per $1 |
|---|---|---|---|---|---|
| about +300 | market chance | 30 | 31.0% | 23.3% | -9% |
| about +300 | season hit rate first | 30 | 20.6% | 16.7% | -30% |
| about +600 | market chance | 27 | 19.6% | 22.2% | +39% |
| about +600 | season hit rate first | 27 | 11.4% | 3.7% | -72% |
| about +1000 | market chance | 27 | 12.9% | 14.8% | +55% |
| about +1000 | season hit rate first | 27 | 7.1% | 3.7% | -57% |

Predicted chances are in line with outcomes (confidence intervals are wide: 27 to 30 tickets per row). The stats-first tickets have a lower
true market chance at the same payout (11% vs 20% at +600) because rate-ranked legs cost more per point of chance. That is the likely reason
hand picking by price "felt" better than the old auto tools. Not statistically conclusive; the forward log is the test.

## 5. Not done yet

* NFL props are not in the quote book: GOING has Kalshi NFL prices but no Fanatics or DraftKings NFL prop feed. The builder can add the NFL pattern legs priced from Kalshi, labeled "confirm at your book".
* Fanatics lines between Kalshi's strikes have no fair chance (about 70% of Fanatics rows). Interpolating Kalshi's ladder needs its own test.
* A genuinely independent model (minutes x per-minute rate x opponent adjustment) for the data side. The old model is about 2 points behind the price, so it is not used for chances.
