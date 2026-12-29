# Agent B: the player's own range of outcomes
Rows: proj >= 20 and gp >= 10, seasons 2019-2024, 38,661 rows, 1,390 new highs.

## What works
A new high is mostly "tonight's true average is higher than the projection", then "his nights are spread wider than usual".
What does not matter much is the shape of his past high. So the frozen model does two things with ALL games, not just the rare highs:
1. corrects the projection (21 inputs: regulars out / back, recent form, usage trend, last season, shooting, starts, layoff, home, total);
2. sets how wide his night is (8 inputs: own spread, usage rate, minutes swings, regulars out).
Chance of passing the high under that, against the chance under the plain projection, is the boost (times 0.85, cut to -2..+1.5).

Walk-forward 2020-24: log loss 0.1425 -> 0.1379. Total gain 148.0, t 8.6 by date.
By season: 21.2, 31.0, 37.7, 26.4, 31.8 (all better). Slope of the boost 1.15 (not overstated).
Top 20% of boosts: 352 new highs against 183.7 expected by base (1.9x). Top 5%: 95 vs 27.2 (3.5x). Bottom 20%: 92 vs 196.5 (0.47x).
2019 can not be scored (no earlier season); it only trains.

## How the methods compared (walk-forward gain in log loss)
- Direct logistic on the new-high flag: 7 hand-picked inputs 60-63; all inputs 31-50.
- Two-step distribution model, same early inputs: 51-79. With who-is-out split by how long: 135-150.
- Boosted trees for the projection step: 95. Inputs picked inside training seasons only (lasso): 126-140.
- Alone, no refit of the average: bootstrap of minutes x rate -1.9, normal +1.6, gamma +2.6, exponential tail -1.6. Fancy tails add nothing.
- Regulars out alone 75-90. Everything except regulars out 57. Hot-form inputs alone 18.

## Popular ideas that did not matter (ratio of new highs to base)
- Lucky, isolated high (8+ above his second best): 0.87, t -1.2. Many games near the high: 1.05.
- High came in overtime 0.91, or in unusually long minutes 1.06. High set 25+ games ago ("due"): 0.92, not due.
- Minutes up 3+ lately 1.08. Room for more minutes: nothing. Hot or cold shooting last 10: 0.95 / 0.98.
- Double-double type 0.99, triple-double type 1.11 (t 1.1), position: nothing steady. Young players 1.10 (0.90 older half).
- Usage up 10% looks like 1.46 but is 1.01 when no recently missing regular is out: it is teammates out.
- Near his high in last 5: 1.08. High of last season 8+ above this one: 1.14 (t 3.1), but 1.01-1.03 in 2020/2023. Small part kept.
- With nobody out (0.70 for everyone): hot last 3 0.78, better last season 0.89, cold-shooting season 0.85. Each helps, none alone beats base.

## Long shots (final 0.2% to 4%)
No proof. The boost finds their new highs (top 20%: 126 vs 67.5 expected) but on winning the night the top 20% led 34 times
against 27.6 expected and the top 10% 20 against 13.1, uneven by season; the whole group also ran 157 vs 141.3.
As a multiplier it adds nothing walk-forward (t 0.3 at 0.1x, negative at 0.3x+). 120 inputs screened for long shots: strongest |z| 3.0,
about what luck gives from that many. So lead = 0 everywhere. `final` already counts teammates out.

## Count of variants (about 500)
120 single inputs, each tried three ways (on base, on top of the boost, on long shots) = about 360;
92 model or weight versions; 35 plain rules (32 + 3 nobody-out checks); 4 lead strengths.
Correction: the boost's t of 8.6 clears any count. Of single leans, |t| above about 4 is needed: regulars out, nobody out,
first game back (small count, 6 highs), last season better and cold-shooting season (4.0-4.1, borderline). Hot last 3 (3.6) does not clear it.

## Caveats
- Input list was chosen looking at all six seasons; weights in oof.csv were not. Picking inputs inside training costs about 5-10% of the gain.
- The base itself was fitted on all six seasons, which makes it slightly harder to beat.
- Needs the final injury list. With late or wrong injury news it loses about half its edge.
- Regular = 24+ minutes a game, 5+ games. Bench appearances, minutes, stats and starters of the day are never used.

## Expectation on unseen games
Gain about 60-80% of what is shown here: 15-25 log-loss points a season, top 20% of boosts at about 1.6-1.8x base. Long shots winning: no change.

Leak test (leak.py): results, box stats, starters scrambled from D on, and that night's bench flipped to not playing, for 4 dates: output for dates <= D identical.
Files: predict.py + weights.json (needed together), fit.py, feat*.py/m*.py/screen.py (research), leans.py, evalu.py.
