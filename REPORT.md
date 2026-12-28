# Outside sources as market signals: report (2026-12-28)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 298. Not graded: no matching Kalshi strike 365, no usable quote at the post 211, no exact Kalshi market 607, no price before the post 44, no parsable pick 37, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 13, no matching Kalshi market 2, no start time 1, waiting for the game 2, captured after the start 13.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | noise | 224 | -2.75 c (-3.59 to -1.92) | -2.71 c (-3.55 to -1.86) | -2.64 c (-3.48 to -1.81) | -2.11 c (-2.91 to -1.30) | -2.33 c (-2.18 c) | -0.26 c (-1.12 to +0.53) |
| Source B | not decidable yet (48 graded posts; about 50 needed) | 48 | -1.58 c | -1.62 c | -1.62 c | -3.03 c | -1.91 c (-1.80 c) | +0.76 c |
| Source D | not decidable yet (6 graded posts; about 50 needed) | 6 | -3.04 c | -3.04 c | -3.04 c | -1.70 c | -3.51 c (-3.20 c) | -0.75 c |
| Source C | not decidable yet (20 graded posts; about 100 needed) | 20 | -1.58 c | -1.54 c | -1.53 c | -2.82 c | -2.33 c (-1.98 c) | +0.58 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6909 vs market 0.647 on 222 settled picks.

**Source B**: stated or implied chances: log loss 0.7275 vs market 0.6987 on 48 settled picks.

**Source C**: stated or implied chances: log loss 0.8021 vs market 0.8387 on 20 settled picks.
