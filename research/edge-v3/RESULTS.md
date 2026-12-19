# Where could GOING have a real edge? Results (run 2026-12-19)

Pre-registration: PREREG.md. Scripts: build.py (raw tables from the tracker branch), analysis.py (diagnosis, tests
T1-T5, promos), model.py (closing-line model, holdout). Outputs: results.json, model.json. Data: 122,373 graded NBA
legs (40,151 with minute-level price histories from Dec 10), 17,913 Fanatics offers with histories (Dec 16 on), and
the Pick Tracker's picks for every sport.

## 1. Where the losses come from

GOING's tracked NBA prop picks (3,009 with a Kalshi midpoint at the pick and at the close, Dec 10-18, 60 games),
per pick, in points of chance:

| Part | Points | What it means |
|---|---|---|
| Edge over price (total) | -3.2 (t -3.4) | |
| Margin paid (Kalshi spread + fee) | -2.8 | Nearly all of the loss |
| Picking the side (result against the close) | -0.3 | About even with the market |
| Timing (close against the pick) | 0.0 | Picks are recorded minutes before tip |

- Line shopping: for 27% of the picks DraftKings or Fanatics had a better price at the same minute, worth 0.5 points
  across all picks. It helps, but it does not close a 2.8-point margin.
- Betting earlier would have cost more: Kalshi's first price of the day averaged 3.5 points dearer than the price at
  the pick (its spreads are wide early).
- By stat: assists (+1.6) and threes (+1.1) picked the side slightly better than the close, points (-2.0) and
  rebounds (-1.7) worse; none of these is significant over 60 games.
- Other sports (Pick Tracker): every tool's loss is about its margin. NHL tools -1.2 to -4.4 points against margins
  of 2.7-2.9; NFL props, Best Plays and TD -1.0 to -2.0 against 2.7-2.9; college spreads and totals -0.1 to -6.0
  against 2.2-2.5. Picking the side is roughly zero everywhere (within about +/-2 points).

So the models are not mostly wrong about players: they pay a spread on near coin flips. No model will beat that
unless it is right by more than the margin, which none of them is.

## 2. Tests (16 counted with data; Benjamini-Hochberg at 10%; t >= 3 clustered by game)

| Test | Bets | Games | Closing value | t | Verdict |
|---|---|---|---|---|---|
| T1 DraftKings 2+ pts below Kalshi mid | 146 | 47 | +4.0 | 7.9 | **Pass** |
| T1, only prices still posted 15 min later | 138 | 47 | +4.0 | 7.4 | holds |
| T2 Fanatics 2+ pts below Kalshi mid | 69 | 16 | +3.5 | 4.5 | **Pass** |
| T2, only prices still posted 15 min later | 49 | 14 | +3.0 | 2.8 | weaker |
| T3 book unchanged after a 4c Kalshi move (speed) | 212 | 48 | -1.2 | -1.7 | Fail |
| T4 market selection, 12 groups | 4-67 | 3-38 | -0.8 to +2.0 | | Fail (all) |
| T5 betting at first sight | 46 | 27 | +0.8 | 1.7 | Fail |

Results (outcome minus price) are secondary and noisy at these sizes: T1 -0.8 points (t -0.2), T2 +4.2 (t 1.3).

Change after the first run, disclosed: a group clustered on fewer than 20 games cannot pass (T4 "picked 1-4 hours
before tip" showed t 8.4 from 5 bets in 4 games). This rule only removes passes.

Not testable, counted: same-game combinations against book prices (no permitted source of same-game prices) and
alternate ladder shape (market-first S1, not decidable). Speed on Kalshi itself was already tested (S2: priced in
after costs); T3 found no slow-book window either.

## 3. Closing-line model (T1 and T2)

Fit on Dec 10-15 (62 takeable flags), looked at once on Dec 16-18 (125 flags, 23 games): closing value +3.2 points,
t 8.1; outcome minus price +5.8 points (t 1.5). No feature beyond the gap itself added anything, so the rule is the
model: **PASS**.

## 4. Promotions (arithmetic, not a test)

- Fanatics NBA Jackpot: a +2000 ticket at the book's own chance (about 4.8%) is break-even before the jackpot, so any
  FanCash share is profit. Per $5 entry: +$4.80 at 1,000 winners, +$1.92 at 2,500, +$0.96 at 5,000 (FanCash, which
  expires in 7 days and cannot be withdrawn). The number of winners per night is not published.
- Fanatics NFL TD Jackpot (Sunday, +1000): the ticket loses about 6.5% at the book's chance; the share covers it up to
  about 26,000 winning entries.
- Both depend on the promo running (public terms list Oct 16 to Nov 30) and on an unknown winner count.

## 5. What changed

- New GOING UP page Book Lag (up/book-lag.html): open flags (DraftKings or Fanatics 2+ points below Kalshi's midpoint,
  tight Kalshi spread, 60+ minutes before tip) and the forward record from Dec 19 (scripts/book-lag.mjs, deploy step
  "Find and grade Book Lag flags"). Evidence level 3 from the backtest; 4 only when forward closing value reaches
  t 3 over 20+ games.
- Tools reliably behind the price already carry that label on their evidence badge (NBA props t -4.9, NHL props
  t -5.2). Recommended for retirement as betting signals (keep the research views): the Play/Lean ratings on GOING UP
  props and GOING GOAL props, and GOING LONG Best Plays' ratings. Their side selection is about even with the market;
  the margin makes them lose.

## What would confirm Book Lag

- Forward closing value above zero with t of 3 over 20+ games (about two to three weeks at the backtest's rate).
- Fills: prices still posted when checked 15 minutes later, recorded as they happen.
- Results: outcome minus price above zero as the sample grows (it needs several hundred bets to reach significance).
- The books: account limits would be their own confirmation.
