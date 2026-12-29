# Search A: matchup and position (all 17 rules in rules_all.csv)
Rows: 25,928 player-nights projected 25+ (2019-2024). Measure: PRA minus projection, t clustered by date.
"Controls" = season, projection, closing total and spread (the second scan also chance, missing teammates, long-run average).
## Count of variants
202 single signals (each scanned under two control sets, then again with long-run average added), 8 model sets x 2 control sets,
5 shrink strengths, 17 yes/no rules = about 240 ideas. The false discovery rate was applied to the 202 signals; many of
those are near copies (the same "opponent allows" number by position, type and stat), so count families, not hits.
Families: PRA/points/rebounds/assists allowed (all, 3 positions, 5 positions, 5 player types, last five vs season); extra 30+
and 40+ nights allowed; 15 opponent style numbers, season and recent; style x player habit (~43); opponent's shot blocker,
rebounder, ball thief, center, star out (any and fresh); size of tonight's starters; same-position starter; meetings history; own position/type.

## What held up (extra PRA against all other rows; every season 2019..2024)
- Soft opponent overall (top fifth): +0.6 +1.0 +1.7 +0.9 +0.4 +1.3. Top ten players about +1.1.
- Stingy opponent (bottom fifth): -0.6 -0.6 -0.3 -1.2 -0.8 -0.8.
- Opponent gives up twos and guards the three line (top fifth): +1.0 +0.4 +1.0 +0.7 +0.8 +1.0. The opposite kind: negative all six.
  It adds to the first lean in a joint model (t 5). The gain is all points.
- Soft to his player type: +0.9 +1.2 +1.1 +0.8 +0.4 +1.5. Mostly the same thing as "soft overall"; the type part alone is small.
- Opponent starts one PF/C or none: positive all six, about +0.65. Position labels are ESPN's, so "small" is rough.
- Best defensive rebounder out, for a 9+ rebounds per 36 player: +1.3 +0.9 +0.6 +1.2 +1.3 +1.2 (about 230 rows a season).
- Regular center out, for a forward or center: +1.1 -0.1 -0.2 +0.8 +0.7 +0.7. Weaker.
- What gains: a soft opponent adds mostly points (about 0.32 per typical step), little in rebounds (0.06) and assists (0.07).
So the projection's opponent adjustment is too small. About two thirds of the effect remains after the closing total and spread.

## What did NOT matter
- History against this team: career, this season, last meeting, last three, "owns them": all t under 2 with controls. Noise.
  (This-season meetings showed t 3 inside the top ten only; one hit among about 200 looks, not used.)
- Defense trending lately (last five vs season): nothing beyond the season number.
- Opponent star out, or opponent star raising the level (45+ player): nothing steady; the sign flips between halves.
- Best perimeter defender (steals proxy) out: nothing. Shot blocker out: +0.4, but it is mostly "center/rebounder out".
- Position in general (PG, SG, C...): no steady lean. Position-specific softness adds almost nothing over overall softness.
- Foul-prone team x free-throw getter, three-heavy shooter x threes allowed, passer x assists allowed: nothing.
- Fast opponent: +1.0 alone, but gone once points allowed is known.
- Extra 30+/40+ nights allowed: works alone, gone once the overall number is in.
- High usage looked like the biggest lean of all (t 11). It is mainly the player's long-run average sitting above a cold
  recent projection, so it belongs to form, not matchup. Left out. Worth a look by team D.

## Frozen (predict.py)
Ten signals, ridge (3000), fitted on 2019-24 with total and spread held fixed, times 0.9, capped at +-2.5:
soft overall, soft to position, soft to type, twos allowed, center out (F/C), bigs starting, rebounder out x his rebounding,
starters' rebounding x his rebounding, turnovers forced x his turnovers, twos allowed x his twos.
lead = 0.15 x edge (walk-forward fit 0.18, standard error 0.055; best-fit weight positive in all 5 test seasons, but small).

## Walk-forward (fit on earlier seasons, test 2020-24)
- One point of edge was worth 1.2 PRA (t 9.9); 1.1 (t 8.6) with total and spread held; by season 0.0, 2.3, 1.3, 1.5, 1.3 (that is
  with total and spread; 2020 had one season to learn from and failed).
- Best fifth +1.14, worst fifth -0.57. Top ten players: +1.18 against -1.00.
- edge >= 0.75: 1,524 rows, +1.5 PRA on average. edge <= -0.75: 1,436 rows, -1.0.
- Top five by projection, best fifth against worst fifth (earlier weaker-shrunk version): led 16.1% (expected 11.4%) against 13.5% (10.6%).
Caution: weights were walk-forward, but I chose the ten signals after seeing all six seasons, so these are somewhat flattering.
A one-signal model (soft overall only) also passed: t 5.7 with total and spread held, positive in all five test seasons.

## Expectation on unseen games
Slope 0.7 to 1.0 per point of edge; best minus worst fifth about 1.0 to 1.5 PRA. Night-to-night noise is about 9.4 PRA, so
this breaks ties between close players; it does not pick a winner. Lead chance: a few percent relative, hard to prove in one season.
Overlaps with the closing total: do not add both at full weight.
## Leak test
leak.py scrambled minutes, box scores, results and scores on and after 4 dates (2019-01-15, 2020-12-23, 2022-03-04,
2024-02-10): rows up to and including each date were identical. 2020-12-23 had no 25+ rows of its own. Runtime 14 s on six seasons.
