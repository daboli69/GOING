# Outside sources as market signals: report (2026-12-22)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 178. Not graded: no matching Kalshi strike 222, no usable quote at the post 117, no exact Kalshi market 328, no price before the post 27, no parsable pick 26, waiting for the game 3, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 7, no matching Kalshi market 2, no start time 1, captured after the start 12.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | not decidable yet (129 graded posts; about 200 needed) | 129 | -2.69 c (-3.74 to -1.50) | -2.64 c (-3.76 to -1.44) | -2.56 c (-3.71 to -1.36) | -2.17 c (-3.32 to -1.09) | -2.67 c (-2.51 c) | -0.17 c (-1.41 to +0.93) |
| Source B | not decidable yet (33 graded posts; about 50 needed) | 33 | -1.64 c | -1.70 c | -1.70 c | -2.96 c | -1.90 c (-1.78 c) | +0.68 c |
| Source D | not decidable yet (4 graded posts; about 50 needed) | 4 | -2.98 c | -2.98 c | -2.98 c | -1.74 c | -3.53 c (-2.97 c) | -0.62 c |
| Source C | not decidable yet (12 graded posts; about 200 needed) | 12 | -1.37 c | -1.37 c | -1.29 c | -2.93 c | -2.47 c (-2.11 c) | +0.79 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6764 vs market 0.629 on 127 settled picks.

**Source B**: stated or implied chances: log loss 0.7253 vs market 0.7005 on 33 settled picks.

**Source C**: stated or implied chances: log loss 0.811 vs market 0.945 on 12 settled picks.
