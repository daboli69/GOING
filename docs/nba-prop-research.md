# NBA prop research pilot

## Design

The study collects opening offers for two NBA games per requested slate in November 2026. A fixed hash of the NBA game ID chooses games without outcomes, rankings, or prices. November 1–15 is the earlier period. November 16–29 is the holdout. October data is eligible as player history. This is a research sample and the admissions file for live recommendations remains separate.

For each player, game and market, pick one pregame threshold before looking at the outcome. Prefer a contemporaneous two-sided opener from the same book, then pick the threshold closest to even odds. For one-sided markets, use the milestone closest to even payout. The opening timestamp sets the feature cutoff. Exclude pushes and cases without a verified statistical outcome or at least five prior appearances. These are statistical outcomes from official games. Sportsbook injury, cancellation and participation rules may lead to different ticket settlements.

The baseline uses up to 20 previous exact-line results and adds five observations centered at 50%, consistent with GOING’s existing form shrinkage. The minutes candidate weights those same appearances by closeness to a pregame minutes estimate based on the last five and the last 20 available appearances. Both versions have the same shrinkage strength. The PRA tracking candidate adds the player's prior potential assists and rebound chances. Historical game data has a minimum 30-hour lag from prior tip to the current opener, raised to 60 hours for tracking fields that can publish later. These buffers are conservative proxies since historical publication times for individual records are unavailable.

Official NBA final boxes establish full-game outcomes. First-quarter outcomes require agreement between BALLDONTLIE’s quarter stat and NBA play-by-play. The play-by-play counts are reconciled against that player’s full-game box, and BALLDONTLIE must record first-quarter playing time. The study leaves first-three-minute markets outside scoring until the clock boundaries and participation rules are independently verified.

Before viewing results, a candidate must have at least 60 held-out player offers and eight held-out slates, improve both Brier and log loss in the holdout, and show improvement in earlier Brier. The upper bootstrap bound on paired Brier difference must be below zero after adjustment for seven minutes-model market comparisons. The bootstrap resamples whole slates to preserve correlations within each slate. A de-vigged sportsbook benchmark is reported for genuine two-sided prices on the identical cases. One-way prices have no fair probability comparison.

Research requires the existing NBA GOAT account and never changes production formulas or publishes a sportsbook feed. The captured data can be evaluated offline:

```sh
node scripts/evaluate-nba-prop-pilot.mjs /path/to/sample.json .cache/nba-prop-results
```

The output includes all paired cases, model scores, slate uncertainty, and quote counts. This design tests prediction accuracy. It makes no profitability claim. [BALLDONTLIE NBA API](https://nba.balldontlie.io/) · [Official NBA results](https://www.nba.com/games)

## December 1 results

The collector obtained 37,690 opening quote sides for 40 games across 20 slates. It found 8,973 historical full-game player rows, 5,494 quarter rows, 6,551 passing-tracking rows and 5,768 rebounding-tracking rows. The official NBA comparison agreed on all 5,028 checked game-stat fields. The model comparison used 818 earlier cases and 806 later cases.

| Market | Later cases | Form Brier | Minutes Brier | Paired Brier change, 95% slate interval | Form / minutes log loss |
| --- | ---: | ---: | ---: | --- | --- |
| PRA | 37 | .2438 | .2432 | −.0006 [−.0075, +.0082] | .6805 / .6792 |
| Steals | 146 | .2367 | .2379 | +.0012 [−.0010, +.0035] | .6662 / .6691 |
| Blocks | 56 | .2441 | .2437 | −.0004 [−.0050, +.0054] | .6812 / .6796 |
| Double-doubles | 176 | .1002 | .1008 | +.0006 [−.0005, +.0018] | .3522 / .3537 |
| First-quarter points | 179 | .2456 | .2469 | +.0013 [−.0005, +.0029] | .6843 / .6870 |
| First-quarter rebounds | 144 | .2246 | .2227 | −.0020 [−.0042, +.0002] | .6423 / .6378 |
| First-quarter assists | 68 | .2405 | .2397 | −.0008 [−.0050, +.0028] | .6714 / .6696 |

- **First-quarter rebounds** had the best later result. The direction reversed between periods. Earlier Brier worsened by .0008. Later predictions averaged 40.8% against a 34.0% hit rate.
- **PRA** scored .2464 after adding the tracking inputs, above the .2432 minutes model and .2438 form baseline on the same 37 cases. A larger holdout is needed for a meaningful comparison.
- **Steals and blocks** both trailed the de-vigged opening prices where two sides were available. Steals scored .2539 versus .2273 across 62 paired-price cases. Blocks scored .2262 versus .2073 across 30.
- **Double-doubles** showed a calibration gap. The minutes model averaged 24.1% on 176 later offers that hit 15.3% of the time. A market-specific prior trained on separate earlier slates is worth a new held-out test. First-quarter points and assists have no repeatable improvement from minutes weighting.
- The capture included 3,614 first-three-minute sides that still lack independently verified settlements. There were 53 gradeable triple-double sides, too few for this study. The other three stat combinations had no opening entries in the sampled books.

No candidate met the preregistered promotion rules. The exact openings came from BALLDONTLIE, and this study does not verify current offers at either sportsbook. The historical artifact includes quote availability and individual cases needed to reproduce the analysis. [GitHub Actions capture and artifact](https://github.com/daboli69/GOING/actions/runs/46766782100)
