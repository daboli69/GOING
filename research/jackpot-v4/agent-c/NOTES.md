# Agent C: from scratch, working backwards
36 nights, Nov 13 - Dec 20 (5 with real Fanatics prices). 6.3 million random +2000 to +2900 tickets, graded after the fact.

## A leak that flatters any method using our projection
Every player who sat (5,382 legs) has NO projection, lean or rest in legs.csv; so do only 5% of the legs on men who played.
So "projection above price" quietly skips the players who sat. Today's method shows 7 lost entries to sits in 155; the
price-only one shows 26. With each missing player's last known projection filled in, today's method loses 23 of 155. On the live page a doubtful player does have a projection. pick.py fills the gap
from a frozen table. Compare other pickers' sit counts with this in mind.

## What raises the chance
1. Not losing to a sit. 17% of random tickets with 3-5 legs die this way. Two facts known beforehand move the risk:
   - none 2.9% a player; team played yesterday 11%; missed his team's last game 16%; both 22%. Same direction in both halves.
   - pricing that in lifts a price-only ticket from 3.15% to 3.34% (estimated nights) and 4.23% to 4.46% (real).
   - on the final picker, adding "missed last game" to "played yesterday" cut entries lost to sits from 35 to 27 of 179.
2. Asking for 21.0, not 23. Worth about 9% of the chance (4.17% -> 4.58%; real 4.90% -> 5.32%).
3. Projection gap (0.26) plus prop lean (0.94) as a small correction to the price. Gain in log loss over price on nights
   not used to fit: +19.1; 25 placebos with redrawn results gave -5.1 to +2.1. Each alone is much weaker.
   Legs the correction raises by 3 points or more: price 49.4%, corrected 53.8%, hit 51.7% (real nights 52.2 / 56.6 / 55.6).
   The direction is right, the size too big once you pick the best ones, so I use 3/4 of it.
4. Shopping Fanatics' price against Kalshi/DraftKings. Legs at 1.00-1.05 of fair value still stood at 1.007 at tip
   (248 legs). Above 1.05: 1.14 at tip but paid 0.94 (71 legs, 49 players), too few to say.
5. Few legs. 3 legs beat 4 and 5 once sits count (+3.6%, -1.4%, -2.7% against average). The search mostly takes 3-4 legs.
   Fanatics' long shots are dear: margin 28% at chance 10-20% and 58% under 5%, against about 6% at chance 60-90%, 10% at 30-40%.
   So two safe legs plus a long shot is a poor way to reach 21. The gap in results between shapes was within noise.

## What does not help (winners against ordinary tickets at the same price)
- Themes across a night: all Overs 1.03, all Unders 0.95, one stat 0.99, all within what placebos give. In 92,000 box-score
  rows since 2019-20, legs in different games on one night are independent: every one of 36 pairs is 0.998 to 1.001.
- Several leans on one player (1.05), high-minutes stars (0.99) or role players (1.04): inside or near placebo range.
- Late games looked good (1.13). The best of 38 looks, and as a leg feature it gave no reliable gain. Not used.
- A learned score for the whole ticket: top tenth 1.12 on later nights; placebos reached 1.12. No more than its legs.
- Teammates: assists with a teammate's points or threes 1.08 in box scores (1.09 with 2+ regulars out), but 0.97 on this
  season's priced legs. Points with points 0.97. Opponents within 3%. Any same-game price cut eats this.
- Reusing a leg in two tickets: night chance +0.1 at best. Not used.

## One player's linked stats: large, but only the bet slip can say if it is usable
Overs with a chance of 20-50%, all hitting, against the multiplied price, this season's priced legs (box scores since 2019-20):
points+rebounds 1.23 (1.27), points+assists 1.05 (1.15), points+threes 1.94 (1.86), points+rebounds+assists 1.40 (1.61),
points+rebounds+threes 2.31 (2.28). The book reprices these, and I have no same-game prices, so pick.py never uses them on normal nights.
Break-even: one-player ticket needs only one man to play. Points+rebounds+assists is better than three separate games
if the slip's combined price is at least about 65% of the multiplied price (and still +2000). That is worth checking by hand.

## Frozen in pick.py
Price -> correction x 0.75 -> times chance he plays -> likeliest 3-6 legs at 21.0+, one leg a game, no player twice in a night,
leg decimals 1.25-8. With fewer than 3 games: one leg a player, target 23 (room for a same-game cut; size of cut is a guess).
The held-back file has no history after Dec 20, so "missed last game" works only until his team plays again; then only "played yesterday".
Running the frozen file over the old nights (mostly without that fact) lost 41 of 179 entries to sits, so expect about one in five.

## Expected on unseen nights
Backtest, final picker: 10 of 179 won (6.9 expected by price), 9 of 36 nights; 27 entries lost to a sit. Luck is most of that.
Its own cross-fitted chance: 4.5% a ticket, 20.5% a night, too high because it chose the legs. Played legs hit 40.2%, against
38.8% by price and 41.8% by my chance; without "missed last game", 37.6 / 38.6 / 41.7. On the 5 real nights 1 of 25 won and legs
ran 18% short of price, sits included.
Honest guess: about 4% a ticket, 17-20% of nights with a hit, against roughly 3-3.5% and 15-17% for today's method
once sits are counted. On about a week of nights the results cannot separate the two.

## For the page
- Put sit risk in the chance: injury report first, then played yesterday, then missed last game. Recheck at each tip; swap before placing.
- Aim for 21, not 23, and check the slip still says +2000. Keep to 3-4 legs. State the chance after sits, and shrink it.
- Show nothing about night themes, stacks or stars.

## Variants tried
11 leg models, 6 sit models, 28 ticket builders, 38 looks at winning tickets, 1 ticket score, 2 blends with Fanatics' own chance,
2 final versions: 88. Plus about 220 co-hit pairs and trios, and 41 placebo runs. Only points 1 and 3 above rest on fitted effects.
