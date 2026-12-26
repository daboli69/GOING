# Outside sources as market signals: report (2026-12-26)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 247. Not graded: no matching Kalshi strike 304, no usable quote at the post 156, no exact Kalshi market 503, no price before the post 35, no parsable pick 30, waiting for the game 30, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 11, no matching Kalshi market 2, no start time 1, captured after the start 12.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | not decidable yet (186 graded posts; about 200 needed) | 186 | -2.80 c (-3.74 to -1.83) | -2.73 c (-3.72 to -1.76) | -2.66 c (-3.64 to -1.70) | -2.09 c (-3.02 to -1.15) | -2.49 c (-2.35 c) | -0.38 c (-1.39 to +0.61) |
| Source B | not decidable yet (38 graded posts; about 50 needed) | 38 | -1.54 c | -1.60 c | -1.62 c | -3.08 c | -1.88 c (-1.75 c) | +0.79 c |
| Source D | not decidable yet (5 graded posts; about 50 needed) | 5 | -2.99 c | -2.99 c | -2.99 c | -1.79 c | -3.37 c (-2.99 c) | -0.70 c |
| Source C | not decidable yet (18 graded posts; about 100 needed) | 18 | -1.46 c | -1.41 c | -1.41 c | -2.95 c | -2.24 c (-1.85 c) | +0.69 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6836 vs market 0.6297 on 184 settled picks.

**Source B**: stated or implied chances: log loss 0.7295 vs market 0.7006 on 38 settled picks.

**Source C**: stated or implied chances: log loss 0.7331 vs market 0.8301 on 18 settled picks.
