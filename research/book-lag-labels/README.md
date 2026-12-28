# Do the Book Lag labels pick better bets?

Rules were written down before the results were read (December 28, 2026). `backtest.json` holds the counts the Book Lag pages show.

- **Plays:** every Book Lag flag (2 to 10 extra wins per 100 under Kalshi's midpoint, spread 4 cents or less, 60 or more minutes before the game, price of 10% or more), one per idea (day, player, stat, side; the earliest flag). NBA December 10 to 27, NFL November 27 to December 26. 1,739 ideas, of which 1,705 have a result.
- **Label:** `grade()` in `scripts/book-lag-alerts.mjs`, on the season record and matchup rank known before the game. NFL matchup ranks were not saved before December 28 and were rebuilt from play data; they put a matchup in the same third as the saved ones about 73% of the time.
- **Main question:** did Perfect Matches win more, against what their prices needed, than the other labelled plays? Errors are clustered by game, and t 3 was needed to claim it.
- **Answer:** not proven. Perfect Matches won 7.4 more times per 100 bets than needed, 5.2 more than the other labelled plays (t 1.3). Counting only plays still open minutes later, they won 6.0 more than needed (86 plays, t 1.2). On about 9,300 labelled Kalshi lines with no cheap price, Perfect Matches did no better than the rest (+0.1). About 800 graded Perfect Matches are needed for a clear answer.
