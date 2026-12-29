# Outside sources as market signals: report (2026-12-29)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 312. Not graded: no matching Kalshi strike 386, no usable quote at the post 227, no exact Kalshi market 653, no price before the post 47, no parsable pick 38, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 14, no matching Kalshi market 2, no start time 1, waiting for the game 6, captured after the start 13.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | noise | 231 | -2.73 c (-3.55 to -1.92) | -2.69 c (-3.51 to -1.87) | -2.62 c (-3.43 to -1.81) | -2.14 c (-2.91 to -1.35) | -2.34 c (-2.20 c) | -0.24 c (-1.08 to +0.53) |
| Source B | not decidable yet (53 graded posts; about 50 needed) | 53 | -1.55 c (-2.19 to -0.90) | -1.58 c (-2.22 to -0.95) | -1.58 c (-2.22 to -0.94) | -3.05 c (-3.75 to -2.36) | -1.89 c (-1.77 c) | +0.79 c (+0.14 to +1.45) |
| Source D | not decidable yet (6 graded posts; about 50 needed) | 6 | -3.04 c | -3.04 c | -3.04 c | -1.70 c | -3.50 c (-3.20 c) | -0.75 c |
| Source C | not decidable yet (22 graded posts; about 100 needed) | 22 | -1.54 c | -1.50 c | -1.50 c | -2.85 c | -2.21 c (-1.90 c) | +0.61 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.689 vs market 0.6469 on 229 settled picks.

**Source B**: stated or implied chances: log loss 0.7216 vs market 0.6957 on 53 settled picks.

**Source C**: stated or implied chances: log loss 0.7913 vs market 0.8023 on 22 settled picks.
