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
