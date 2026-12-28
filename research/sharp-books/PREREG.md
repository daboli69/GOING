# Which market is sharpest, and does it find better Fanatics prices? Rules

Written 2026-12-28 before any result was read. Data: the odds provider's stored minute prices and results for every NBA and NFL game it still has (30 days).

Fair chance at a line: Kalshi and Novig are exchanges, Pinnacle, DraftKings and FanDuel are books. For all of them it is the two-sided price with the margin removed in proportion. A quote counts only when both sides are posted and the two sides add to between 0.98 and 1.12 (Kalshi 1.04).

## A. Sharpness

- Player props, same player, stat and line, quoted by every source being compared, 60 minutes before the start. Points, rebounds, assists, threes; passing, rushing and receiving yards, receptions.
- Primary: log loss of the Over chance against the result, paired differences, errors clustered by game. Pairs: Pinnacle vs Kalshi, Novig vs Kalshi, Pinnacle vs Novig. DraftKings and FanDuel are shown for context.
- A source is called sharper only at t 2.4 or more (three tests).
- Secondary: at 180 minutes before the start, when two sources differ by 2 points or more, how far each has moved toward the other by the start. The one that moves less was right earlier.
- Game lines (moneyline, spread, total): the same log loss test.

## B. Fanatics prices

- A play: a Fanatics price 2 to 10 points below the source's fair chance, 60 or more minutes before the start, in the last 24 hours, still there one minute later. First one per player, stat, line and side.
- Sources: Kalshi (today's rule), Pinnacle, Novig, the average of all that quote it (at least two), and "all agree" (at least two sources, each 2 or more points above the price).
- Primary: result minus price, clustered by game. Secondary: closing value, measured against the average close of the sources that did not make the flag, so a source cannot grade itself.
- Key question for the alerts: today's Kalshi plays split by whether Pinnacle or Novig agrees (1 point or more above the price), disagrees (below the price) or has no line.
- 30 days is short. A better result here is a reason to run a forward test, not proof. NBA and NFL are reported separately. DraftKings is run the same way as a check.

## C. Fanatics game lines (written 2026-12-28, after parts A and B were read and before any Fanatics game-line result was)

- Same 268 games. Moneylines, spreads and totals, full game, main and alternate numbers. The source and Fanatics must quote the same number. Fanatics' implied chance between 10% and 90%.
- Pinnacle is the source being tested. Kalshi and Novig (both held to 4 cents) and the average of all available (two or more) are shown beside it.
- A play: Fanatics' price 1 to 10 points below the fair chance, 60 minutes to 24 hours before the start, still there one minute later. Only the first per game, market and side counts, because spreads on the same team win and lose together.
- Primary: result minus price for Pinnacle, all markets, clustered by game. Pass at t 2 or more. 268 games can only show a large effect, so closing value is the main secondary: the average close of the other sources, and Pinnacle's own close.
- Also shown: gap of 2 or more, gap above zero, each market, each sport, each half, and the same plays on DraftKings.
- Who moves: when Pinnacle and Fanatics (margin removed) are 2 or more points apart on the same number three hours out, how far each has moved toward the other by the start.
