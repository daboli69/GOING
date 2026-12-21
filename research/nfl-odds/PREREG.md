# NFL odds feed: what to test, and when to stop

Written Dec 21, 2026, before any paid historical data was opened.

## Question
Do DraftKings or Fanatics NFL prices lag a sharp reference (the same pattern as NBA Book Lag), and by enough to bet after the margin?

## Before paying (the free steps, done)
1. Closing-line tests on 7,468 NFL games, 1999 to 2026: see RESULTS.md. Sides and totals show no edge GOING can find.
2. Kalshi NFL prop record (86 games): see RESULTS.md.
3. Harness written and tested on planted-edge and no-edge data (`test/nfl-odds-harness.test.mjs`).

## Data the feed must have (check a one-week sample first with `intake.mjs`)
* Price observations, not only changes, so a line a book took down can be told from one that stayed put.
* A snapshot at least every 30 minutes before kickoff, and one within 30 minutes of kickoff.
* DraftKings and Fanatics, plus a sharp reference: a sharp book, or at least three other books to take a consensus from.
* NFL player props and game lines, for at least three seasons, with results (or box scores) to grade.

## Tests (run once, in this order; nothing is tuned after seeing results)
1. Closing value: the soft book's first flagged price (sharp midpoint at least 2 points above it, sharp spread 4 points or less, at least 60 minutes before kickoff, unchanged 15 minutes later) against the sharp close. Game-clustered t.
2. Outcome edge: what happened minus the flagged price. Same clustering. Reported, not relied on: it needs about 5 times more flags than closing value to show the same effect.
3. Both by market (receptions, receiving yards, rushing yards, rush attempts, passing yards, anytime TD, game lines), Benjamini-Hochberg across markets.
4. Latest season held out of everything: run the rule on earlier seasons, report the latest alone.

## Go / no-go
Go (build the live NFL quote book and a forward log, as for the NBA): closing value of at least 2 points with t of at least 4 on the takeable flags, positive in the held-out season, at least one market passing the correction, and outcome edge not negative.
No-go: anything less. The money spent on the feed is not a reason to read a weaker result as a pass.

## Not allowed
Tuning the gap, the lead time or the markets after looking at results; dropping a season for being unfavorable; counting flags the soft book had already taken down.
