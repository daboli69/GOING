# Jackpot players: results (2026-12-16)

Rules and definitions: `PREREG.md`, written before these tests. Scripts: `effects.py` (tests 1 and 2), `vs_price.py`
(tests 3 and 4). Raw material: hoopR/ESPN player box scores 2023-2027 (2027 through 2026-12-15) and GOING's graded
Kalshi Overs (tracker, 2026-11-13 to 12-16).

## Short answer

- GOING's projection is built from minutes, shots, rebounds and assists per minute and make rates (model C1-D).
  Adding **teammates out** improves it for every stat on a season the effects never saw. **Home or away** and
  **rest** add a little.
- Studs, and players meeting the data criteria, **hit exactly as often as their prices said**. That is no edge and
  no cost, so the Jackpot can always show them and prefer them in near-ties.
- Blended with the sharp price, the model **earns a 16% weight and slightly improves predictions on later dates**.
  On its own it is worse than the price. The page therefore ranks legs by the blend and shows the model's own odds
  beside the book's.

## Test 1 and 2: schedule and teammate-out effects (fit 2024-25, tested on 2026)

Change in negative log-likelihood of the exact stat against C1-D (lower is better), 95% interval over game dates.

| Stat | Schedule only | Teammates out only | Both | Pass |
|---|---|---|---|---|
| Points | −0.0008 [−0.0011, −0.0005] | −0.0050 [−0.0081, −0.0027] | −0.0054 [−0.0082, −0.0031] | yes |
| Rebounds | −0.0006 [−0.0010, −0.0002] | −0.0026 [−0.0047, −0.0008] | −0.0028 [−0.0048, −0.0012] | yes |
| Assists | −0.0007 [−0.0014, −0.0000] | −0.0030 [−0.0055, −0.0003] | −0.0031 [−0.0058, −0.0002] | yes |
| Threes | −0.0001 [−0.0005, +0.0002] | −0.0010 [−0.0019, −0.0001] | −0.0012 [−0.0021, −0.0003] | yes (not schedule alone) |

Fitted effects (multipliers on the projected stat, `effects.json`):
- **Teammates out:** per 48 missing teammate minutes, points ×1.14, rebounds ×1.09, assists ×1.06, threes ×1.08.
  Assists also rise ×1.17 per 10 missing teammate assists.
- **Home:** +1% to +3%.
- **Back-to-backs:** no penalty for players who play (×1.01 to ×1.02). The real risk is sitting. Players projected
  for 32+ minutes sat 4.6% of back-to-backs against 3.3% of other games in 2025-26, and 6.2% against 1.0% so far in
  2026-27. Most rests are announced and caught by the injury-tag rule. The page flags back-to-backs on each leg.

Caveat: the research used who actually sat. Before a game, the page knows only the injury report, so late
scratches are missed. This flatters tests 2 and 4 a little.

## Test 3: do criteria or studs beat the price? (Kalshi Overs, hits ÷ fair chance)

| Group | Nov 13-30 | Dec 1-16 |
|---|---|---|
| Meets data criteria vs not | 0.995 vs 0.996 (−0.001 [−0.039, +0.043]) | 1.006 vs 1.005 (+0.001 [−0.044, +0.055]) |
| Studs vs others | 0.995 vs 0.996 (−0.001 [−0.050, +0.049]) | 1.009 vs 1.003 (+0.006 [−0.033, +0.046]) |

Both hit as priced. Preferring them costs nothing in leg accuracy. It can still cost ticket efficiency: a stud's
lines may sit in less efficient price bands. That is why the preference applies only within 2% of the best
ticket's chance.

## Test 4: blend with the price (fit Nov 13-30, scored Dec 1-16, 16,423 legs)

| Model | Weight (price, model) | Blend vs price, log loss | Model alone vs price |
|---|---|---|---|
| C1-D | 0.89, 0.13 | −0.00041 [−0.00087, −0.00002] | +0.0100 |
| C1-D with teammates out, home and rest | 0.86, 0.16 | −0.00054 [−0.00099, −0.00014] | +0.0094 |

## On the page (GOING UP, Fanatics NBA Jackpot)

- **Every leg** shows GOING's odds (the model alone, with its projection), the book's odds and which book, the gap,
  the chance used (the blend), the data criteria (projected shots, rebounds or assists per 36, three-point
  attempts, minutes), home or away, rest or back-to-back, and teammates out.
- **Studs** are each team's top two by projected usage, plus anyone projected for 24+ points. They skip the form
  and matchup filters on Overs priced +500 or shorter. They are listed in a "Studs tonight" section with GOING's and
  the book's odds. Tickets with more studs, qualifying legs and favorable matchup reads go first within 2% of the
  best chance.
- **Missing Fanatics prices:** legs priced at Kalshi or DraftKings count at their estimated Fanatics price, from the
  markup Fanatics charged by fair-chance band on its 12-16 board. Tickets therefore reach +2000 at Fanatics, not
  just at Kalshi. Each such leg is labeled with its expected Fanatics price, and the page counts how many legs have a
  Fanatics price.
- **Under legs** were given the Over's reference chance (reference prices are recorded for Overs only). They now use
  their own price.
- **The model file** (`data/models/nba-opportunity.json`) was built once a day and lost on the next deploy, because
  the deploy cache kept only top-level data files. It is now kept, and archived daily on the tracker branch for the
  running record.

## Forward tests (fixed 2026-12-16)

1. **Running record.** From 2026-12-17, the Track Record box compares GOING's odds and the book's on graded Overs for
   studs, qualifying legs and everyone else. Pass for the model as a tie-breaker: after 3,000 graded legs, the blend
   (16% model) has lower log loss than the price alone.
2. **Timing.** From the Fanatics archive (every deploy) and the stored official injury reports (every 15 minutes):
   after a regular is newly listed out, how long until Kalshi's price for his teammates' props moves by half its
   eventual change, and how long until Fanatics' does. Report the median lag of each after 50 such events. If
   Fanatics lags Kalshi by 30 minutes or more, the page will flag "Fanatics not yet moved" on affected legs.
3. **Kalshi fallback.** For legs first priced from Kalshi that Fanatics later posts, compare the estimated Fanatics
   price with the real one. Pass: the median error is under 10 cents of American odds per leg on 200 legs.
   Otherwise the markup table is refit from the archive.

## Follow-up (2026-12-16): absences already in recent games

Question raised by Victor Wembanyama on 12-16: Fox and Harper had already missed two games, so was the teammate-out
effect double counting? Variant: weight each absent teammate by his share of the team's previous 5 games
(`WEIGHTED=1 python3 effects.py ...`). On the 2026 holdout it was worse than counting every absence fully for every
stat (points −0.0032 vs −0.0054, rebounds −0.0024 vs −0.0028, assists −0.0021 vs −0.0031, threes −0.0007 vs −0.0012).
Kept: every listed-out regular counts fully. The model alone can still run well above the market on a single prop
(his 35+ points: GOING 63%, the book about 44%); the hit chance that ranks tickets is the blend, which stays near
the price.

Back-to-back and rest history at each prop's exact line (two seasons, `scripts/nba-situations.py`) is shown on every
leg and in Studs tonight. It is not used to rank.
