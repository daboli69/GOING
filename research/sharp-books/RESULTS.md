# Which market is sharpest, and does it find better Fanatics prices? Results

Run 2026-12-28 on 268 finished games (197 NBA, 71 NFL, November 28 to December 28). Rules: `PREREG.md`. Raw prices are not published here. Errors are clustered by game.

**Kalshi stays the reference. Novig is about as sharp. Pinnacle is weaker on NBA props. Neither one improved the picks in this month.**

One change after the first read: the written rules held Kalshi to a 4-cent spread but let wide Novig quotes count. Numbers marked "tight" hold Novig to the same 4 cents. Both are shown.

## Sharpness, player props 60 minutes before the start

Log loss difference times 1,000. Above zero means the first source was worse.

| Pair | NBA | NFL | Both | Lines |
|---|---|---|---|---|
| Pinnacle vs Kalshi | +1.7 (t 3.1) | +0.4 (t 0.4) | +1.4 (t 3.0) | 4,154 |
| Novig vs Kalshi, as written | +0.7 (t 4.2) | +0.7 (t 3.2) | +0.7 (t 5.3) | 51,889 |
| Novig vs Kalshi, tight | +0.1 (t 0.8) | +0.4 (t 2.0) | +0.2 (t 1.7) | 38,563 |
| Pinnacle vs Novig, as written | +1.3 (t 2.8) | -0.4 (t -0.7) | +0.9 (t 2.3) | 8,294 |

- The 2.4 bar is met for Kalshi over Pinnacle (NBA) and for Kalshi over Novig only when wide Novig quotes count.
- When Pinnacle and Kalshi were 2 or more points apart three hours out, Pinnacle moved 1.2 of the 2.7 points toward Kalshi and Kalshi did not move (638 lines).
- When tight Novig and Kalshi were 2 or more points apart, Kalshi moved 1.5 of 2.2 points toward Novig and Novig stayed (149 lines). Results at 60 minutes did not favor either (277 lines).
- Game lines: no pair differed beyond luck. Pinnacle had the lowest log loss on moneylines (t -1.2 against Kalshi, 267 games).

## Prices 2 to 10 points below each source's fair chance

Result minus price in points, NBA and NFL together. Closing value leaves out the source that made the flag.

| Source | Fanatics | Closing value | DraftKings |
|---|---|---|---|
| Kalshi | +6.1 (t 4.8, 1,941 plays) | +2.3 (t 11.2) | +2.1 (t 2.1, 3,009 plays) |
| Novig, as written | 0.0 (t 0.0, 10,811) | 0.0 (t -0.1) | -0.3 (t -0.9, 16,583) |
| Novig, tight | +2.8 (t 2.2, 2,042) | +2.2 (t 11.6) | +1.8 (t 2.1, 3,993) |
| Pinnacle | -3.4 (t -1.6, 566) | 0.0 (t 0.2) | -0.8 (t -0.5, 1,221) |
| Every available source 2+ points above, tight | +6.5 (t 3.3, 802) | +3.4 (t 12.5) | +2.9 (t 1.8, 1,260) |

- Kalshi's Fanatics plays by Novig's view, tight: agrees +4.6 (530), disagrees +6.0 (49), no Novig line +7.0 (1,280). Agreement did not pick out better plays.
- By Pinnacle's view: agrees -11.6 (49), disagrees +2.2 (69). Too few to read. Pinnacle had no line on 1,807 of 1,941.
- Fanatics plays Novig flags where Kalshi has no line, tight, prices of 10% or more: +0.6 (se 2.0, 676 plays). Nothing gained.
- Kalshi's Fanatics plays at 10% or more, one per player, stat and side: +5.3 (se 1.3). First half of the month +5.7, second half +7.1. Overs +7.1 (1,397), Unders +2.1 (se 3.0, 254).
- On DraftKings, tight Novig agreement went with better Kalshi plays: +4.8 (1,027) against 0.0 with no Novig line (1,763). One of many splits, so an idea to track, not a rule.

## Limits

- One month. It overlaps the days behind the earlier Book Lag tests, so the Kalshi number is not fresh confirmation.
- Plays are counted if still open one minute later. A bettor also needs time and may be limited.
- Several lines on one player count as separate plays unless noted.

## Novig's own API

It exists (docs.novig.com) and is a trading API. Every read is signed with a key made in a Novig account, and the key holder's device must pass a location check (not Arizona, Michigan or Nevada). Whether prices may be shown on a public site was not found. The odds provider already carries Novig, about 90 seconds old when checked, so there is no reason to add it now.

## Part C: Fanatics game lines against Pinnacle

**Not proven. Pinnacle's plays won 4.2 points more than their price (t 1.6, 269 plays, 155 games), short of the t 2 bar. Closing value does not back it up.**

A data fault was found and fixed after the first read. When Pinnacle's main line moves it drops far alternate numbers, but the stored history keeps their last price as if still open. An alternate now counts only if it was updated no more than 10 minutes before the main line's latest update. Lines with a 5-point gap to Fanatics fell from 263 to 1. Before the fix the main result was +1.0 (t 0.6, 525 plays). Props are not affected: in 40 games Pinnacle never had two numbers open for one player and stat. The game-line rows in the sharpness section above used the unfixed alternates; the main-line comparison here replaces them for Pinnacle.

| Fanatics price 1 to 10 points below | Result minus price | Plays | Close, other sources | Pinnacle's own close |
|---|---|---|---|---|
| Pinnacle | +4.2 (t 1.6) | 269 | -0.6 (t -1.2) | +0.6 (t 2.3) |
| Kalshi | +0.9 (t 0.5) | 545 | +0.6 (t 3.9) | +1.7 (t 4.0) |
| Novig | +1.3 (t 0.8) | 534 | +0.8 (t 5.9) | +1.4 (t 3.5) |
| Average of two or more | +2.6 (t 1.4) | 468 | +0.9 (t 6.3) | +2.1 (t 4.6) |

- Pinnacle by market: moneyline +14.7 (29 plays, t 1.7), spreads -2.2 (149, t -0.7), totals +11.3 (91, t 2.5). Totals is one of many splits and had no closing value (-0.4 and +0.7).
- By sport: NBA +3.7 (t 1.2), NFL +6.4 (t 1.2, 53 plays). First half +1.4, second half +6.7. A gap of 2 or more: +2.2 (t 0.5, 100 plays).
- DraftKings, same plays: +1.0 (t 0.4, 347).
- Main lines, 60 minutes before: Pinnacle's log loss was lower than Fanatics' (t -1.9, 794 lines), Kalshi's (t -1.1), Novig's (t -0.8) and DraftKings' (t -0.9). None clears 2.
- Who moves: three hours out, 194 of 4,900 shared lines were 2 or more points apart. By the start Fanatics had moved 0.7 of the 2.5 points toward Pinnacle (t 3.9) and Pinnacle 0.3 toward Fanatics (t 2.4).

If the true gain were 4 points, roughly 600 plays would be needed to show it, about two more months at this rate.

## Would Pinnacle's line improve the game ensembles?

Asked after parts A to C, so a look and not a pre-registered test. Script: `ensemble-blend.py`. Pinnacle's main line 60 minutes before, against the forecast saved before the game (the NBA one is usually from that morning, so Pinnacle also has later news).

| | Games | Model alone | Pinnacle alone | Half and half |
|---|---|---|---|---|
| NBA winner, log loss | 160 | 0.6596 | 0.6478 | 0.6492 |
| NFL winner, log loss | 70 | 0.6080 | 0.5838 | 0.5900 |
| NBA margin, average miss | 158 | 12.00 | 11.70 | 11.79 |
| NBA total, average miss | 160 | 13.55 | 13.02 | 13.11 |
| NFL margin, average miss | 69 | 9.24 | 8.97 | 8.96 |

- Pinnacle was closer everywhere, though no single gap clears t 2.
- The best model weight once Pinnacle is known is about zero: NBA winner +0.17 (se 0.43), NBA margin 0.00 (se 0.37), NBA total 0.00 (se 0.25), NFL winner -0.04 (se 0.59), NFL margin -0.06 (se 0.41).
- When model and Pinnacle were 10 or more points apart on the winner, results did not favor the model (NBA 37 games, t 0.1; NFL 23, t 0.4).
- A blend would make the shown forecast more accurate. It would not find bets: it pulls the forecast to the market.
