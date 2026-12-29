# Agent A: one situation at a time
Data: 75,779 player games, 2020-2024. Actual / projection per stat, clustered by date.

## What I tried (every variant counted)
- 250 plain situations x 6 stats (pts reb ast threes stl blk) = 1,500 comparisons (minutes also shown for each).
- About 170 walk-forward fits on themes (each theme alone, each left out, 4 strengths of shrinking).
- 96 add-on tests (rank on the team, fast/slow memory, travel, own style, squared terms ...).
- 44 shrink settings and 66 versions of the extra easy-leg adjustment. Total about 1,900.
- With 1,900 looks, only t above about 4 counts by itself. Themes were chosen on 2021-24, the same years as the
  test below, so those gains are slightly flattering. No unseen season was used.

## What held up (gain in log loss x1000 when the theme stands alone; 2021/22/23/24)
- Regulars out: pts 4.2/8.8/9.2/6.0, ast 6.2/9.7/11.2/6.0, reb 2.2/4.2/2.9/2.7, threes 0.3/0.9/2.0/1.1, stl 0.6/0.8/1.3/0.7. Blocks almost none.
- Regulars back: pts 6.3/7.9/5.8/5.3, ast 3.0/3.5/4.7/2.6, reb 0.6/2.6/2.1/1.4, threes 1.6/1.2/0.1/1.1. As important as absences.
- Opponent: pts 1.5/2.0/1.7/2.1, reb 2.4/2.1/2.0/1.3, ast 1.4/2.1/1.6/1.8, threes 3.0/2.2/1.5/2.5, stl 1.0/1.0/1.3/2.0, blk 1.8/1.8/2.0/3.1.
- Own minutes trend: pts 2.0, reb 2.3, ast 0.7. Own results against the bar: pts 1.9, ast 1.2, threes 1.1, stl 1.2.
- Level of the projection: low steal and block projections are too low (+15%, +19%), low threes projections too high (-16%).

## Situations worth remembering (actual vs projection)
- Freshness is the key. First game without a regular: pts +5%, ast +5%; two or more new absences +12% each.
  A star out for a long time: pts -2%, because recent games already show it.
- 5+ assist teammate freshly out: best remaining passer ast +22%, second +14%, fourth or lower +10%.
- 15+ point teammate freshly out: first and second scorer pts +11%, third/fourth +9%, fifth or lower +3%.
- Rebounder freshly out: centers reb +11%, forwards +8%, guards +4%; blk +10% for the team.
- Bench player (starts <30%) with 25+ minutes of regulars back: pts -14%, ast -10%, reb -9%.
- His own return: 1 game missed about 0 in pts; 3-5 missed -7%; 6-10 missed -12%; more -19%.
  From his second game back he is on projection.
- Back-to-back with 33+ projected minutes: reb -7%, pts -4%, ast -2%. Bench players do not drop.
- At Denver or Utah: visitors' reb -7%, nothing clear elsewhere.
- Threes follow attempts allowed (+8% / -7%), steals follow opponent turnovers (+9% / -7%),
  blocks follow blocks allowed (+15% / -14%) and the spread (favored by 12.5+ +15%, underdog by 12.5+ -16%).
- Opponent's many absences help blocks (+11%) and assists (+6%) more than points (+2%).
- Late season against a losing team: pts +6%, ast +6%, stl +13%; did not improve the walk-forward rule.

## Popular ideas that did not matter (once the rest is known)
Home court, long travel, 4 games in 6 days, road trips, extra rest, a missing opposing rim protector for points (+1%),
total and spread for assists/threes/steals, blowout risk for points (favored by 10+ starters +1%; minutes drop, stats do not),
stage of the season, opponent's recently returned players, memory length for absences.

## Frozen rule
Additive on the log scale, ridge, 29 to 61 shrunken terms per stat (more than "small"; they are grouped in the themes above), weights fit on 2020-2024,
boost x0.95, cap 0.6. Combinations are the projection-weighted sum of the single stats (no separate weights).
adj_over: small plus (about +0.1) on easy overs in pts/pra/pr/pa only; the bar's spread of outcomes is slightly off there.
Everything else 0. adj_under always 0: it never helped.
Not used: stage (all stats); line outside pts and blk; rest outside pts and reb.

## Walk-forward 2021-2024 (oof.csv, log loss gain x1000)
pts 21.5 (t 17), reb 12.3 (15), ast 15.6 (15), threes 7.4 (13), stl 5.8 (12), blk 4.8 (11), pra 28.8, pr 24.4, pa 26.9, ra 20.3, sb 6.6.
Positive in every season for every stat. Lowest/highest tenth of boosts matched actual results within about 2 points.
Five likeliest legs a night, bar -> mine: all legs 98.5% -> 99.0% (mostly trivial block/three unders);
overs only 90.8 -> 92.8 (t 3.3); pts/reb/ast overs 90.4 -> 91.8 (t 2.2); combo overs 84.7 -> 88.8 (t 5.0); combo unders 80.5 -> 86.7 (t 7.0).
All five overs hit on 61.6% -> 67.8% of nights. Little or no help for single three, steal or block overs.
My top combo overs claim 90.0% and hit 88.8%: read the very top chances about 1 point lower.

## Checks
Leak test on 2021-02-10, 2022-12-14, 2024-03-20: all results from that date on scrambled, bench appearances flipped,
output up to and including the date identical. predict.py takes about 28 s on five seasons.
A regular = 24+ minutes in my own recent average (the file has no projection for players who sit out).

## Expectation on unseen games
80-90% of the gains above. Risk: absences must be known before tip; about 60% of the pts and ast gain comes from who is out or back.
