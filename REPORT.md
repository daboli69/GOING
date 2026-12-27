# Outside sources as market signals: report (2026-12-27)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 272. Not graded: no matching Kalshi strike 325, no usable quote at the post 174, no exact Kalshi market 552, no price before the post 40, no parsable pick 32, waiting for the game 25, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 12, no matching Kalshi market 2, no start time 1, captured after the start 12.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | noise | 204 | -2.82 c (-3.74 to -1.90) | -2.75 c (-3.67 to -1.84) | -2.70 c (-3.60 to -1.79) | -2.05 c (-2.92 to -1.17) | -2.43 c (-2.28 c) | -0.38 c (-1.31 to +0.55) |
| Source B | not decidable yet (42 graded posts; about 50 needed) | 42 | -1.58 c | -1.62 c | -1.65 c | -3.03 c | -1.88 c (-1.78 c) | +0.76 c |
| Source D | not decidable yet (6 graded posts; about 50 needed) | 6 | -3.04 c | -3.04 c | -3.04 c | -1.70 c | -3.53 c (-3.20 c) | -0.75 c |
| Source C | not decidable yet (20 graded posts; about 100 needed) | 20 | -1.58 c | -1.54 c | -1.53 c | -2.82 c | -2.32 c (-2.02 c) | +0.58 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.685 vs market 0.6366 on 202 settled picks.

**Source B**: stated or implied chances: log loss 0.7425 vs market 0.7179 on 42 settled picks.

**Source C**: stated or implied chances: log loss 0.8021 vs market 0.8387 on 20 settled picks.
