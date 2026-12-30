# Agent B: the shape of the ticket and of the set of five

"Chance" below = Kalshi's tight middle at tip where there is one, otherwise mostly Fanatics' own price, times the chance that nobody sits.
Real Fanatics prices exist for 5 nights (Dec 16-20), so ticket wins say almost nothing. About 75 designs and settings were tried.

## Today against the new method (5 real nights, 25 entries each)
| Step added | legs | per entry | at least 1 of 5 |
|---|---|---|---|
| Today (+2200 aim, coarse steps, price + projection) | 4.6 | 2.8% | 13.4% |
| Aim at exactly 21.0, fine steps | 4.4 | 3.2% | 15.0% |
| Trust only a tight Kalshi middle, not DraftKings | 4.0 | 3.5% | 16.5% |
| Avoid players likely to sit | 3.6 | 3.9% | 18.1% |
| Own search, tickets chosen as a set (FROZEN) | 3.5 | 4.0% | 18.5% |
New was higher on each of the 5 nights. Results: new 2 of 25 won, 2 lost to a player sitting; today 1 of 25, 7 lost to sitting.
Choosing and judging share the Kalshi source. Other judges, new against today per entry: Fanatics' price only 3.2 / 2.3; DraftKings trusted
half 4.3 / 3.2; same 5.3% sitting for everyone 3.7 / 2.8. ONLY lib.py's own measure, which ignores sitting and believes DraftKings, prefers today (5.2 / 5.6).

## What raises the chance
1. Aim at 21.0. Aiming at 22 costs 5% of the chance, 23 about 9%, 25 about 17%.
2. Kalshi's tight middle is the truth to measure against. Where it differs from Fanatics, the whole gap shows up in results and at tip (gap over .2 logit:
   +4.5 points expected, +4.5 seen). DraftKings adds nothing: weight .16 (error .28) beside Fanatics' price, and -.12 (error .14) beside Kalshi over 32 nights.
   DraftKings-only "bargains" said 57.7% and hit 54.2%; Fanatics' price said 51.6%.
3. Sitting. Kalshi lists nothing for a player, or his Fanatics prices are over 2 hours old: 23 of 52 sat (44%). Everyone else: 26 of 1,080 (2.4%).
   At 2.4% a leg, 3 legs lose 7% of the chance, 6 legs 14%.
4. The set of five. Sharing one 45% leg in all five lowers the night from 17.3% to 15.7%; two shared legs, 12.6%. My search shares a leg only if it pays.
   On real nights that is worth only 0-2% over five sets of different players. In simulated nights with Unders at every line, 9% (tickets that cannot lose together).

## What makes little or no difference
- 3, 4 or 5 legs: exact best tickets are within about 3% of each other. 6 legs: about 4-8% worse, and impossible on small slates.
- Stat: leaving any one stat out changes the night by under 3%. Over/under lines only, or milestones only: also within 3%.
- League-wide nights: players of other games move together .0005 (113,604 player games, 1,079 nights). Spreading over games or mixing Overs and Unders gains nothing for that reason.
- Teammates and opponents: -.03 to +.05. Slate size: 3-game nights about 10-12% lower per entry than nights of 9+ games in simulation.

## Fanatics' margin (against the outside chance, all legs whose player played)
| decimal | 1.0-1.2 | 1.2-1.5 | 1.5-1.7 | 1.7-1.9 | 1.9-2.5 | 2.5-3 | 3-4 | 4-5 | 5-7 | 7+ |
|---|---|---|---|---|---|---|---|---|---|---|
| margin | 4-5% | 4% | 4% | 8% | 6-7% | 12% | 16% | 24% | 28% | 36-43% |
Per unit of price the cheapest are 1.9-2.5, then 1.5-1.7. Under 1.2 is the dearest way to reach 21; above 4 is bad too.
Milestones 6.6%, over/under Overs 6.1%, Unders 7.6%. Rebounds 5%, Points 7%, Assists 8%, Threes 8%. Legs without an outside price: use Fanatics' own.

## Price moves and timing
- A leg moves about 3% in an hour, 6% in four. Ticket of 4 at 21.0: 57% still at 21 an hour later; at 22.0: 86%; at 23.0: 96%.
  Legs where Kalshi is much higher lose about 2% of price each by tip. So build at 21 and bet at once; do not build in a cushion.
- Early or late could not be settled: outside prices from 4 hours earlier are not in the file, and a board at each tip looks better (4.5%) only because
  stale prices of players who then sat look cheap (10 of 25 tickets died).

## Traps for whoever grades this
- model_*, proj_min, base_*, rest and regulars_out are EMPTY for every player who sat (0 of 514 with a projection sat, 30 of 53 without). Any method that uses them,
  today's included, is told part of the answer. pick.py does not touch them.
- Same player, two stats: Points and Threes together hit 1.49 times as often as their prices multiplied, Points and Rebounds 1.23 times. Multiplied prices make such
  tickets look superb, but a sportsbook normally reprices them, and these files cannot show the slip's true price. I use one leg a game. Different players of
  one game would add 2-3% if the slip still multiplies prices.

## Frozen in pick.py
Tight Kalshi: 87% Kalshi, 13% Fanatics. Otherwise 80% Fanatics, 20% other book. Sitting 2.5%, or 40% under the rule above. Prices 1.2 to 8, one leg a game, 3-5 legs, 21.0.
Legs that look more than 10% better than fair are dropped as errors. One- and two-game nights allow several legs a game. Neighbouring settings give the same answer within 3%.
All of it was fitted on the same 5 real nights; the Kalshi finding also holds on 24 nights with DraftKings as the book (541 legs: 306 hit, 295 expected; 7 tickets, 5.5 expected).

## Expect on unseen nights
3.5-4% per entry and 16-18% per night, about one night in six, against 2.8% and 13% today. Over five nights: about 1 winner in 25 entries; zero is quite possible (about 4 in 10).

## The page should
Aim at 21.0 on the slip's real price; show the price and ask for a swap if it fell below. Stop counting DraftKings gaps as value. Leave out players without a Kalshi market
or with old Fanatics prices. Show the chance with sitting included. Say "about 4%", not more. Recheck scratches just before betting.
