# Book Lag for combined stats, steals, blocks, double-doubles and game lines

Run on 2026-12-28 with `scripts/propline-replay.mjs` on 90 NBA and 50 NFL games picked at random from November 28 to December 27, 2026. Results per bet type are in `backtest.json`.

- Rule, fixed before the replay: the Book Lag rule unchanged. A DraftKings or Fanatics price 2 to 10 points below Kalshi's midpoint for the same line and side, Kalshi spread 4 cents or less, 60 or more minutes before the start, DraftKings' own no-vig chance within 8 points of Kalshi. A play counts when it stayed open for one minute. Prices under 10% are left out, as in the alerts.
- NBA prices were read for the last 30 hours before tip, NFL prices for the last 7 days.
- Errors are clustered by game.

| Plays | n | Closing value | Result minus price |
| --- | --- | --- | --- |
| Both sports, gap 2+ | 888 | +1.1 pts (t 3.2) | -0.6 pts (t -0.2) |
| Both sports, gap 3+ | 193 | +2.0 pts (t 3.2) | -2.8 pts (t -0.6) |
| NBA, gap 2+ | 791 | +1.1 pts (t 2.9) | -0.7 pts (t -0.2) |
| NFL, gap 2+ | 97 | +1.3 pts (t 1.5) | +0.7 pts (t 0.1) |

What this means:

- The closing value is real for the NBA but about half of what the original stats showed. There is no sign of profit. The results are far too noisy to rule one out either.
- The 3-point gap for alerts was chosen after seeing these numbers, mainly to keep the message count down (about 1 to 2 ideas per NBA game). Its +2.0 is therefore a little flattering.
- Unders gained 2.3 points on the close and Overs 0.1. This was not tested in advance, so no rule uses it.
- Not covered: points+rebounds, points+assists, rebounds+assists and turnovers (no Kalshi market), and NFL attempts, completions and interceptions (the odds provider has no Kalshi price for them).

Forward test from 2026-12-28: `scripts/book-lag-more.mjs` replays every finished game with the 2-point rule. The primary measure is closing value for plays with a gap of 3 points or more, each sport on its own, passing at t 3 or more over 20 or more games. It is kept apart from the older NBA and NFL Book Lag records, whose rules did not change.
