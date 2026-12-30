# Teams approach: ratings from scores, team box sums and the schedule

Used: final scores, team totals from the box score, dates and places. Not used: any player, any lineup, any line
(the closing line only scores the result). `python3 predict.py DATA_DIR OUT.csv` takes about 2 seconds.

## What is frozen
1. Net rating: one strength per team, updated after each date, with its own uncertainty. The result it learns from is
   the margin with blowouts flattened (22*tanh(margin/22)) and 30% of three-point luck removed (makes above the team's
   own running rate). Strengths drift daily (sd 0.30), keep 70% over the summer and get wider then (sd 3.0).
   Home court is a slow-moving league value plus a small team part (sd 0.7).
2. Attack and defence rating: same idea on points scored and allowed; 10% of three-point luck removed from
   the attack and 50% from the defence.
3. Schedule, in points: home on a back-to-back -1.6, away on a back-to-back +2.0, Denver and Utah at home +1.0.
4. Each rating gap is divided by its uncertainty (this shrinks early-season chances), the two are averaged, and one
   number turns that into a chance (2.24) and one into points (17.16). Both fitted on 2020-2024 and hard-coded.
Why: scores were nearly flat around the best settings, so I kept two simple parts and round settings.

## Walk-forward (the final number refitted on earlier seasons only; 2019 is the warm-up season)
Season | winners % (favorite) | log loss (favorite) | Brier (favorite)
2020 | 65.3 (66.9) | .6163 (.6074) | .2144 (.2095)
2021 | 63.1 (65.7) | .6413 (.6183) | .2253 (.2152)
2022 | 65.9 (68.0) | .6266 (.6043) | .2182 (.2085)
2023 | 63.7 (65.9) | .6406 (.6230) | .2247 (.2164)
2024 | 66.3 (68.6) | .6051 (.5814) | .2090 (.1987)
All  | 64.9 (67.1) | .6260 (.6066) | .2183 (.2095)
Gap to the favorite: 2.2 winners per 100 (standard error 0.5), log loss .0194 (standard error .0027).
Caveat: the rating settings were picked after seeing all these seasons, so the table is a little kind to us. When
settings for each season came only from earlier seasons (random search, top 25 averaged, net rating only), 2021-2024
log loss averaged .6301 against .6284 for the frozen version.
By games played (ours/favorite): 0-10 61.1/62.8, 10-30 65.3/67.2, 30-60 65.4/67.3, 60+ 65.8/69.3. The gap is widest late.
## Calibration (walk-forward: said -> happened, games)
.164->.155 (110) | .256->.284 (345) | .352->.353 (691) | .453->.435 (952) | .551->.562 (1256) | .648->.625 (1132) |
.748->.760 (857) | .846->.842 (399). Slope 1.00, intercept -0.01: not too extreme.
## Leak test
Scrambled scores, box scores, lines and overtimes on and after D for 2018-11-20, 2020-01-15, 2021-02-10, 2021-10-19,
2022-12-25 and 2024-03-05: largest change for dates <= D was 0.0 every time, while later games did move. Deleting
later games and leaving D's scores blank also changed nothing. predict.py never reads the line columns.

## Variants: about 244 (111 by hand, 129 random settings, 4 ways of picking or averaging those)
Overall log loss, start .6316 (raw margin rating, no schedule):
- 20 rating settings (noise, drift, carry-over, summer widening, home court): .6311-.6329
- 17 result types: 3-point luck .2-.8, free-throw luck .3-1, both, per 100 possessions, soft/hard caps, power, win only
- 16 schedule and season-phase add-ons; 15 box-score component add-ons and second-speed ratings
- 20 more: back-to-back sizes, altitude, season-average carry-over, daily pull to average, noisy late games, overtime,
  rematches, last-3 form, margin through a normal curve, uncertainty on or off
- 9 attack/defence versions; 14 blends with and without an intercept
What mattered most: back-to-backs (-.0016 to -.0024), flattening blowouts (-.0010), 30% three-point luck (-.0012),
altitude (-.0004), averaging the two ratings (-.0004). Together .6316 -> .6260.
Did NOT help: free-throw luck, per-100 scaling, travel distance, time zones, games in 4 or 7 days, extra rest days,
separate four-factor/assist/steal/block ratings (all together were worse, .6296), tanking and coasting terms, recent
form, down-weighting overtime, a normal curve on the margin (.6313+, partly because flattened margins need another
spread), removing most 3-point luck (.8: .6329), win/loss only (.6344, 63.5%). Uncertainty scaling barely moved it.
Rematch history and larger team home edges looked .0002-.0004 better; too small to trust, left out.

## Expectation on unseen games
Winners: 64.5%, range 62.5-66.5 for a full season; about 2.5 per 100 behind the favorite (range 1-4). Log loss about
.628 (.610-.645), roughly .02 behind. Results and the schedule alone seem to level off here. The rest of the gap probably
comes from who is playing (it widens late in the season), which this approach may not use and did not test.
Not handled: neutral-court games are treated as home games because the files do not mark them.
