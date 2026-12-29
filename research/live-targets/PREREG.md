# Live targets (the gold cards on NBA Live): rule and test, written before the first one was logged (2026-12-28)

**Question.** When GOING's live projection says a player's live price is too low and Kalshi agrees, do those bets win more often than their
prices need?

**Rule** (`TARGET` and `targetOf` in `site/nba-live-core.mjs`). Points, rebounds, assists and threes, Over or Under, at Fanatics or DraftKings:

- GOING's live projection gives the bet at least 5 more wins per 100 than the price needs.
- Kalshi's midpoint for the same line also beats the price, by 0.5 per 100 or more.
- The price still beat Kalshi after the book and Kalshi had both been checked again.
- The price needs between 20 and 75 wins per 100.
- He usually plays 18 minutes or more, has at most 3 fouls and has not sat out the last ten minutes. The game is within 17 points, with at
  least 6 minutes played and 6 left.

**What is logged.** The first time a player and stat qualifies in a game, at that price. Later changes do not count. Graded from ESPN's final
box score; a live bet stands if he never comes back. Kept at `https://live.goingplaybook.com/targets`.

**Pass.** At least 100 bets in 20 games, profit above zero, and won minus needed with t of 3 or more by game. Until then the page says
"Not proven". The rule does not change while the test runs.

## The same rule on past games (looked at before this was written, so not a test)

196 games, at halftime and twice in the third quarter, with the price still there a minute later. Six versions of the rule were compared.

| Games | Bets | Won | Needed | t | Profit per $1 |
|---|---|---|---|---|---|
| November 28 to December 16 (115) | 80 | 55.0% | 48.2% | 1.4 | +0.09 |
| December 17 to 27 (81) | 42 | 47.6% | 52.1% | -0.6 | -0.02 |
| All 196 | 122 | 52.5% | 49.5% | | |

Too few bets to tell from luck, and the newer games fell short.
