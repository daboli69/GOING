# Jackpot players: studs, data criteria, schedule and teammate effects (written 2026-12-16, before any test below)

Data: hoopR/ESPN player box scores, seasons 2023 to 2027 (2027 = the 2026-27 season through 2026-12-15); GOING's
graded Kalshi Overs (tracker, 2026-11-13 to 2026-12-16). Projection: C1-D (research/nba-opportunity, frozen.json),
each player-game projected from earlier games only.

## Definitions (fixed now)

- **Stud:** on each team, the two players with the highest projected usage minutes, that is projected minutes ×
  (field-goal attempts + 0.44 × free-throw attempts + assists) per minute, among players with 5 or more games this
  season; plus any player projected for 24 or more points. Studs are never filtered out of the Jackpot pool or page.
- **Data criteria by prop (Overs):**
  - Points: projected minutes ≥ 30 and projected shots (FGA + 0.44 FTA) ≥ 15.
  - Rebounds: projected minutes ≥ 26 and projected rebounds per 36 minutes ≥ 9.
  - Assists: projected minutes ≥ 28 and projected assists per 36 minutes ≥ 6.
  - Threes: projected minutes ≥ 26 and projected three-point attempts ≥ 6.
- **Schedule:** rest days = days since the team's previous game; back-to-back = 1 day; home or away from the box score.
- **Teammate out:** a teammate projected for 24+ minutes with 5+ games this season who did not play. Measured as
  the sum of missing teammates' projected minutes and projected shots.

## Tests

1. **Schedule effects.** Fit multiplicative effects of back-to-back, 3+ days of rest and home on minutes and on the
   per-minute rates, on seasons 2024-2025; apply them to C1-D on season 2026 player-games. Pass for a stat: negative
   log-likelihood improves with a 95% interval (bootstrap over dates) entirely below 0.
2. **Teammate-out effects.** Same design: fit how missing teammates' minutes and shots shift a player's minutes and
   per-minute shots, rebounds and assists on 2024-2025; test on 2026. Same pass rule. (Uses who actually sat; before
   a game that comes from the injury report and confirmed lineups.)
3. **Do criteria or studs beat the price?** On graded Kalshi Overs, hits ÷ fair chance for qualifying vs
   non-qualifying legs and studs vs others. Discovery 2026-11-13 to 11-30, confirmation 12-01 to 12-16, BH at 10%.
   A pass would justify ranking those legs above their price; a fail means they are shown and preferred only in
   near-ties, never ranked above a clearly likelier ticket.
4. **Blend weight.** Logistic blend of the Kalshi fair chance and the C1-D chance (with any adjustments that passed
   1 and 2) on the log-odds scale: fit on 11-13 to 11-30, scored on 12-01 to 12-16. Report the model's weight and the
   log-loss change against the price alone, whatever they are.

Results go in RESULTS.md, pass or fail.
