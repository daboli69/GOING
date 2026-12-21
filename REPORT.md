# Outside sources as market signals: report (2026-12-21)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 148. Not graded: no matching Kalshi strike 182, no usable quote at the post 103, no exact Kalshi market 288, no price before the post 21, no parsable pick 19, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 7, no matching Kalshi market 2, waiting for the game 1, captured after the start 12.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | not decidable yet (110 graded posts; about 200 needed) | 110 | -2.60 c (-3.90 to -1.25) | -2.59 c (-3.91 to -1.20) | -2.56 c (-3.89 to -1.16) | -2.20 c (-3.54 to -0.93) | -2.83 c (-2.65 c) | -0.26 c (-1.61 to +1.13) |
| Source B | not decidable yet (26 graded posts; about 50 needed) | 26 | -1.73 c | -1.77 c | -1.77 c | -2.79 c | -2.00 c (-1.87 c) | +0.56 c |
| Source D | not decidable yet (4 graded posts; about 50 needed) | 4 | -2.98 c | -2.98 c | -2.98 c | -1.74 c | -3.52 c (-2.98 c) | -0.62 c |
| Source C | not decidable yet (8 graded posts; about 200 needed) | 8 | -1.36 c | -1.36 c | -1.24 c | -2.72 c | -2.80 c (-1.85 c) | +0.69 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6732 vs market 0.624 on 108 settled picks.

**Source B**: stated or implied chances: log loss 0.7216 vs market 0.6887 on 26 settled picks.

**Source C**: stated or implied chances: log loss 0.8385 vs market 1.0283 on 8 settled picks.
