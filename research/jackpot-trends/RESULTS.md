# What makes a +2000 NBA ticket hit more often, besides its price? Results

Run 2026-12-29 under `PREREG.md`. Scripts `feat.py`, `t1.py`, `t2.py`, `t3.py`, `t4.py` read local data files that are not in this repository.

**No trend passed both tests.** Some spots change how often Overs win by a lot, but the prices already include them. What did separate good entries from bad ones is the chance that a leg is voided.

## Test 1: nine seasons, 2018-19 to Dec 27, 2026 (1.19 million player lines, 1,195 days)
Overs won minus expected, per 100, against lines set from the player's own average.

| Spot | 2018-24 | 2024-now | Holds up |
|---|---|---|---|
| Star teammate out | +5.0 | +3.8 | yes |
| Two or more regulars out | +5.0 | +4.5 | yes |
| Teammate newly out | +3.7 | +3.6 | yes |
| Minutes rising | +4.5 | +4.5 | yes |
| Minutes falling | -4.8 | -4.5 | yes |
| Back from an absence | -7.4 | -6.6 | yes |
| Nobody out | -3.2 | -3.9 | yes |
| Opponent's center out, rebounds only | +1.1 | +1.5 | yes |
| Underdog by 7.5 or more, points only | +1.9 | +1.2 | yes |
| Total 5+ above normal | +0.5 | +0.6 | no |
| Opponent on a back-to-back | +0.8 | +0.4 | no |
| Home | +0.8 | +0.3 | no |
| Wednesday / Friday | +0.2 / -0.3 | -0.2 / 0.0 | no |
| Own back-to-back | -0.1 | +0.4 | no |

## Test 2: against prices, Nov 13 to Dec 27 (109,329 legs)
None of the 37 trends beat its price. Overs, per 100, first half / second half:
Wednesday or Friday -0.9 / -1.7 (t -1.8 together). Spread 10+ +0.9 / -1.5. Total high +0.3 / -1.5. Own back-to-back +0.8 / -0.8. Two or more regulars out +0.9 / +0.2. Star teammate out -0.8 / +0.7. Minutes rising +0.1 / -1.5. Sunday had the largest gap (+2.0, t 2.2) and is under the bar.

Real Fanatics prices, Dec 16 to 27 (34,254 legs, 95 games) agree: Wednesday or Friday Overs -0.9 (t -0.8), no trend holds. Tuesday and Thursday rest on three games each.

The blowout and back-to-back weights in the Jackpot model were fit on November 13 to 30 and passed on December 1 to 15. They did not repeat in this wider test. The weights stay, because the forward test is frozen. The page no longer presents them as advantages.

## Test 3: tickets
Nine seasons, at chances from the player's average (4.2% fair). Overs with a star teammate out won 7.2%, two or more regulars out 7.0%, minutes rising 6.7%, all Overs 4.4%, Wednesdays 4.2%, Fridays 4.3%. That is the size of the effect **before** the price moves. At real prices no filter had a steady result: 37 nights are too few, and Wednesdays and Fridays had five nights each, below the 12 needed to report. "Slate of 9 or more, Unders" was low (15 nights, t -3.3), but the same legs one by one showed nothing (-0.03), so it is read as chance.

## Voids
Share of players with posted props whose legs were all voided, 4,395 player-games. A void disqualifies the entry.

| Spot | All | Prop still posted in the last hour |
|---|---|---|
| Second night of a back-to-back | 10.3% vs 3.2% (t 4.4) | 2.1% vs 1.2% |
| Third game in four nights | 7.5% vs 3.4% (t 3.1) | 2.3% vs 1.0% |
| Underdog by 7.5 or more | 6.7% vs 3.7% (t 2.4) | 1.5% vs 1.3% |
| Three or more days of rest | 2.2% vs 4.5% (t -2.4) | 0.2% vs 1.4% |
| Wednesday or Friday | 3.9% vs 4.5% | 1.5% vs 1.2% |

Three back-to-back legs have about a 28% chance of at least one void, against 9% for three others, if voids are independent. In the last hour that is about 6% against 3.5%.

Trends about missing teammates are left out of this table: a player who sits is one of his own team's missing regulars, so the comparison is circular.

## Not in the rules, exploratory
- **Timing.** In games with a teammate newly out, Overs beat their first posted price by 2.1 per 100 (t 2.3) and their last by 1.0 (t 1.2). About half of the gain is gone by the tip. This uses hindsight: at the first price nobody knew who would sit.
- **Sharing the pool.** Over nights and Under nights run opposite (correlation -0.33 over nine seasons). If 80% to 90% of entries are Overs, a winning Under ticket would share the pool with fewer winners (1.1 to 1.4 times the share). The crowd's share of Overs is an assumption; Fanatics does not publish it.

## Limits
Missing teammates come from box scores, so they include players ruled out after some prices were read. Nine-season lines are made from averages, not real sportsbook lines. Prices cover one and a half months.

## 2026-12-29: used in the ticket builder
The user asked to build tickets with these findings, so the Jackpot forward test restarted on this date. The December 24 to 28 run ended at 3 graded nights, 0 winning nights (0.59 expected), 34 of 67 legs.

Changes: the spread, total and back-to-back price signals were removed. Each leg's chance is multiplied by the chance that he plays. Unders win near-ties (within 2%).

Chance a posted player sits, by time to tip (`v1.py`, 3,130 to 3,907 player-games):

| Hours to tip | Back-to-back | Others |
|---|---|---|
| 0.4 | 1.3% | 0.3% |
| 0.75 | 1.8% | 0.7% |
| 1.5 | 4.5% | 1.5% |
| 3 | 6.2% | 2.3% |
| 5 | 7.3% | 2.5% |
| 8 | 12.8% | 3.1% |

"Others" is every other spot together, third games in four nights included.
