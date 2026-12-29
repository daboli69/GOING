# Team A: build the score from team strength

**Short answer:** our own total is worse than the closing line. The one usable leftover is that lines look slightly
too high when the two teams have been shooting threes well lately (too low when cold). It is small, and too small to
count on as a profit.

## What the own total is
- Every past game is added up to teams: possessions, turnovers, offensive rebounds, free-throw rate, three-point share,
  3P%, 2P%, FT%, points per possession, points per 48 minutes.
- Each is split into attack, defence and home court with a time-decayed, opponent-adjusted fit that also carries over
  part of last season, plus a short league-wide drift for all parts except offensive rebounds and FT%.
- Three totals (parts, pace x points per possession, points per 48) are averaged. The line is never used in it.

## Accuracy (average miss, 2020-2024; own total recalibrated on earlier seasons only)
- Best own total 14.63, closing line 14.32. The line was better in every season.
- If settings are also chosen on earlier seasons only, own total 14.67.
- The gap between our total and the line had no value taken at face value: correlation with the result -0.02,
  following it hit 49.2%. The fitted weight is slightly NEGATIVE (lean against our own total).

## Frozen rule
edge = -0.371 x z(own total - line) - 0.715 x z(three-point luck), in points.
- three-point luck = points added to our total if recent 3P% (35-day half-life, light shrinkage) were believed,
  compared with heavily regressed 3P%.
- No bet until both teams have played 5 games in the season. Bet when |edge| >= 0.717, with a running cap of 39% of
  the season's games so far. p_over = normal curve with a spread of 18.1 points.
- Weights, scaling and cut are hard-coded from 2019-2024, so predictions for those seasons are IN-SAMPLE.

## Walk-forward (weights and cut fitted on earlier seasons only)
| season | bets W-L | hit | line miss | line+edge miss |
|---|---|---|---|---|
| 2020 | 165-139 | 54.3% | 14.60 | 14.59 |
| 2021 | 181-154 | 54.0% | 14.30 | 14.28 |
| 2022 | 228-200 | 53.3% | 13.92 | 13.88 |
| 2023 | 198-180 | 52.4% | 14.24 | 14.22 |
| 2024 | 185-198 | 48.3% | 14.27 | 14.28 |
| all | 957-871 | 52.4% (+/- 2.3) | | |

That is break-even at -110, it falls every season, and 2024 lost. It is also flattering: the signal and the settings
were picked after seeing all six seasons; only the weights and cut were truly walk-forward.

## Everything tried
- Rating settings, judged on predicting each part and never on betting: 180 + 612 = 792 combinations. Results were flat.
- Own totals: 4 kinds x 2 ways of choosing settings = 8.
- Betting rules: 48. That is 11 models with and without a constant (22), raw gap and its fade (2), 15 three-point/2P/FT
  luck windows (one repeats an earlier model), 3 shrinkage levels, 1 without FT luck, 4 bet-share cuts, and the final rule.
- Best looking was gap + 3P, 2P and FT luck at 53.5%. NOT frozen: it leaned on free-throw luck with an odd sign and no
  sensible cause, and dropped to 51-52% with other windows.
- Nothing useful: recent scoring form, pace form, matchup style, league-wide over/under streaks, early-season gap.
  Boosted trees reached 52.1-52.8%, not steady enough to prefer.
- Chance check: with results shuffled 300 times, the best of the 10 linear models reached 53.5% in 1% of shuffles
  (typical best 51.3%). It does not cover the later variants, so it overstates the evidence.

## Facts that mattered most
1. Hot recent three-point shooting: negative link with result minus line in all 6 seasons (-0.02 to -0.08), at the frozen window.
2. Our total above the line: a very slight Under lean, probably because the line knows who is out.

## Leak test
All scores, overtimes and box lines on and after D scrambled, for 6 dates (2019-02-01, 2019-12-15, 2021-01-25, 2022-03-10,
2022-11-20, 2024-01-05): largest change for games on or before D was 0.0; 94-100% of later games changed.
Re-run with leak.py. predict.py takes about 2 seconds. An early helper scaled by a whole-dataset average (tiny look-ahead);
it was replaced by constants before the walk-forward table above. The variant search used the old helper.

## Data note
While listing the shared folder I saw that a `.held` folder exists (file names and sizes only). It was not opened.

## Expectation on unseen games
Bets hit about 51.5%, reasonable range 49% to 54%: most likely a small loss at -110. Use as a light lean, not a pick.
