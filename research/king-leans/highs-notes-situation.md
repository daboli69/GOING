# Agent A: tonight's situation, one condition at a time
Sample: seasons 2019-24, proj >= 20 and gp >= 10, 38,661 rows, 1,390 new highs (base expects 1,390).

## Variants tried: about 294 in all
- 147 yes/no conditions, plus 17 cutoffs of the final ingredients
- 77 checks of a factor after allowing for teammates out
- 13 ways to size teammates out, 26 relief forms and add-ons, 9 shrink settings, 3 drop-one checks, 2 `lead` fits
With that many looks, |t| under about 3.7 is not evidence by itself. Conditions and forms were picked looking at all
six seasons; only the weights in oof.csv are walk-forward, so the oof gain is a little flattering.

## What held up (actual / expected new highs, 2019 20 21 22 23 24)
- 2+ regulars newly out (each missed 4 or fewer before): 278 vs 156. 2.11 2.14 1.94 1.86 1.53 1.50 (fading, still large)
- Usage out 20+ above what he is used to this season: 354 vs 193. 2.00 2.12 1.76 1.94 1.74 1.65
- 30+ above: 164 vs 71. Below 0 (team healthier than usual): 408 vs 604, under 1 in every season.
- What counts is the change. A regular gone 6-25 games with nobody newly out: 240 vs 242, nothing.
- Fast opponent (1.5+ possessions above average): 347 vs 286, 1.16 1.23 1.25 1.52 0.92 1.31. Slow: 171 vs 220.
  Opponent points allowed carries the same information; use one, not both.
- He himself just missed 3+ team games: 8 vs 21.6. Right direction in each season, but 8 events and it does not clear
  a strict correction for 294 looks. Kept because short minutes explain it, at half weight.

## Popular ideas that added nothing reliable once teammates out are counted
Same-position teammate out (rough ratio 1.42, t 0.8 after usage out), playmaker out for a playmaker, rebounder out for a
big, being behind a better player who sits (t 0.5), close game or blowout, underdog, back-to-back, rest, schedule load,
opponent regulars out, opponent star or best defender out, opponent recently giving up big nights, rematch or a loss last
time, late season. Defense against his position: t 2.0. Home: t 2.0. Opponent center out for a big: 42 vs 32, t 2.0.
Revenge game: 20 vs 29, wrong way. High total: t 4 alone, no gain after pace (2023 went the other way).
Combinations (out x close, x weak defense, x late season, x fast) are just the sum of their parts.

## Long shots (`final` 0.2% to 4%): nothing
185 led vs 171.5 expected. Of 118 conditions with enough rows, the best had t under 2, which chance alone produces.
Teammates-out 20+: 24 led vs 25.7. `final` already prices teammates out. Fitted lead weight on boost 0.04 (t 0.2), so
Long shots with boost 0.5+: 22 led vs 15.3, but 2023 alone was 10 vs 3.1; the next bin down was 11 vs 16.2. Noise.
lead = 0 everywhere. The boost says "new high", not "wins the night".

## Frozen rule
boost = 0.9 x (-0.2298 + 0.0288 x relief + 0.1189 x pace - 0.5673 x own return), capped at +-1.75
Relief = season usage a game of absent regulars minus its average over his games so far. Example: 25 relief, average pace,
gives +0.44, odds about 1.55x. Negative for a normal night because base already averages in the good spots.
Most of the gain is relief; without it the full-weight rule gains 18 instead of 118 log-loss units, without pace 103.
Frozen form (own return halved), walk-forward 2020-24: gain 116 (24 20 27 27 18), t 6.7; log loss 0.1425 to 0.1389.

## Not used, for the group
`final` relative to what `proj` alone implies still adds after this rule (t 6.9, walk-forward gain 116 -> 136).
It mixes trends and minutes, so it belongs with whoever covers form. It is the best add-on I saw.

## Expectation on unseen seasons
Same direction, smaller: teammates-out nights 1.4-1.7x rather than 1.8x; total gain about 15-20 units a season;
no improvement in picking the winner of the night. Relies on knowing late scratches before lock.

## Leak test
Shuffled results and box stats on and after 2019-01-15, 2021-03-20, 2022-12-07, 2024-02-10: rows up to and including
each date identical. Who among regulars played that day is read from did_not_play and row presence only.
