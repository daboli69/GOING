# Are sportsbooks slow at halftime? Rules written before any result was read (2026-12-28)

**Question.** At halftime and in the third quarter, do Fanatics and DraftKings price NBA player props and game lines
wrongly enough to profit from?

**Data.** The odds provider's stored price history (Fanatics, DraftKings, Kalshi; one-minute steps, with the times each
market was locked) and play-by-play with real clock times. Regular-season games from 2026-11-28 to 2026-12-27.

- Explore: games through 2026-12-16 ET. Anything may be tried here, and every idea tried is counted.
- Locked: games from 2026-12-17 ET. Read once, after the final rules are added at the bottom of this file.

**Moments.** Halftime (6 minutes after the second quarter ends), third quarter with 6:00 left, end of the third quarter.

**A usable price.** The last price at or before the moment, seen in the previous 3 minutes, with its market not locked.
One bet per player, stat and side per rule and moment; a second check needs the price to still be there a minute later.
Results come from the play-by-play. A player who does not appear after the moment still counts: live bets on him stand.

**Ideas named in advance.**

- H1, the owner's rule: Over the pregame line for a player who is behind it at halftime (at most half of the line), who
  played at least 85% of his usual first-half share of minutes, has at most 3 fouls, and whose game is within 10 points.
- H2: the live Book Lag: the book's price is at least 4 per 100 better than Kalshi's midpoint at the same minute
  (Kalshi bid and ask at most 6 cents apart).
- H3: a rest-of-game projection from the pregame line, minutes so far, fouls and score, against the book's price.
- H4: game lines: the book's live moneyline, spread or total at least 3 per 100 better than Kalshi's midpoint.

**Pass.** On the locked games: profit per bet above zero and won-minus-needed with t of 3 or more, clustered by game,
at least 20 games and 100 bets. The t bar covers several rules being tried. Speed is reported apart: how many minutes a
book's price takes to follow a Kalshi move.
