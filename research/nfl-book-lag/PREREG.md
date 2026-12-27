# NFL Book Lag and Price Finder: rules

The two backtest sections were written on 2026-12-27 before any result was read. The forward test was added after them.

## NFL Book Lag

- The NBA rule, with nothing tuned: a DraftKings or Fanatics price 2 to 10 points below Kalshi's midpoint for the same player, stat, line and side; Kalshi spread 4 cents or less; 60 or more minutes before kickoff. A DraftKings two-sided no-vig chance more than 8 points from Kalshi drops the play.
- The first flag per player, stat, line, side and book counts. Window: the last 7 days before kickoff.
- Stats: passing, rushing and receiving yards, receptions, passing TDs, anytime TD.
- Primary: closing value (Kalshi's last pregame midpoint minus the price paid) on flags whose price is still there 15 minutes later. Errors clustered by game. Pass at t 3 or more over 20 or more games.
- Secondary: result minus price. Placebo: the same quotes with no gap required.

## Price Finder

- 60 minutes before the start, fair chance is the median no-vig chance at three or more other two-sided books on the exact line, when they agree within 6 points.
- Flag a DraftKings or Fanatics offer when fair chance times decimal odds minus 1 is 2% to 15%.
- Primary: closing value against the other books' median no-vig close, clustered by game. Pass at t 3 or more over 20 or more games. NBA and NFL are judged separately.

## Forward test (NFL Book Lag)

- Games from 2026-12-28. `scripts/nfl-book-lag.mjs` replays each finished game's stored prices with the same rule. A play counts when it stayed open for one minute or more, about what a one-minute alert needs. Same bar: closing value at t 3 or more over 20 or more games.
