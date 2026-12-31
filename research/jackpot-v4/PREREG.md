# Fanatics NBA Jackpot, fourth version (December 30, 2026)

Question: what gives five $5 entries (3 or more NBA props, +2000 or longer) the best chance that one wins?

Three agents worked apart on Nov 13 to Dec 20: A on the legs, B on the shape of the ticket and the set of five, C from scratch, working back from
winning tickets. About 230 variants in all, plus C's placebo runs. Their notes and frozen pickers are in `agent-a`, `agent-b`, `agent-c`.
Dec 21 to 29 (8 nights with real Fanatics prices, 40 entries per method) was kept from them.

## What they agreed on
- Ask for +2000, not +2200: worth about a tenth of the chance.
- A player who sits is the largest avoidable loss. Signs known before betting: no tight Kalshi market for him, an old Fanatics price, played
  yesterday, missed his team's last game.
- Three to five legs priced -400 to +400. Fanatics' long shots cost far more margin.
- Kalshi's middle price is the one to believe; DraftKings adds little beside Fanatics' own price.
- GOING's projection and the prop leans together add a little to the price. Requiring a lean lowers the chance.
- No help: stars, matchups, night-long themes, teammates together, sharing a leg between entries.

## Two corrections made while judging
1. The shared table had no projection for players who sat, so any method using projections avoided them unfairly. Filled with each player's last
   projection (`prep2.py`).
2. The table's copy of the current method lost 14 of 40 entries to players who sat. The real page, which drops injury tags and prices over 90 minutes old, lost
   1 of 54. So the comparison was run again with the page's 90-minute rule, and once more with every sitter removed (`judge2.py`, `judge3.py`).

## Kept-aside nights, with the 90-minute rule (chance from closing prices; an entry with a sitter counts as 0)
| Method | Chance per entry | At least one of five | Entries won of 40 |
|---|---|---|---|
| Before (+2200) | 3.7% | 17.1% | 1 |
| Before, at +2000 | 4.0% | 18.5% | 2 |
| Agent A / B / C | 4.5 / 4.3 / 4.6% | 20.7 / 19.8 / 20.8% | 1 / 3 / 3 |
| Combined (used now) | 4.6% | 21.1% | 5 |

With every sitter removed the same rows are 4.2% (19.1%), 4.7% (21.3%) and 4.7% (21.6%): then nearly all of the gain is the +2000 target.
The combined method states 4.5% where closing prices say 4.6%. Its legs hit 1.14 times what closing prices said (before: 0.89), on few nights that share many legs.
The 8 nights were looked at three times (three pickers, the 90-minute rule, the combination), so the combination has no untouched test. The running test is that test.

## Used now (`site/nba-jackpot-picks.mjs`)
- Leg: 87% Kalshi's middle and 13% Fanatics' price in log odds; without Kalshi, 80% Fanatics and 20% the other book. Then 18.4% toward the projection and
  .708 x the prop lean. Times the chance he plays: the existing rate by hours to tip and back-to-back, odds x4 if he missed the last game, at least 15% if Kalshi lists others but not him.
- Ticket: the likeliest 3 to 6 legs, one a game, -400 to +400, at +2000 or longer. Exact search. No player in two entries. With too few games, legs may share a game and aim for +2200.
- Every picked leg is looked up at Fanatics when the page opens, and replaced if it is gone.
- The form and matchup screen no longer removes legs (it hid about two thirds of the Fanatics board and never predicted hits). Hard checks stay: injury tag, current price, game not started, 5 games logged.

## Running test (starts December 30, 2026)
The last capture before the first tip is graded, beside five entries built from the prices alone. After 30 nights: better if the closing value is above zero with its whole 95% range
and the legs hit at least 95% as often as the price said; worse if the range is below zero or they hit under 85%. Rules above stay as they are until then.
Honest expectation: about 4 to 4.6% an entry and one night in five or six. Ten nights in a row without a winner happens about one time in ten.

## Early or late (`timing.py`, 13 nights with real Fanatics prices, Dec 16 to 29)
The same picker (Fanatics' price, projection and lean) on Fanatics' prices 4 hours before, 1 hour before and at the reading time, an hour before the first tip. Players who sat are left out here.

| Prices from | Chance by closing prices | Still +2000 at the reading time |
|---|---|---|
| 4 hours earlier | 4.4% | 20% |
| 1 hour earlier | 4.1% | 52% |
| An hour before the first tip | 4.0% | all |

Early was higher on 10 of 13 nights (+0.4, standard error 0.15), much of it from Dec 21. Players sit more often after an early bet: about 2.5% against 1.0% each
(back-to-back 7.3% against about 2.8%), so roughly 9% of early entries are lost against 3 to 4%. After that: 4.0% early, 3.8% late, which is within noise. No prices from the morning were tested.
The page therefore labels each entry: late when a leg's player played yesterday, missed his last game or has no Kalshi market, early otherwise. This does not change which entries are picked.

## Second audit, December 30 (four methods, one test on 21 held-back nights)
Prices only, players and projections, a learned model, and how legs are combined: about 340 variants in all. Each method was frozen, then run once on nights nobody had used. The picking rules did not change.

| Method | Closing chance per entry, 7 nights of real Fanatics prices | At least one of five |
|---|---|---|
| In use | 4.8% | 22.0% |
| Prices only | 4.5% | 20.6% |
| Players and projections | 4.8% | 21.9% |
| Learned model (froze the rule in use, finer search) | 5.0% | 22.6% |
| Combining legs (finer search) | 4.9% | 22.1% |

No gain over the rule in use passes two standard errors on the whole boards. With every sitter left out, all but the first are within 0.1.

- **No help once the price is known:** prop type, Over or Under, totals, spreads, defense ranks, form, minutes trend, rest, line moves, night themes, teammates.
- **GOING's projection** is right on average (within 0.4%) but its chance curve for points is too low on Overs at its own line (says 50.0%, was 53.5% over eight seasons; about 1 point this season). Correcting it moved no Jackpot leg enough to matter.
- **Betting time:** 2 to 5 hours ahead was within noise of one hour ahead.
- **Same player, points and threes on the same side** hit together 1.4 to 1.5 times as often as separate legs would (held-back nights 1.42 and 1.44, se .03). Points and rebounds 1.09 to 1.15. It helps only if Fanatics' same-game price takes back less than about 30%. No same-game slip prices are recorded, so it is not used.
- **Flaw in the shared data:** projected minutes and leans are blank for players who sat, so sitter counts are flattering for every method alike.

## Dec 30, 8:30 AM ET: display change, same picking rules
The user asked that every suggested entry pay +2000. The page now shows an entry only when each leg has a current Fanatics price and together they pay +2000 or longer, and rebuilds entries when a price moves. A leg Fanatics does not answer for is left out (before, its saved price was kept). Same-game fallback entries on tiny slates are no longer suggested, so such a night has no entries to grade. How a leg's chance is set and how an entry is chosen did not change, and no night had been graded yet.

## Dec 30, later: Stars, Regulars, Everyone (a choice on the page)
The user prefers star players at alternate lines, picked with King-style signals, over low-minute players. The page now opens on Stars. **The frozen test is unchanged: the saved entries always use Everyone.** Five Stars entries are saved beside them and graded for information only (no verdict rule).

Stars: top two on a team by projected points + 1.5 x assists, or 24+ projected points; 28+ projected minutes; Overs only; legs whose prop lean points up first, then other stars, then regulars if five entries are not filled. Regulars: 28+ projected minutes.

`stars.py`, 37 nights already used in the earlier audits (26 with estimated prices, 11 real), chance that one of five hits by closing prices:

| | All 37 | 11 with real prices | Difference from Everyone |
|---|---|---|---|
| Everyone | 17.9% | 21.6% | |
| Regulars | 15.5 to 18.2% | 18.6 to 19.1% | -2.4 to +0.4 |
| Stars | 16.6 to 17.0% | 17.0 to 17.5% | -0.9 to -1.3 (0.6) |

The ranges come from players who sat: their projected minutes are blank in the saved data, so the low end counts them as regulars. Eleven other versions were tried first: stars with no signal rule cost about 3, only lines at or below his main line cost 5.5.

## Dec 30: does the +EV list help the Jackpot? (Kalshi, Novig, Pinnacle)
Data: stored minute-by-minute prices for 197 NBA games, Nov 28 to Dec 27; 23 nights with enough games. Judged by closing prices at Kalshi and Novig. Scripts: `ev-board.mjs`, `ev-prep.py`, `ev-sharpness.py`, `ev-plans.py`. About 25 versions tried.

- **Per leg:** Novig is as accurate as Kalshi (log loss -0.2 per 1,000, t -1.4, 18,299 lines) and covers 68 to 76% of points, rebounds and assists Unders where Kalshi covers 18 to 51%. Pinnacle, DraftKings and FanDuel are each a little worse than Kalshi, and mixing them in did not help.
- **In entries, at a fixed time:** filling with Novig, averaging Kalshi and Novig, the +EV list's own fair chance, and a bonus for Strong +EV legs all came out within 0.5 of the page's way (chance of a winner among five). Over ten different hours, averaging was 0.3 lower (se 0.2). Not used.
- **Strong +EV legs the Jackpot can use** are rare: about three a night and mostly gone by the next hourly check. They won 32 of 53 where the price needed 26.
- **Timing did help.** Taking an entry the first hour its stated chance passes a cutoff, and the rest an hour before the first game:

| Cutoff | Chance of a winner among five | Gain (se) | Entries taken early |
|---|---|---|---|
| All at one hour before | 20.3% | | 0% |
| 4.7% | 21.7% | +1.5 (0.9) | 83% |
| 5.2% | 23.1% | +2.9 (1.2) | 48% |
| 5.7% | 22.7% | +2.5 (0.9) | 25% |
| 6.2% | 21.8% | +1.5 (0.7) | 15% |

Actual wins did not differ (10 to 13 entries each), which 23 nights cannot settle. The page uses 5.5%. How entries are picked did not change, so the frozen test goes on.

### Strong entries sent to Discord (written Dec 30, before the first one)
`scripts/jackpot-alert.mjs`: Wednesdays and Fridays, stated chance 5.5% or more on two checks in a row, players at 28+ projected minutes tried first, then everyone. Kept apart from the frozen test and judged after 60 graded entries: wins against the stated chance.

The 28-minute rule was checked with the timing plan on the same 23 nights (`plr`, one more version): entries taken at 5.2% closed at 5.5% (21 of them, 12 nights) and at 5.7% closed at 6.4% (15, 11 nights). Chance of a winner among five: 16.9% with all at one hour before, 18.4% and 18.1% with early entries (gains 1.5 and 1.2, se 0.7). Taking only such players costs about 3 to 5 against everyone, which is why everyone is tried when no such entry is strong.

### Dec 31, 3 AM ET: when tickets are sent (before the first strong entry; none came up on Dec 30)
Night one, Dec 30: five Stars tickets sent at 6:06 PM ET, none won, 6 of 16 legs hit where 6.1 were expected, two tickets one leg short, nobody sat. The best entry in the loop's log was 4.3 to 4.6% all day.

Two faults. No alert ran from 5:08 to 6:05 PM: GitHub does not start a follow-up run after a deploy made with the keeper's own token. And in the last hour strong entries were not looked for at all. In that gap Jamal Shead's 8+ assists stayed at +165 at Fanatics (about 38%) while Kalshi went from about 33% to 53% and then 62%; the page had an entry with him at 5.4% at 6:01. He had 10. That entry lost on another leg.

Changed: the keeper starts the alerts when none is running. Strong entries are looked for until ten minutes before the later games. One of the usual tickets is held until 35 minutes before those games, so there is still one to use on late news. Holding one back is a judgment, not a tested gain. The 5.5% rule, how legs get their chance, how tickets are built and the frozen test are the same.

Later on Dec 31, the user's choice: the usual Discord tickets are built from Regulars (28+ projected minutes, Overs and Unders) instead of Stars, from Jan 1. The page still opens on Stars, and the frozen test still uses Everyone.
