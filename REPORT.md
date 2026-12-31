# Outside sources as market signals: report (2026-12-31)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 371. Not graded: no matching Kalshi strike 443, no usable quote at the post 261, no exact Kalshi market 750, no price before the post 52, no parsable pick 46, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 15, waiting for the game 23, no matching Kalshi market 2, no start time 1, captured after the start 13.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | noise | 274 | -2.72 c (-3.44 to -2.02) | -2.70 c (-3.40 to -1.98) | -2.63 c (-3.34 to -1.93) | -2.10 c (-2.78 to -1.42) | -2.32 c (-2.19 c) | -0.26 c (-0.98 to +0.45) |
| Source B | not decidable yet (66 graded posts; about 50 needed) | 66 | -1.51 c (-2.04 to -1.00) | -1.54 c (-2.06 to -1.04) | -1.54 c (-2.07 to -1.03) | -3.05 c (-3.61 to -2.48) | -1.87 c (-1.78 c) | +0.80 c (+0.26 to +1.33) |
| Source D | not decidable yet (8 graded posts; about 50 needed) | 8 | -2.84 c | -2.84 c | -2.84 c | -1.83 c | -3.35 c (-3.08 c) | -0.56 c |
| Source C | not decidable yet (23 graded posts; about 100 needed) | 23 | -1.61 c | -1.57 c | -1.57 c | -2.78 c | -2.23 c (-1.99 c) | +0.54 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6851 vs market 0.6412 on 271 settled picks.

**Source B**: stated or implied chances: log loss 0.7118 vs market 0.6971 on 66 settled picks.

**Source C**: stated or implied chances: log loss 0.7806 vs market 0.7908 on 23 settled picks.
