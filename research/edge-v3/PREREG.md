# Where could GOING have a real edge? Pre-registration (written 2026-12-19, before any result below was computed)

Starting point: every tool in the Pick Tracker sits at or behind the price (evidence levels, 2026-12-19). Earlier
tests already run and counted here: edge research T1-T5 (Dec 11; none passed, Kalshi leads DraftKings), market-first
S1-S3 (Dec 15; ladder shape not decidable, injury news priced in on Kalshi after costs, same-game market side not
decidable), Jackpot construction and v2 (Dec 16-18; ten matchup signals failed; small signals pass vs price).

## Data (rawest available)

- GOING's NBA decision log: tracked legs (tracker parlay-legs-*), each with decision (Selected/Rejected), price at
  capture, first-seen price, full price history at minute resolution (Dec 10 on), last observed price, result.
  Kalshi Over and Under legs of the same strike pair into a midpoint. DraftKings mains carry both sides.
- Fanatics' NBA board archive (tracker fanatics-nba-props-*, Dec 16 on): every offer's price history with both sides.
- Pick Tracker (all sports): price at capture, provider, result, the tool's lean.
- Close: the last observed price when it was observed within 60 minutes of tip; otherwise the leg has no close.
- Kalshi cost = ask + taker fee. A sportsbook price is takeable as posted (retail limits); a Kalshi price needs
  depth, which the legs do not record, so Kalshi-side bets are graded at the ask only when the strike's spread was
  4 cents or less.

## 1. Diagnosis (descriptive, no test)

For each Selected NBA leg: outcome - cost = (outcome - close mid) + (close mid - capture mid) + (capture mid - cost),
i.e. picking the side (judged against where the market closed), timing (closing value) and the bookmaker's or
exchange's margin (half spread + fee). By market (stat, main or alternate, price band, hours before tip) and
provider. Line shopping: the best cost for the same leg across Kalshi, DraftKings and Fanatics at the capture minute;
recoverable = cost paid - best cost. Timing: cost at first seen and at close against cost at capture.
Other sports from the Pick Tracker: edge over price split into the measured margin for the provider and the rest.

## 2. Tests (each counted; Benjamini-Hochberg at 10% across all of them; each must also reach t >= 3, clustered by game)

T1 Book lag, DraftKings: a DraftKings leg priced at least 2 points of chance below the Kalshi midpoint for the same
   strike and side at the same minute, 60+ minutes before tip, Kalshi spread 4 cents or less. First flag per leg.
   Measure: closing value = Kalshi close mid - DraftKings implied chance at the flag. Secondary: outcome - implied.
T2 Book lag, Fanatics: the same with Fanatics' archive.
T3 Speed: after a Kalshi midpoint move of 4+ cents within 30 minutes, a DraftKings or Fanatics price unchanged 10+
   minutes later, bet with the move. Measure: closing value against the Kalshi close mid.
T4 Market selection: closing value of GOING's Selected legs by group (4 stats, main/alternate, 3 price bands,
   3 time-before-tip bands: 12 groups). A group passes with mean closing value above 0 at t >= 3.
T5 Early lines: for Selected legs, the side's mid at first seen against the close (does betting at the open beat the
   close). Pass: mean (close mid - first mid) above 0 at t >= 3.

Not testable, counted: same-game combinations against book prices (no permitted source of same-game prices);
alternate ladder shape (S1, not decidable).

## 3. Closing-line model (only for leads that pass section 2)

Predict closing value from information at the flag (gap to Kalshi, minutes to tip, stat, price band, Kalshi move in
the last 30 minutes, book). Fit on Dec 10-15, look once at Dec 16-18. Pass: the model's chosen bets on the holdout
have mean closing value above 0 at t >= 3.

## 4. Promotions (deterministic, not a statistical test)

Expected value per entry of the Fanatics NBA and NFL TD Jackpots: the parlay at the book's own chances, plus the
FanCash share, as a function of the unknown number of winning entries; the break-even number of winners. Boosts are
not recorded by GOING and are not valued.

## 5. Actions fixed now

- A test that passes becomes a forward-tested angle on the site with its evidence level (level 3 at most until its
  forward closing value is confirmed).
- Tools whose edge over price is below zero with t <= -3 are labeled "behind the price" (already shown) and listed
  for retirement unless their page's own purpose is research rather than picks.
