# Outside sources as market signals: report (2026-12-30)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 351. Not graded: no matching Kalshi strike 418, no usable quote at the post 245, no exact Kalshi market 694, no price before the post 49, no parsable pick 45, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 14, waiting for the game 12, no matching Kalshi market 2, no start time 1, captured after the start 13.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | noise | 261 | -2.77 c (-3.52 to -2.02) | -2.73 c (-3.48 to -1.98) | -2.67 c (-3.42 to -1.93) | -2.06 c (-2.78 to -1.36) | -2.35 c (-2.21 c) | -0.30 c (-1.07 to +0.45) |
| Source B | not decidable yet (60 graded posts; about 50 needed) | 60 | -1.55 c (-2.13 to -0.97) | -1.58 c (-2.16 to -1.01) | -1.58 c (-2.16 to -1.00) | -3.04 c (-3.67 to -2.42) | -1.87 c (-1.77 c) | +0.78 c (+0.19 to +1.38) |
| Source D | not decidable yet (8 graded posts; about 50 needed) | 8 | -2.84 c | -2.84 c | -2.84 c | -1.83 c | -3.34 c (-3.08 c) | -0.56 c |
| Source C | not decidable yet (22 graded posts; about 100 needed) | 22 | -1.54 c | -1.50 c | -1.50 c | -2.85 c | -2.21 c (-1.87 c) | +0.61 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6857 vs market 0.6438 on 258 settled picks.

**Source B**: stated or implied chances: log loss 0.7176 vs market 0.6958 on 60 settled picks.

**Source C**: stated or implied chances: log loss 0.7913 vs market 0.8023 on 22 settled picks.
