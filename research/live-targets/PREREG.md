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

# Audit after two nights (2026-12-30; a look, not the verdict)

The rule is unchanged. 288 bets, 13 games, every grade checked against the final box scores: one was wrong (Amen Thompson points, corrected
after the final from 13 to 15). `gradeTargets` now reads every result once more, eight hours or more after the bet.

| | Bets | Won | Needed | Kalshi said | GOING said | t by game |
|---|---|---|---|---|---|---|
| All | 288 | 55.9% | 50.5% | 54.3% | 62.1% | 2.0 |
| DraftKings | 169 | 60.4% | 51.2% | 55.4% | 63.6% | 2.4 |
| Fanatics | 119 | 49.6% | 49.4% | 52.8% | 60.0% | 0.0 |
| Fanatics, 3 or more per 100 over Kalshi | 48 | 58.3% | 47.0% | 53.3% | 57.9% | 1.5 |
| Fanatics, less than that | 71 | 43.7% | 51.0% | 52.4% | 61.4% | |
| First three quarters | 271 | 58.3% | 50.8% | 54.7% | 62.2% | 2.8 |
| Fourth quarter | 17 | 17.6% | 45.5% | 49.2% | 59.8% | -4.0 |

- GOING's chance is too high by about 6 per 100, and predicts worse than Kalshi alone (log loss .672 against .660; best mix 20% GOING).
- Prices, from the provider's one-minute history: at the moment of logging 65% were the same or better, half a minute later 52%, a minute 43%.
  Betting whatever price was up 30 to 60 seconds later still returned +0.07 to +0.09 per $1; at Fanatics about 0.
- "Better than Kalshi" is not logged. Rebuilt for the same 13 games (first time each player and stat showed, price needing 20 to 75):
  495 bets, won 52.5%, needed 47.5%, t 2.9. They beat Kalshi's own chance too (50.2%), so part of these two nights was luck. On the 81 locked
  games of `live-halftime` the closest rule fell short (38.2% against 41.2%).
- Splits were picked after looking, out of about 40. They are leads, not rules.

# The mark "Kalshi Strongly Agrees" (2026-12-31, before the first game it counts)

A label on some targets. The rule and its test above do not change.

- **Marked:** Fanatics, Kalshi's chance 3 or more per 100 above what the price needs, logged before the fourth quarter (`BACKED` in `site/nba-live-core.mjs`).
- **Why:** the audit after two nights found it among about 40 splits. On the third night, not used to find it, it repeated.

| Fanatics | Dec 28 and 29 | Dec 30 |
|---|---|---|
| 3 or more over Kalshi's bar, first three quarters | 27-16, needed 47.4% | 24-15, needed 49.9% |
| 3 or more, all quarters | 28-20, needed 47.0% | 25-16, needed 49.8% |
| Under 3 | 31-40, needed 51.0% | 23-22, needed 49.6% |

- **Record:** from the games of December 31, first logged price. Same bar as the rule: 100 bets in 20 games, profit above zero, t of 3 or more by game.
- For reference, all targets after three nights: 261-200 in 19 games, needed 50.7%, t 3.2.
