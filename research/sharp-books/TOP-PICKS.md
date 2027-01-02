# Tonight's Picks: rule and record

Written January 2, 2027, before any pick was shown to visitors. A changed rule starts a new record.

- **Bet:** up to three at once, from the Strong +EV bets in `FORWARD.md`. NBA and NFL only, game today (Eastern Time) and not started,
  already tracked at the same line, player not questionable. One per game and one per player.
- **Order:** a bet on the list stays while it qualifies. A free place goes to the bet whose least favorable sharp market is furthest
  above what the price needs, in wins per 100. Ties: earlier start, then reference.
- **When it counts:** the first time it is on the list, at the price it has then. Later changes do not count.
- **Start:** `topSince` in `site/tonight-picks.mjs`, set when the picks are first shown. Everything logged before is a trial. It is saved
  in `tracker/top-picks.json` and never counted.
- **Result:** the one of the tracked Strong bet. Units use the price in this log.
- **Measure:** as in `FORWARD.md`: wins minus the wins the prices needed, with every game counted once. Proven is t 3 with at least 20 games.

This is exploratory. The order has not been tested on past prices. Every pick is also in the Strong test, so this is not separate evidence
for that rule, and nothing here changes it.
