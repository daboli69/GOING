# Where GOING could beat the market: test plan

Written 2026-12-11, before any outcome data for these tests was downloaded. Rules here are fixed. Anything changed later is
listed under "Amendments" with a date, and only amendments that make a test harder to pass are allowed.

## Markets chosen, and why the price might be weak

1. **Kalshi NBA player props** (points, rebounds, assists, threes; series KXNBAPTS, KXNBAREB, KXNBAAST, KXNBA3PT).
   Each game lists dozens of ladders per player. Most strikes trade a few hundred contracts or fewer, quotes come from
   a handful of market makers who likely copy sportsbook lines, and the yes and no asks often sum well above $1.
   Thin, copied quotes can lag news such as a teammate being ruled out.
2. **Kalshi NHL player props** (anytime goals, points, saves; KXNHLGOAL, KXNHLPTS, KXNHLSAVE). Thinner than NBA.
   Saves depend on which goalie starts, which is often confirmed late and informally.
3. **Kalshi NBA same-game combos** (KXMVENBASINGLEGAME, created on request from the legs a buyer picks). The price of a
   combo depends on how the legs move together. If it is priced near the product of the legs, positively related legs
   (a player's points and his team's win) are too cheap and negatively related legs too dear.

Not chosen: college totals soon after opening (GOING has no timestamped open-to-close line history for them, and ESPN
gives only one line), and the Fanatics jackpot (already priced against Kalshi; its edge comes from the payout, which
`site/jackpot-forward.mjs` tracks).

## Costs: the edge needed

Kalshi taker fee per $1 contract at price P: ceil(0.07 × P × (1 − P)), to the cent. A bought contract only profits on
average if the true chance exceeds P + fee:

| Price | Fee | True chance needed | Return needed at a fair price |
|---|---|---|---|
| 0.10 | 0.01 | 0.11 | 9.1% |
| 0.20 | 0.02 | 0.22 | 9.1% |
| 0.50 | 0.02 | 0.52 | 3.8% |
| 0.80 | 0.02 | 0.82 | 2.4% |
| 0.90 | 0.01 | 0.91 | 1.1% |

Every betting result below is net of this fee. Resting limit orders (maker) can avoid it, but fills are not
observable from public data, so all tests assume taking the ask.

## Sample size needed (80% power)

From `research/edge/power.py`, with picks on the same game treated as correlated (design effect 2 for returns, 1.5 for CLV):

- Detecting a true +3% net return at even money: about 16,000 bets alone, 27,000 inside a family of 10 tests.
  A +5% edge needs about 5,800 (9,800 in the family). Results alone cannot settle a small edge within a season.
- Detecting closing-line value (CLV) of +1 point, if the move from entry to close has a standard deviation of 2 to 4
  points: 50 to 190 bets alone, 80 to 320 in the family. CLV is the practical first test.

## Primary metric

**Net CLV** = de-vigged Kalshi probability at the close − (ask paid + fee). The close is the last one-minute candle
before the scheduled start that has both a yes bid and a yes ask, de-vigged with the method chosen in test 1. A bet with
positive net CLV was worth more at the close than it cost. Secondary: fee-adjusted return on the bets' results.
Third: whether the quoted size at the ask could fill the stake (forward test only, since order-book depth history is
not public).

## Tests

All retrospective tests use 2026-11-12 to 2026-12-10, the window in which GOING has captured Kalshi prices. They are
discovery tests. Anything that passes goes to a forward test (below) before any claim is made.

**Test 1. De-vigging.** For every captured Kalshi prop with both a yes and a no ask (from one-minute candles at GOING's
capture minute), compare proportional, power and Shin de-vigging by log loss against results. Fit on dates before
2026-11-27, confirm on the rest. The winner is used everywhere else. No pass or fail.

**Test 2. Market-error model.** Separate models for NBA and NHL props. The target is the result. The market's de-vigged
probability at GOING's capture is a fixed offset: logistic regression with offset(logit p) and LightGBM with
init_score = logit p. Features, fixed now: GOING's own model probability (logit), projected minutes change against the
season average, teammates ruled out since the previous game, back-to-back, rest days, line minus season average, ask
spread (yes ask + no ask − 1), minutes since the market opened, traded volume before capture. Walk-forward by day:
train on days up to d − 2, skip d − 1, predict d. Pass (discovery): out-of-sample log loss below the market's
(paired bootstrap by game, 4,000 draws) and net CLV above zero for the bets the model selects (adjusted probability
≥ ask + fee + 0.02).

**Test 3. Reaction to lineup news (event study).** Events: a player averaging 20+ minutes newly listed Out on the
official NBA injury report (15-minute reports), 30+ minutes before tip. For his teammates' Kalshi points markets, take
the price move from the last candle before the report to the close. Measure the share of that move completed 5, 15
and 30 minutes after the report. Pass (discovery): the median share completed at 15 minutes is under 50% (GOING
refreshes every 15 minutes, so it could act inside the move), and buying in the direction of the eventual move at the
first candle 15 minutes after the report has positive net CLV. Venue comparison: DraftKings prices are only seen at
GOING's 15-minute captures, so DraftKings reaction speed is reported only at that resolution.

**Test 4. Cross-venue stale quotes.** At each GOING capture where DraftKings and Kalshi quote the same player, stat
and line, compute DraftKings' de-vigged probability (both sides required). Flag Kalshi asks where the DraftKings
probability exceeds ask + fee + 0.02. Pass (discovery): net CLV above zero and the Kalshi trades in the next 5 minutes at
or below that ask total at least 10 contracts (a crude fill check).

**Test 5. Same-game combos.** For traded KXMVENBASINGLEGAME combos whose legs are all player props or game markets
GOING models, compare the traded price with (a) the product of the legs' de-vigged prices at the same minute and
(b) the Same-Game Pricer's fair price, which applies GOING's correlations to the same leg prices. Pass (discovery):
the mean of (fair − traded price − fee) is above zero for combos the pricer marks as cheap, and results do not
contradict the fair price (hit rate inside its 95% range).

## False discoveries

Every comparison above that could declare an edge counts toward one family: test 2 (two sports × two model types),
test 3 (one), test 4 (one), test 5 (two reference prices), plus up to four subgroup cuts (by stat) declared before
they are looked at. That makes at most 12. Discovery requires a Benjamini-Hochberg adjusted p below 0.05 across all
12, whether or not every one is run.

## Forward tests

Any candidate that passes discovery gets a forward test starting the day after its rules are committed, graded only on
games after that commit. Pass: net CLV above zero over at least 320 bets (the family-adjusted CLV sample above) and
the fee-adjusted return's 95% range not below −5%. Forward capture adds the order-book depth at the ask, so fills can
be judged. Failed candidates are reported as failed.

## Amendments

2026-12-11: no change to the rules. Deviations found while running the tests, and a stricter reading of Test 5, are listed in `FINDINGS.md` under "Deviations from the plan" and in the Test 5 section.
