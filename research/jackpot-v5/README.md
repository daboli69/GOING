# Fanatics NBA Jackpot: ten studies, one change (January 1, 2027)

Goal: the chance that at least one of five +2000 entries wins. Ten agents worked apart on Dec 10 to 27 (17 nights, Fanatics and six other books every 20 minutes, twelve stats).
Nov 28 to Dec 9 and Dec 28 to 31 (12 nights with three or more games) were kept from them. Judge: closing prices, and an entry with a player who sat is lost.
About 250 versions in all. The scripts here are a record; they read price data that is not in this repository.

## What did not hold up
| Idea | On the nights it was built on | Kept-aside nights |
|---|---|---|
| Combined stats, steals, blocks, double-doubles | no gain | not used |
| Novig, Pinnacle and the other books in each leg's chance | +0.4 to +0.9 points | +0.3 (error 0.6) |
| Chances for unpriced lines from a player's other lines | +1.0 | +0.6 (0.7) and -3.0 (0.6), two versions |
| Player model from box scores | none | not used |
| Falling cutoffs, holding more entries, betting later, skipping early games | within noise | +1.7 (1.1), +2.4 (1.7), but not once prices are checked two minutes later |
| Five entries chosen together every night | +1.3 to +2.8 | +1.4 (0.7) as built; my own version with a limit on large gaps: -1.0 (1.5) |

My combined version was the main question of the kept-aside test and it failed. The unlimited version passed, which pointed at the cause.

## The cause
Nearly all of the gain came from legs Fanatics had far too long. Of legs with chance x price of 1.25 or more, 26 of 36 won (72%); prices said 36%, GOING said 51%, closing prices 51%.
They come from news that the other markets have and Fanatics does not yet. On nights without one, choosing the entries together adds nothing.

## The rule (`site/nba-jackpot-set.mjs`)
When a leg with a Kalshi or DraftKings price has chance x price of 1.15 or more, build all entries that are left together (exact chance of at least one winner; repeats and opposite
sides allowed). Use them, at once, if that adds 4 points or more to the night. Otherwise nothing changes. Prices had to stand for two minutes.

| All players | Before | With the rule | Gain (error) |
|---|---|---|---|
| Agents' nights (15) | 20.8% | 22.8% | +2.0 (1.1) |
| Kept-aside nights (12) | 19.2% | 22.1% | +2.9 (1.7) |
| All 27 | 20.1% | 22.5% | +2.4 (1.0) |

It acted on 8 of 27 nights and was better on 7. For players with 28+ minutes: +1.1 (1.0), 5 of 6 better. Winning nights: 6 against 5, which says nothing.
**This rule was made after seeing both groups of nights, so the kept-aside rows are not a clean test.** A 2-point gate was tried too: +1.8 (1.3). The size is a guess; the direction rests on the 36 legs.

Risks: one player carries most of the entries. Fanatics' house rules let it void a clear pricing mistake. Nothing found in its public pages bars opposite sides on separate entries, but the promo's own terms were not available.

## Records
The frozen v4 test (`?freeze=1`) never uses this. Discord entries sent under the rule are saved as `together` and are not in the strong-entry record (5.5%), so on such nights that record gets no entry.

## Same-player pairs (hand check only)
Points and threes of one player, both Over, hit together about 1.46 times as often as separate legs near even money (2020 to 2026, and December). Worth it when the combined decimal price is at least 0.71 of the two multiplied.
