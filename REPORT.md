# Outside sources as market signals: report (2027-01-01)

Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the
taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence
sequences (shown from 50 posts). Labels are set by the pre-registered rules only.

Graded picks: 406. Not graded: no matching Kalshi strike 457, no usable quote at the post 270, no exact Kalshi market 815, no price before the post 52, no parsable pick 50, no exact Kalshi market (regulation-only moneyline) 2, within 10 minutes of the start 15, waiting for the game 31, no matching Kalshi market 2, no start time 1, captured after the start 13.

| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |
|---|---|---|---|---|---|---|---|---|
| Source A | noise | 296 | -2.56 c (-3.26 to -2.02) | -2.56 c (-3.26 to -1.98) | -2.53 c (-3.23 to -1.93) | -2.24 c (-2.78 to -1.56) | -2.19 c (-2.07 c) | -0.07 c (-0.79 to +0.45) |
| Source B | not decidable yet (75 graded posts; about 50 needed) | 75 | -1.54 c (-2.00 to -1.07) | -1.55 c (-2.01 to -1.08) | -1.55 c (-2.02 to -1.08) | -3.05 c (-3.54 to -2.56) | -1.87 c (-1.79 c) | +0.79 c (+0.33 to +1.27) |
| Source D | not decidable yet (8 graded posts; about 50 needed) | 8 | -2.84 c | -2.84 c | -2.84 c | -1.83 c | -3.36 c (-3.08 c) | -0.56 c |
| Source C | not decidable yet (27 graded posts; about 100 needed) | 27 | -1.70 c | -1.67 c | -1.67 c | -2.76 c | -2.23 c (-2.00 c) | +0.50 c |

Stacking: not run: needs two sources with 100 graded picks each

**Source A**: stated or implied chances: log loss 0.6892 vs market 0.6461 on 293 settled picks.

**Source B**: stated or implied chances: log loss 0.7327 vs market 0.7196 on 75 settled picks.

**Source C**: stated or implied chances: log loss 0.775 vs market 0.755 on 27 settled picks.
