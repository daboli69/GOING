# Agent B: the player himself (minutes x chances x conversion)

Method: every box score before the game is turned into weighted averages with memories of 3, 7, 15, 35 and 100 games,
season to date and last season, per minute and shrunk. A ridge count model per stat (bar as starting point) learns
where the bar is too fast or too slow. A second small model learns whose nights are steadier or wilder than the bar says.
Rows 2020 train the 2021 test, and so on. Numbers are log loss gain x1000 per player-game.

## Variants tried: about 515 fits or looks (about 45 ideas)
- 22 feature sets x 11 stats = 242; single memory lengths 60 and single minutes features 12; quintile looks 50
- whole-model versions (two penalties, + age/fouls/steadiness, + schedule and teammates) 44
- minutes-first two-step versions and sum-of-parts for combos 50; boosted trees 5; shape versions 44; plain leans 8
A t near 4 is the honest bar after that many looks. The frozen models have t of 8.5 to 20.
Penalty, features and shape were chosen while seeing all four test seasons, so the table is a little flattering.

## Frozen boost, walk-forward gain (t by date) and 2021 / 22 / 23 / 24
pts 9.5 (18) 8.8 9.0 10.5 9.5 | reb 5.3 (15) 3.8 5.8 6.1 5.4 | ast 5.1 (14) 3.9 4.3 6.2 5.9
tpm 4.0 (12) 4.1 4.4 3.8 3.9 | stl 4.2 (14) 3.4 3.9 4.9 4.7 | blk 1.9 (8.5) 1.4 1.8 2.1 2.3
pra 11.8 (19) 9.7 10.9 14.0 12.6 | pr 10.0 (18) | pa 11.5 (20) | ra 7.4 (18) | sb 3.2 (10); positive every season
Where the boost is beyond +-0.08, actual/bar is about 1.11 to 1.20 up and 0.85 to 0.91 down.

## What is behind it
- MINUTES: the bar chases recent minutes too hard. After a jump players fall back (0.96), after a dip they recover (1.05).
  His usual minutes in his current role (starter or bench) is the best single guide (pra 5.4 alone). My minutes error is
  about 2% smaller (typical miss 6.0 instead of 6.1). Minutes alone carry about 60-70% of the gain in reb and ra and
  45-60% in pts and pra, but only 20-35% in ast, tpm, stl and blk.
- SCORING, ASSISTS, THREES per minute: the bar is too SLOW. Extra memory of 3-7 games helps, on top of the bar.
- STEALS, BLOCKS: the bar is too FAST. Memory of 100 games and last season help; last week's steals should be ignored.
- REBOUNDS: the per-minute rate is about right (0.3-1.1); it is a minutes stat.
- More shots matters more than hot shooting: shots valued at his normal percentages give 3.0 in pts, hot shooting 0.2.
- Shape: steady players really are steadier. Points: easy overs hit 79.9% for the steadiest fifth, 75.2% for the
  wildest, while the bar says 75% for all. Shape gain on top of boost: pts 3.9, pa 4.1, ra 3.1, pr 3.0, pra 2.9, reb 2.7,
  ast 1.2 (t 7-11); threes 0.5; steals and blocks nothing.
- The bar's easy overs in points and points combos are about 1.6 to 1.8 points too modest; easy unders 0.7 too bold. I leave that
  general tilt alone: it is a matter of the curve, not the player. The coordinator could fix it once for everybody.

## Popular ideas that did not matter
- Hot or cold shooting percentages: 0.1-0.3, t about 2 or less. Cold shooters do not bounce back above the bar.
- Foul trouble: 0.3 at most. Offensive-rebound mix, teammates' shooting luck for assists: nothing.
- Age/experience: under 0.5, not significant alone; true age is not in the data (draft-order proxy). Rookies: nothing.
- "New starter" by itself: 1.00. A starter just sent to the bench is 0.96, already inside the role minutes.
- Heavy recent minutes: tiny (0.4-0.7), no sign of tired legs beyond the minutes falling back.
- Last season's rates: nothing for pts, reb, tpm. Position average: only steals and blocks.
- Two-step minutes-then-rate model and adding up parts for combos: no better than one direct model per stat.
- Trees on top: +0.1 to +0.9 more; too little for the extra moving parts, left out.
- Left out on purpose, belongs to others: schedule, line and teammate columns add 0.5-0.7 in pts/pra, about 1.1 in blk/sb.

## Safe legs, 2021-24, five a night, one a player (bar's pick -> mine)
all legs 98.5% -> 99.0% (t 2.7; nearly all are "under 1.5 or 0.5" on non-shooters, not exciting legs)
all overs 90.8% -> 91.6% (t 1.5, not proven); reb, ast, tpm overs: +0.7, +0.8, -0.1 points (not proven)
points overs 81.4% -> 85.1% (t 4.5); points and combo overs 84.6% -> 87.5% (t 4.4); pra overs 77.3% -> 85.0% (t 7.8)
On very safe unders boost alone does as well as boost plus shape (99.1 against 99.0).

## Frozen
Ridge penalty 8000, all boosts and shape weights times 0.9, trained on 2020-2024 (freeze.json, posrates.csv, bar.json).
Rerun time 12 s. Leak test at 2021-01-20, 2022-11-15, 2024-02-06: 0 changed rows on or before D.
leans.csv ratios use all of 2020-2024 with thresholds picked after looking at quintiles, so they are descriptive.

## Expectation on unseen games
70-100% of these gains: pra about 9-12, pts 7-9, reb and ast 4-5, tpm 3-4, stl 3-4, blk 1-2. All overlap with any other
method that also corrects recent minutes, so do not add my boost on top of another minutes fix.
If the bar's memory is changed, the boost must be refitted.
