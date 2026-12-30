# Agent A: the legs
**Short answer.** The biggest fixable loss is players who sit, then asking for a longer price than needed. A better leg chance
fixes the stated number and helps little beyond that. By closing prices and sit rates, a ticket on Dec 16-20 goes from about 3.0% to 4.5%,
a night with at least one hit from about 14% to 21%. Actual wins cannot confirm it: my final method won 0 of 25 there (today's: 1 of 25).

## A leak in the data (affects every result using our projection)
Projection, lean and rest columns are empty for EVERY player who sat. 'today' in lib.py therefore dodged them by accident: 0 of 110
tickets before Dec 10 had a sitter; with projections filled from the last earlier game it is 20 of 110. The old number was flattered.
How pick.py treats missing values: projection = his last earlier one (table in hist.json, to Dec 20), lean = 0, and if there is none,
no pull at all. "Missing" is never a signal. If the file arrives already filled, that is used; tickets came out identical both ways.

## What raises the chance
1. Avoid likely sitters, using only what is known an hour before the first tip (players sat / players):
   - No tight Kalshi quote on any of his listed legs: 14 of 28 on Dec 16-20, 6 of 19 on Dec 10-15. Others: 16 of 539 and 13 of 546.
   - His newest Fanatics price older than 90 minutes: 7 of 8.
   - Neither sign, played all of his team's last 10: 1.2-1.5% sat; otherwise 3.6-4.2%. Same direction before Dec 10 (3.1% v 6.6%).
   Tickets with a sitter in resampled Dec 16-20 boards: 27% before, 8-10% after. The price-only search is DRAWN to these players,
   because an old price looks like a bargain.
2. Aim at 21, not 23 decimal: about +8-9% relative, on every group of nights.
3. Pull the price 20% toward the projection WITH leans (today: 18%, without). Leg log loss improves in all three later test splits
   (0.0010, 0.0014, 0.0007; the last, real prices, is +/-0.0012). On tickets the gain is too small to see.

## Questions asked
- Leans beside the price: a small real gain with the projection (z about 3 over all nights), almost nothing alone (z 1.0). On real
  Fanatics prices alone z is 0.9-1.4. Do not require a leaning player: ticket chance falls (4.5% to 4.1%). Use as a small nudge.
  "Lean must agree" had no sitters at all only because of the leak above. lean_pra adds nothing clear.
- Fanatics disagreeing with the others: not a trap once likely sitters are out, but about a third of the gap is false.
  Where the others said 57.4% and Fanatics 52.2%, closing prices said 55.5%, and played legs won 53% (167 legs).
- One curve per player: strong before Dec 16 (z 6), but those prices come from one noisy book. Nothing on real Fanatics prices
  (z -0.2). Weight cut from 35% to 15% AFTER seeing the real nights.
- Movement, Kalshi midpoint, side, stat, long/short lines, milestone or over/under: nothing clear beside the price.
- Overstatement from choosing (real nights, best 6 legs, price only, log odds above closing): .11 with ~200 legs searched, .14 with ~500,
  .15 with ~1,050, .21 with ~2,100. With my chance: .02-.06. On tickets, today's method says 5.9% where 3.0% is right; mine says 4.8%, 4.5%.

## Did not help
Capping the edge, 4-leg maximum, legs up to 5-1 or longer or shorter, needing both other books, bigger pull to Fanatics' price.

## Variants: about 70
15 leg-chance models, about 17 single signals, about 38 ticket settings. No choice was made on tickets won.
The sitter and target effects are large and repeat across groups of nights; the model and ladder weights are not that certain.

## Frozen in pick.py
Ladder 15%, projection with lean 20%, Fanatics' own price 15%; sit chance 1.3% / 4.2% / 40% no Kalshi quote / 75% old price;
target 21.001; same search, one leg a game, no player twice. If over 40% of players lack a Kalshi quote, that sign is switched off.
Slowest night 0.9 seconds.

## Expect on unseen nights
About 4-4.5% a ticket, about 1 in 5 nights with a hit, 8-15% of tickets with a sitter. Over 5 nights, zero wins is quite possible (~1 in 3).
Weak points: the 4.5% uses sit rates measured on those same nights; closing prices give no credit for anything the market missed;
only 5 nights of real Fanatics prices; the "played last 10" table stops at Dec 20. In resampled real boards legs that played hit
only 88-92% of what closing prices said (few nights, so noisy), which would make tickets worse than stated.

## The page
- Drop or strongly mark down any player with no tight Kalshi quote or a price over 90 minutes old. Use the injury report if available.
- Check again before entering: a ticket with a player ruled out is dead. Later entry, once line-ups are known, should help; not tested here.
- Aim just above 21 (leave a sliver for price moves), show the chance including sitting, and stop showing the price-only product.
- Show leans as information, not as a requirement.
