# Stat leans: four searches on every stat (written Dec 29, 2026, before any result)

**Question.** The King of the Court work found that a few things before tip (above all, regular teammates out) say who does more than expected. Does that carry to points, rebounds, assists, threes, steals, blocks and combinations, and can it pick
more reliable legs for Player Props, Suggested Parlays and the Fanatics NBA Jackpot? The aim is more legs that hit, not beating a price.

**Bar:** the site's own projection (C1-D) with its home, rest and teammate-out effects, and its hit chances (`data.py`). It already knows teammates out.
**Four searches, built apart** on 2019-20 to 2023-24 with different methods: **A** one situation at a time; **B** a new projection from the player's minutes and rates; **C** machine learning on everything; **D** backwards from legs and tickets: what made safe legs miss, and which legs hit together.
Each hands in a frozen program: `boost` (log multiplier on the projection) for each stat, optional adjustments for safe legs, and up to 8 single leans.
**Together:** each reads the others, checks for leaks, and votes on one combined rule, frozen before the held-back games are opened.

**Held back:** October 2024 to December 28, 2026, graded once.
1. Per stat: log loss of the actual count with the boost against the bar, by night. Pass for a rule: t of 1.65 or more over the six basic stats together after Holm over the five rules; each stat is reported and used only if its own t is 1.65 or more after Holm over the six.
2. Half-point line at the middle of the projection: how often the strongest fifth of plus boosts goes over and of minus boosts goes under, against the bar's chance.
3. Leg picking: every night the five and the ten likeliest safe legs (over or under set at about 75% by the bar, one leg a player), chosen by the rule and by the bar: hit rate, and how often tickets of 3, 5 and 6 from different games win complete. Difference by night, t.
4. Single leans: same direction and one-sided p < .05 after Holm over all handed in.
5. Legs that hit together (D): the lift of each pair on the held-back games.

**Use.** Stats that pass get a lean on the site: a tag with its reason on Player Props, Suggested Parlays and the Jackpot, and a list of tonight's best supported legs. Rules under a running forward test (the Jackpot tickets of Dec 29, the C1-D projection record) are not changed;
a rule that passes 3 runs beside them with its own record. If a stat fails, the page shows nothing for it.

Added before any agent handed in: the leg test's main table is overs in points, rebounds, assists and threes, since books rarely post the near-certain unders on steals and blocks that would otherwise fill the list. The other tables are shown beside it. Grading program: `judge.py`.

## Frozen after round 2, before the held-back games were opened
Votes of A, B and D agree (C still writing; its vote cannot change the majority). **Rule ALL:** boost = 1.15 x average of A and D; D's leg adjustments (`adj_over`, `adj_under`) kept as they are; the game's over/under lean is NOT added (B, D against; A for) but shown beside the player and graded separately.
**Shown as a lean / strong lean** when |boost| reaches: points .12/.21, rebounds .10/.16, assists .14/.23 (projection 1.5+), threes .12/.19 (1.0+), steals .14/.21 (0.7+), blocks .17 and no strong (0.5+), PRA and points+rebounds .11/.19, points+assists .12/.21, rebounds+assists .10/.17. Steals+blocks is left out.
**Eight single leans:** Passer Inherits (A, assists up), Next Scorers (A, points up), Regulars Back (D, PRA down), Usual Minutes Lower (B, PRA down), Getting More Shots (B, points up), Long-Run Steals (B, steals up), Threes Allowed (A, threes up, opponent allows od_fga3 >= .0428), Big Underdog Blocks (A, blocks down). Each against everyone else's level that season.
**Game to player** on held-back games: slope of the leftover (after the boost) on the game lean, for points, assists, threes, rebounds and PRA; Holm over the five.
