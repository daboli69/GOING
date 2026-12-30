# C: the market's memory
Uses only closing lines and final scores from earlier dates, plus the schedule (home/away, rest). players.csv is never opened.

## Frozen (predict.py, core.py, feat.py)
1. A running filter over 30 team market ratings. Each team has a slow part (lasting strength) and a fast part (a sudden
   line move that fades about 17% per game played). It learns from each closing spread after that date, then a little from
   the final margin. Home court, back-to-backs, 3-in-4, long rest, altitude and the no-fans season are learned in the same filter.
   Between seasons 61% of a rating is kept. Five settings of the filter are averaged.
2. A small tree model predicts what the filter misses in the closing spread (last line surprise, recent results against
   the line, rest, games played, totals level). Half of its correction is used.
3. Chance = 1/(1+exp(-0.133*margin)), nearly the same curve as for the real spread.
Seasons 2020-2024 in OUT.csv: step 2 is fitted on earlier seasons only, so they are honest there. 2019 has no step 2.
The filter settings and the one curve number were chosen while looking at 2019-2024, so mildly in-sample.
Fully nested filter (settings searched on earlier seasons only, no step 2): 65.7%, log loss .6185, the same as frozen.

## Walk-forward (curve refitted on earlier seasons). ours / favorite's
| season | winners % | log loss | Brier | average miss vs real closing spread |
|---|---|---|---|---|
| 2020 | 65.2 / 67.0 | .6115 / .6074 | .2119 / .2095 | 1.68 |
| 2021 | 64.0 / 65.8 | .6293 / .6183 | .2196 / .2152 | 1.92 |
| 2022 | 66.8 / 68.1 | .6202 / .6043 | .2153 / .2085 | 1.91 |
| 2023 | 64.1 / 66.0 | .6372 / .6230 | .2229 / .2164 | 2.10 |
| 2024 | 67.4 / 68.6 | .5935 / .5814 | .2037 / .1987 | 1.92 |
| all  | 65.6 / 67.2 | .6183 / .6066 | .2147 / .2095 | 1.9 |
Winners % leaves out the 9 pick'em games. Gap: 1.6 per 100 (standard error 0.4); log loss .0118 (standard error .002).
Calibration, chance given -> happened: .17->.17, .26->.27, .35->.34, .45->.44, .55->.53, .65->.64, .75->.74, .84->.83.
Share of games by distance from the real spread, and winners ours / favorite's: under 1 point 37%, 67.2/67.0;
1-3 points 42%, 66.4/67.4; 3-6 points 17%, 63.1/67.7; over 6 points 3%, 52.8/63.7.
So the whole gap is in games where tonight's line moved away from its past, most likely on news. Average miss is worst in
the last dozen games of a season (2.8 points, against 1.8 in midseason).

## Leak test
All scores, spreads, totals and overtimes on and after D scrambled, for D = 2019-02-10, 2021-01-15, 2022-11-20,
2024-03-05 and 2025-12-10 (made-up later seasons, copied from 2023-24). Largest change on dates <= D: 0. Cutting the
file off after D: also 0. Later games moved by about 6 points, so the scramble did reach the model. Run time 9-14 seconds.

## Tried: 54 variants, plus 6 automatic searches of the filter settings (up to 400 settings each, scored on lines only)
- Filter, 37: fade speeds, noise sizes, result weight (none to heavy), cap on blowouts, opening the fast part after a
  big jump, fixed push from results, one part instead of two, offseason carry, home court drift, home court per team,
  no rest, no altitude, slow and fast parts weighted apart in the chance curve, average of five, nested settings.
- Step 2, 12: ridge (3), trees (6 sizes, inputs or bases), ridge+trees, half trees, half trees with more seeds.
- Predicting the final margin directly, 2 ways; chance curve depending on total, on uncertainty, or on results
  against the line, 3.

Mattered most: rest and altitude (with only home court, average miss about 0.2 worse, log loss .6218 against .6184);
two parts instead of one (miss about 0.03 better, log loss .001); a noisier-line setting; the tree step (miss about 0.05 better).
Did NOT help: weighting results heavily or pushing ratings by a fixed share of the surprise; special jump handling;
home court per team; the margin as the target (64.1%, .626); results against the line as a betting-type signal (.626);
chance curves with extra inputs. Learning from results at all improves the line forecast by about 0.02-0.1 points
but not the winners. The full tree step matched lines better yet picked no more winners, so only half is used.
Differences between the better variants (.6181-.6192) are noise. I did not choose the one with the best winners %.

## Expected on unseen games
1.6 fewer winners per 100 than the favorite (likely 0.7 to 2.5), log loss about .012 worse (.007 to .016). At the
favorite's usual 66-68% that means about 64-67%. More star rest or late-season sitting would widen the gap.
