# Team B: minutes, roster and role tonight
25,928 rows with projection 25+, seasons 2019-24. t values are clustered by date.
## Warning for every team: "who plays tonight" can leak the result
Deep-bench men play in blowouts and sit in close games. Counting a 10-14 minute man as "out" looked brilliant
(share explained went from 2.8% to 3.8%), but it was mostly hindsight: his absence goes with a closer final score.
Check: final margin against freed shots by the missing man's normal minutes (leakcheck.py; spread held fixed):
8-10 min t -29, 10-12 t -25, 14-16 t -15, 18-20 t -8, 22-24 t -2.5, 24-28 t +0.4, 28+ t +0.4.
So only team-mates averaging 24+ minutes count as out here. The shuffle leak test does NOT catch this.
Anything that counts who plays, on either team, needs the same cut-off.

## Variants tried: about 171
98 single features; 22 plain yes/no rules; 10 other minutes cut-offs or bands and 1 "starters too" version;
15 model set-ups in the first round, 10 in the second, 3 final; 3 interactions; 3 minutes models; 6 lead strengths.
False discovery rate over the 98 features: 80 are under 5%, but most say the same thing (who is out).
Final features were picked after seeing all six seasons, so the test numbers below are slightly kind.

## What held up (in the same direction in all six seasons, see leans.csv)
- Shots freed: regulars out tonight compared with how often they were there in the games behind the projection.
  15+ possessions freed: +3.1 PRA (top ten +2.8). Squad fuller than lately: -1.9.
- Little help (his best three team-mates' projections add to under 65): +2.4. Loaded team (90+): -2.2.
- His own shrunk record with tonight's missing men out: +2.2, and +1.1 (t 5.9) beyond freed shots and help.
- First game back after 4+ missed: -3.6. The cleanest separate fade. Games 2-4 back: -0.6, not reliable.
- Overtime in his last five: -1.2, because it inflates the average. Recent minutes cut short: +1.2 (not in the 8).
- Coming off the bench: -3.6 (few top-ten cases, n 49).
Many of these overlap: "little help" adds nothing once shots freed is known (as yes/no rules). Do not add them up.

## Popular ideas that did not matter
- WHICH team-mate is out: once total freed shots are known, ball handler (+0.1), rebounder (+0.1), shooter (+0.2)
  and big man add nothing; the top user adds a little. Freed rebounds and assists add nothing over freed shots.
- Newly out or long out: no difference once compared with the games behind the projection.
- Foul trouble, fouls per 36, early exit last game, minutes trend over the last three: nothing.
- Coach's rotation size: nothing alone, small (-0.3 per one spread) with the rest held fixed.
- Heavy minutes last three games: -0.9 then -0.1; gone in the newer half.
- Minutes lost in blowouts x tonight's spread: worked 2019-21, zero 2022-24.
- New team after a trade: -5.5 then -0.2; not stable (n 162), left out.
- Unchanged starting five, first or second option: explained by who is out.
- Minutes model: average miss 3.81 -> 3.70 minutes. Tonight's minutes are only a little easier to know.
- Boosted trees were worse than the plain linear fit.

## Frozen
Linear ridge fit on 18 features (weights hard-coded in predict.py, fit on 2019-24), shrunk x0.9, capped at +-7.
lead = 0.10 x edge; best walk-forward value was 0.15, 0.10 is the cautious choice.

## Walk-forward, each season 2020-24 predicted from earlier ones
- Share of the miss explained 3.7% (top ten 3.5%). By season 3.3, 3.3, 5.4, 3.4, 3.4.
  Slope of result on the unshrunk edge 0.92 (t 28), top ten 1.02 (t 16).
- Top ten, edge +1.5 or more: beat projection by 2.3, 2.3, 4.2, 3.0, 2.3. Edge -1.5 or less: -2.4, -3.7, -1.8, -3.0, -4.2.
- Leading the night, top ten: edge +1.5 or more led 164 times against 110 from `chance`; the middle 399 against 337;
  edge -1.5 or less 60 against 71. Better fit than `chance` on average (t 4.3), but nothing in 2023.
- Highest-rated player led 25.8% of 718 nights against 24.4% for `chance` alone: too small a gap to prove.

## Leak test
leaktest.py shuffles all results on and after four dates (one each in 2019, 2021, 2022/23, 2024): output up to and
including the date is identical, later rows change. Run time 22 seconds on six seasons.

## Expected on unseen games
About 3 to 3.5% of the miss explained, top-ten players with edge +1.5 beating projection by 2 to 3, and those at
-1.5 falling short by about 2 to 3. One night still swings by about 9 PRA. A small rise in leaders, perhaps not visible in a season.
Needs the real injury news: before late scratches are known the edge is worth less.
