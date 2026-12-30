# Kalshi fees in GOING

Most picks in the record carry Kalshi's asking price. Kalshi is a reference market here: the record is a benchmark, not a statement of
what a bet at DraftKings or Fanatics would have returned. A Kalshi fee is taken only from a result priced at Kalshi (`provider` is
`Kalshi`). A sportsbook price never pays it, including when Kalshi supplied the fair chance (+EV Bets, Book Lag, Price Finder).

## The fee

- Formula: 7% x contracts x price x (1 - price), for an order that takes a posted price.
- Rounding: once per order. The fee schedule filed with the CFTC rounds the order's total up to the next cent and lists $0.07, $0.34, $1.60 and
  $1.47 for 100 contracts at 1, 5, 65 and 70 cents ([filing, 2022](https://cftc.gov/filings/orgrules/rule091222kexdcm003.pdf)). The current API
  documentation rounds each balance change to $0.0001 for people with their own Kalshi account and to $0.01 for accounts held through a broker, and
  returns the rounding collected across the fills of one order ([Fee Rounding](https://docs.kalshi.com/getting_started/fee_rounding.md)). The $0.0001
  balance dates from May 28, 2026 ([changelog](https://docs.kalshi.com/changelog.md)), before the first pick in the record.
- Markets: on December 30, 2026 every NBA, NFL and NHL series GOING reads had multiplier 1 in Kalshi's public API, and the API's list of past fee
  changes has none for NBA, NFL or NHL player props. MLB markets were at half the fee from August 7 to December 14, 2026; the record has no pick
  priced at Kalshi for MLB. Some game markets also charge resting orders; the record assumes a taken price, so that does not apply.

## What GOING assumes

An order of 100 contracts at the captured ask, the fee rounded up once to the next cent: `kalshiOrderFee` in `site/track-core.mjs`. That is the
published order size in Kalshi's own fee table and the size `research/market-first/PREREG.md` already used. It equals the filed schedule and is at most
$0.01 per order above the current rule, so it never understates the fee. The choice was not blind: an audit had already worked out the return under
several rules. It rests on the sources above, and it matters little, because every order of 25 contracts or more gives a return within 0.1
points of it (table at the end of the pick record below).

Not known: the size anyone would have bought, whether 100 contracts were for sale at the ask (sizes are not saved), and the current fee schedule PDF,
which refused automated reading. A very small order pays more per contract: one contract with cent rounding gives the older figures below.

## What changed on December 30, 2026

Until then the fee was rounded up to a whole cent on every contract (`kalshiFee`). At 2 cents that is 1 cent instead of 0.14.

| Kept on the older rule, on purpose | Why |
| --- | --- |
| `site/goal-forward.mjs` | the GOAL betting tests were registered with it; the fee decides which bets count |
| `site/prop-pattern-core.mjs` | frozen on December 22 for its forward test |
| `site/edge-test.mjs` | decides which plays qualify and which rating is recorded |
| `kalshiNetAmerican` in `site/fair-price.mjs` | named as frozen in `research/fair-price/PREREG.md`. The test itself uses DraftKings prices and no fee. Pages use `kalshiOrderAmerican` |

Saved picks hold the price and never a fee, so no saved pick, price, chance, tool label or result changed, and neither did what qualifies. Every
figure is worked out again when it is shown. Both sets of numbers come from:

```bash
git clone --depth 1 --branch tracker https://github.com/daboli69/GOING /tmp/tracker
node scripts/fee-reconciliation.mjs /tmp/tracker --legs
```

## Before and after

Tracker branch of December 30, 2026, 17:01 UTC. Ranges and t count each game once.


### Pick record

| Group | Priced | ROI before fees | Units, old | Units, new | ROI, old | ROI, new | 95% range, old | 95% range, new | Break-even, old | Break-even, new | Extra wins per 100, old | new | t, old | t, new |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Every priced pick | 45276 | -2.01% | -3023.1 | -2473.9 | -6.68% | -5.46% | -7.94% to -5.42% | -6.80% to -4.13% | 46.62% | 46.29% | -2.65 | -2.33 | -15.0 | -13.2 |
| Kalshi prices | 42075 | -1.90% | -2912.7 | -2363.4 | -6.92% | -5.62% | -8.25% to -5.60% | -7.03% to -4.20% | 45.64% | 45.29% | -2.71 | -2.36 | -17.3 | -15.0 |
| Other prices | 3201 | -3.45% | -110.4 | -110.4 | -3.45% | -3.45% | -8.07% to 1.17% | -8.07% to 1.17% | 59.43% | 59.43% | -1.89 | -1.89 | -1.3 | -1.3 |

### Kalshi picks by tool

| Group | Priced | ROI before fees | Units, old | Units, new | ROI, old | ROI, new | 95% range, old | 95% range, new | Break-even, old | Break-even, new | Extra wins per 100, old | new | t, old | t, new |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| GOING UP · All Props | 26241 | -1.57% | -1429.7 | -1271.8 | -5.45% | -4.85% | -5.96% to -4.94% | -5.36% to -4.33% | 52.73% | 52.41% | -2.73 | -2.41 | -31.1 | -27.5 |
| GOING LONG · Best Plays | 1931 | 1.75% | -148.5 | -58.6 | -7.69% | -3.03% | -18.71% to 3.32% | -15.93% to 9.86% | 32.00% | 31.59% | -1.65 | -1.25 | -1.5 | -1.1 |
| GOING LONG · Player Props | 2019 | 0.19% | -78.2 | -66.9 | -3.87% | -3.31% | -8.64% to 0.90% | -8.12% to 1.49% | 50.32% | 50.05% | -1.88 | -1.61 | -1.6 | -1.4 |
| GOING LONG · TD Data | 1399 | -5.34% | -168.0 | -141.2 | -12.01% | -10.10% | -21.38% to -2.64% | -19.74% to -0.45% | 25.58% | 25.13% | -2.13 | -1.69 | -2.1 | -1.7 |
| GOING GOAL · Best Plays | 3067 | 2.47% | -115.5 | -58.1 | -3.76% | -1.89% | -10.06% to 2.53% | -8.45% to 4.67% | 39.88% | 39.48% | -2.36 | -1.95 | -2.5 | -2.1 |
| GOING GOAL · Goals | 6562 | -2.99% | -799.0 | -552.7 | -12.18% | -8.42% | -18.44% to -5.91% | -15.13% to -1.71% | 17.50% | 17.01% | -2.07 | -1.58 | -4.8 | -3.6 |
| GOING GOAL · Points | 4879 | -4.23% | -400.0 | -367.0 | -8.20% | -7.52% | -11.40% to -4.99% | -10.76% to -4.29% | 51.33% | 50.98% | -4.23 | -3.88 | -5.5 | -5.0 |
| GOING GOAL · Saves | 571 | -0.58% | -24.4 | -21.7 | -4.27% | -3.80% | -11.82% to 3.28% | -11.39% to 3.79% | 54.21% | 53.94% | -2.19 | -1.93 | -1.1 | -0.9 |

### Kalshi picks by month

| Group | Priced | ROI before fees | Units, old | Units, new | ROI, old | ROI, new | 95% range, old | 95% range, new | Break-even, old | Break-even, new | Extra wins per 100, old | new | t, old | t, new |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11 | 17031 | -2.82% | -1290.5 | -1095.4 | -7.58% | -6.43% | -9.54% to -5.61% | -8.50% to -4.36% | 46.41% | 46.06% | -2.81 | -2.46 | -10.7 | -9.4 |
| 2026-12 | 25044 | -1.27% | -1622.2 | -1268.0 | -6.48% | -5.06% | -8.26% to -4.69% | -6.98% to -3.15% | 45.12% | 44.76% | -2.64 | -2.29 | -13.6 | -11.8 |

### Kalshi picks by price

| Group | Priced | ROI before fees | Units, old | Units, new | ROI, old | ROI, new | 95% range, old | 95% range, new | Break-even, old | Break-even, new | Extra wins per 100, old | new | t, old | t, new |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 to 10c | 2452 | 1.20% | -361.2 | -126.0 | -14.73% | -5.14% | -28.70% to -0.76% | -21.07% to 10.79% | 7.21% | 6.62% | -1.13 | -0.54 | -2.3 | -1.1 |
| 10 to 25c | 4221 | -2.46% | -421.6 | -333.5 | -9.99% | -7.90% | -16.52% to -3.45% | -14.58% to -1.22% | 17.50% | 17.06% | -1.86 | -1.42 | -3.4 | -2.6 |
| 25 to 50c | 17579 | -2.85% | -1318.8 | -1182.2 | -7.50% | -6.72% | -9.27% to -5.73% | -8.51% to -4.94% | 42.66% | 42.33% | -3.08 | -2.75 | -8.3 | -7.4 |
| 50 to 75c | 17540 | -1.11% | -776.8 | -689.5 | -4.43% | -3.93% | -5.56% to -3.30% | -5.07% to -2.79% | 60.19% | 59.87% | -2.65 | -2.34 | -7.6 | -6.7 |
| 75 to 90c | 254 | -9.97% | -30.6 | -28.7 | -12.03% | -11.30% | -18.86% to -5.20% | -18.19% to -4.42% | 80.70% | 80.05% | -9.83 | -9.18 | -3.5 | -3.3 |
| 90c and up | 29 | -11.99% | -3.7 | -3.6 | -12.91% | -12.36% | -27.73% to 1.90% | -27.27% to 2.56% | 94.79% | 94.20% | -12.03 | -11.44 | -1.7 | -1.6 |

### Order size: ROI of the Kalshi picks

| Order | ROI |
|---|---|
| 1 contract, order rounded up to the cent | -6.92% |
| 10 contracts, order rounded up to the cent | -5.77% |
| 25 contracts, order rounded up to the cent | -5.66% |
| 100 contracts, order rounded up to the cent | -5.62% |
| 1000 contracts, order rounded up to the cent | -5.60% |
| No rounding | -5.60% |

### NBA parlay legs

| Group | Priced | ROI before fees | Units, old | Units, new | ROI, old | ROI, new | 95% range, old | 95% range, new | Break-even, old | Break-even, new | Extra wins per 100, old | new | t, old | t, new |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| DraftKings | 54948 | -6.03% | -3315.8 | -3315.8 | -6.03% | -6.03% | -6.44% to -5.63% | -6.44% to -5.63% | 61.30% | 61.30% | -3.42 | -3.42 | -22.3 | -22.3 |
| Kalshi | 121419 | -5.71% | -12507.2 | -10601.5 | -10.30% | -8.73% | -11.17% to -9.43% | -9.67% to -7.79% | 52.07% | 51.59% | -2.67 | -2.19 | -54.1 | -44.5 |

### NFL parlay legs

| Group | Priced | ROI before fees | Units, old | Units, new | ROI, old | ROI, new | 95% range, old | 95% range, new | Break-even, old | Break-even, new | Extra wins per 100, old | new | t, old | t, new |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kalshi | 17898 | -4.89% | -1874.9 | -1447.4 | -10.48% | -8.09% | -12.28% to -8.67% | -10.38% to -5.79% | 50.80% | 50.38% | -3.17 | -2.75 | -16.1 | -14.0 |

Evidence badges use the same t: NFL TD Data moves from "Behind the price" (t -2.1) to "Not proven" (t -1.7). No other badge changes.
