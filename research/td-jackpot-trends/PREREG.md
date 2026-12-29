# Fanatics TD Jackpot: when to bet, and which spots help. Rules

Written 2026-12-29 before any result was read. Question from the user: is it better to bet early in the week for value, given injury risk, or on Sunday? Any other trends?

The contest: three anytime touchdown scorers, combined +1000 or longer, winners share a pool.

## Test 1: when to bet
Data: every Fanatics, DraftKings and Kalshi anytime touchdown price for 63 games, Nov 27 to Dec 27, minute by minute from a week before kickoff, with results.
- Checkpoints, all before kickoff: 5 days, 4 days, 3 days, 2 days, 1 day, 6 hours, 3 hours, 90 minutes, 30 minutes, 5 minutes. A price counts when it is posted and not suspended at that moment.
- **Value (main number):** what the checkpoint price pays times the fair chance at kickoff (Kalshi's middle price in the last 10 minutes, width 6 cents or less). Players who played only. Compared with the same players' price at 90 minutes. Errors by game.
- **Results (second):** what the price pays times whether he scored, same pairs.
- **Sitting out:** share of players with a price at that checkpoint who did not play.
- **Together:** the chance a three-leg +1000 ticket counts = everyone plays x all score. At a given moment a leg priced at decimal D with value V has chance V / D, so a ticket at 11.0 has chance V^3 / 11 x (plays)^3.
- Better means at least 2.4 standard errors on the value difference, and the ticket chance moving the same way.
- Split by price: under +150, +150 to +300, over +300. Split by kind of move: teammates or the player himself on the injury report, if there are 200 or more.

## Test 2: which spots score more. Nine seasons, no prop prices
Regular seasons 2018 to 2026, players with 4 or more earlier games this season and 3 or more touches or targets a game. Expected chance: a logistic fit on his touchdowns, carries, targets a game so far and position, on 2018 to 2023. Found on 2018 to 2023, checked on 2024 to 2026.
Spots: favorite or underdog by 3 or more and 7 or more; close game; total 47 or more, 41 or less; implied team points 26 or more, 24 to 26, 20 or less; home; dome; wind 15 or more; cold; short week; extra rest; division; day (Thursday, Sunday early, late, night, Monday); December and later; opponent allowed many or few touchdowns so far; teammate back, receiver or tight end out; his own touches rising or falling; back from an absence; scored last game, scored in none of the last three.
Holds up: passes Benjamini-Hochberg at 5% in the older period, same sign and 2.4 standard errors in the newer one.

## Test 3: does the price already include it?
Same spots against the last pregame Fanatics, DraftKings and Kalshi price this season. Scored minus a logistic fit on price, by provider, errors by game. Same sign in both halves and 2.4 standard errors.

Only a trend that passes Tests 2 and 3, or Test 1, may change how tickets are built.
