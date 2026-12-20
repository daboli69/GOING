# Outside sources as market signals: report (2026-12-20)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 120. Not graded: no matching Kalshi strike 162, no usable quote at the post 69, no exact Kalshi market 243, waiting for the game 33, no parsable pick 17, no exact Kalshi market (regulation-only moneyline) 2, no price before the post 13, within 10 minutes of the start 5, no matching Kalshi market 2, captured after the start 11.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | not decidable yet (92 graded posts; about 200 needed) | 92 | -2.58 c (-4.21 to -0.95) | -2.53 c (-4.20 to -0.86) | -2.50 c (-4.18 to -0.81) | -2.25 c (-3.87 to -0.64) | -2.71 c (-2.52 c) | -0.26 c (-1.95 to +1.40) |
| Source B | not decidable yet (20 graded posts; about 50 needed) | 20 | -1.64 c | -1.69 c | -1.69 c | -2.78 c | -1.93 c (-1.78 c) | +0.55 c |
| Source D | not decidable yet (2 graded posts; about 200 needed) | 2 | -1.73 c | -1.73 c | -1.73 c | -2.73 c | -2.63 c (-2.22 c) | +0.50 c |
| Source C | not decidable yet (6 graded posts; about 200 needed) | 6 | -1.43 c | -1.43 c | -1.43 c | -2.57 c | -3.14 c (-2.08 c) | +0.58 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6752 vs market 0.6152 on 90 settled picks.

**Source B**: stated or implied chances: log loss 0.7735 vs market 0.7513 on 20 settled picks.

**Source C**: stated or implied chances: log loss 0.7834 vs market 1.0572 on 6 settled picks.
