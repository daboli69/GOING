# Agent C: machine learning on everything, and working backwards from winners
## Answer
- New highs come from who is NOT playing. With 2+ regulars out, players set new highs 513 times against 328 expected (1.56x); with 3+ out, 175 against 88 (2.0x). It held in all six seasons.
- With no regular out: 400 against 566 (0.71x).
- Nothing tells us which long shots win beyond what `final` already says, so lead = 0 for everyone.

## Frozen model (predict.py)
Seven inputs, logistic, shrunk (ridge) and then multiplied by 0.9. Strength per typical step, all together, before the 0.9:
- Offense left by regulars out +0.21; offense still in from regulars -0.22 (two sides of one thing)
- Opponent plays fast games +0.14
- Threes made above a normal 36% this season -0.14 (hot shooting already lifted the high)
- Role (possessions used per minute), last 5 games against season +0.13
- Season average above last season -0.13
- Last 5 games lopsided +0.12
The signs held in each season 2019-2024, except about zero: threes and role in 2020, last-season gap in 2019 (no earlier season in the data).

## Walk-forward (each season scored from earlier seasons only)
Gain in log loss over base (4,544 in total for 2020-2024): 157.6, t 8.5 by date (about 3.5%).
By season 2020..2024: 18, 28, 43, 32, 36. Calibration slope 1.05, 0.95, 1.19, 1.02, 1.14.
Boost above +0.6: 237 new highs against 101 by base (2.4x). Boost below -0.6: 54 against 123 (0.44x).
Caution: I chose the seven inputs after seeing all six seasons. Honest checks without that choice:
picking inputs from earlier seasons only gave 108-133 (3 or more inputs); all 136 inputs with heavy shrinkage gave 153.

## Did machine learning beat the simple model? No
- Shallow boosted trees on everything: 136-142. Trees on the seven inputs: 137-146. Trees on top of the seven: 151-161.
- 18 "regulars out times something" interactions: 156-162 against 158. Nothing worth keeping.
- Averaging the seven-input model with the all-input one: 166. A small gain, not worth 136 inputs.
- Permutation importance, positive in every later season in both methods: only regulars' offense still in. Next, in most seasons:
  opponent speed, last-season gap, lopsided games, own share of the offense, threes.

## Working backwards from long-shot winners
14,695 long shots, 185 winners against 171.5 expected by `final`; 102 of the 185 also set a new high.
- About 138 inputs compared, same nights, given `final`: 4 passed |t|>2, about 5 pass by luck. Biggest t 2.6, where luck gives a median best of 2.6.
- Winners looked like the others: 0.99 regulars out against 1.02; same rest, home share, total, form and minutes.
- Winners who set a new high mostly just had a lower high to beat. That is arithmetic, not a lean.- My boost used as a lead: strength 0.15, t 1.0, sign flips between seasons. Long shots with a boost above +0.5: 25 wins
  against 18.2 expected, but 0 against 5.2 in 2022. Not enough, so lead = 0.
- For players above 4%, boost points slightly the wrong way (t -0.7 to -1.7). Do not add boost to `final`.
- Regulars out moves new highs a lot and wins hardly at all, because `final` already counts it (2+ out: long shots 45 against 44.8).

## Popular ideas that did not matter (new highs / expected)
Hot last 5 games by 4+ PRA 1.13x alone, little left in the full model; back-to-back 1.07x; home 1.04x; minutes rising 1.08x;
big favorite 0.85x and unstable; high set in overtime 0.91x; stale high of 30+ games 0.83x (wrong way);
playing a former team 0.70x (small sample, wrong way); opponent missing 3+ regulars 1.02x; past results against this opponent, nothing;
own output in earlier games without the same teammates, nothing beyond the regulars-out count; "newly out" is no better than "out".
Volatile scorers 1.24x and last season's high 8+ above this one 1.14x are mild and added nothing walk-forward.

## Count of everything tried (about 940)
139 single inputs; 7 first models; 9 nested pickings; 15 input sets; 18 interactions; 8 tree or averaged models;
about 690 winner tests (five scans of about 138); 9 boost-as-lead tests; 36 plain-rule leans plus 6 written up.
The main finding (t about 15 as a single input) survives any correction. The weaker five inputs (t 4 to 6 jointly) also do.

## Leak test
All results, box stats and starter flags scrambled from 2019-12-10, 2022-01-15 and 2024-03-20 on: output identical up to and including each date.
From tonight's rows only "did this regular play or not" is read. A late scratch, or a regular who sat by coach's choice, counts as known.

## Expectation on unseen games
Gain of 2 to 3.5% of base log loss, roughly 20 to 35 a season. Two or more regulars out: about 1.4x to 1.6x new highs.
A 5% chance becomes about 8%, still far from likely. No edge on who wins the night beyond `final`.
