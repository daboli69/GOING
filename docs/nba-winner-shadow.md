# NBA winner shadow trial

Protocol `nba-winner-equal-weights-2026-12-02-v1` starts with the December 2, 2026 Eastern slate. GOING UP's published stack is the champion. Equal weights means the arithmetic average of the same six saved probabilities.

## Capture and settlement

GitHub Actions polls around game windows. Each game freezes at its published scheduled tip minus 60 minutes. Use only revisions observed by then. Freeze the observed ESPN schedule version, original forecast saved time, feed generation and observation times, Git commit and timestamp, model version, all six probabilities, and the exact paired BALLDONTLIE prices with vendor publication and capture times. An individual quote can be up to 90 minutes old at the cutoff. Use the median of the offered no-vig book probabilities for DraftKings, Fanatics, FanDuel, BetMGM and Caesars. No opening, closing or single-sided substitutions.

Elo starts at 1500, with K=20, a 65-point home advantage, 25% offseason reversion, and the 2025–26 regular season warm-up. Prior results become usable at six hours after tip at the earliest. For trial results, the collector must also have observed the final before the forecast cutoff. The collector records blocked feeds, missing cutoff inputs, and rejected schedule changes. It seals missed games after the cutoff without backfilling their forecasts or prices.

Final scores are stored in a separate ledger and signed off after matching ESPN and BALLDONTLIE final scores, team identities and scheduled starts. A disagreement stays pending for up to seven days, then gets an explicit exclusion. Schedule changes after a game is sealed are also excluded. The source forecast contains its original saved timestamp but omits private training-input timestamps from the local lab.

Only the dedicated `nba-winner-shadow-records` branch receives data. Capture, historical Elo and settlement records are encrypted at rest. Standard output contains only progress counts, feed status, and the final research summary once scored. A local export can be made with the already configured credential using `node scripts/nba-winner-shadow.mjs export path/to/ledger.enc output-directory` and the matching encrypted files `elo.enc` and `settlements.enc`. Keep the plaintext export local.

## Locked stopping rule

Evaluate exactly once at the end of the first chronological, fully accounted-for slate that reaches **at least 200 matched finals on at least 30 slates**. Include the full boundary slate and only games with all four probability estimates. Wait for any earlier pending eligible settlements. Match dates use Eastern time. Missing quotes, unavailable forecasts, and unconfirmed results stay visible in the coverage ledger. Capture stops when the report is stored.

Report paired Brier score and log loss for all four forecasts with 10,000 slate-block bootstrap draws and 95% intervals. Report each method's 70%+ calibration and sample size. Equal weights clears the research gate when its Brier improvement is at least 0.005 and the upper bounds of both paired loss differences are below zero. The trial has no model promotion step.

## Change of price source, December 27, 2026

The BALLDONTLIE subscription ends January 1, 2027. From this change, game listings, final scores and moneylines come from PropLine (`propline:` ids). The books, the 60-minute cutoff, the 90-minute quote age, the weights and the stopping rule are unchanged. PropLine lists the actual start time, so the scheduled tip comes from ESPN when both list the same teams within 45 minutes. On 13 games from December 25 and 26, every PropLine final matched ESPN. PropLine does not mark the NBA Cup final, which has already been played this season.

The ledgers are encrypted with `BALLDONTLIE_API_KEY`. Keep that repository secret saved until the trial has reported, or the records cannot be opened.
