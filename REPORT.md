# Outside sources as market signals: report (2026-12-24)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 227. Not graded: no matching Kalshi strike 286, no usable quote at the post 142, no exact Kalshi market 425, no price before the post 31, no parsable pick 29, waiting for the game 19, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 11, no matching Kalshi market 2, no start time 1, captured after the start 12.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | not decidable yet (172 graded posts; about 200 needed) | 172 | -2.85 c (-3.74 to -1.78) | -2.78 c (-3.76 to -1.71) | -2.70 c (-3.69 to -1.64) | -2.04 c (-3.07 to -1.09) | -2.46 c (-2.32 c) | -0.42 c (-1.40 to +0.68) |
| Source B | not decidable yet (38 graded posts; about 50 needed) | 38 | -1.54 c | -1.60 c | -1.62 c | -3.08 c | -1.88 c (-1.75 c) | +0.79 c |
| Source D | not decidable yet (5 graded posts; about 50 needed) | 5 | -2.99 c | -2.99 c | -2.99 c | -1.79 c | -3.38 c (-2.99 c) | -0.70 c |
| Source C | not decidable yet (12 graded posts; about 200 needed) | 12 | -1.37 c | -1.37 c | -1.29 c | -2.93 c | -2.43 c (-1.66 c) | +0.79 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6854 vs market 0.6296 on 170 settled picks.

**Source B**: stated or implied chances: log loss 0.7295 vs market 0.7006 on 38 settled picks.

**Source C**: stated or implied chances: log loss 0.811 vs market 0.945 on 12 settled picks.
