# FBS v2 pre-registration (written 2026-12-19, before any v2 model, trend or weather result was computed)

## Question
Can GOING FBS forecast college football games more accurately than the live v1 ensemble (score-only Elo, power
and offense/defense ratings), and does anything it or the FBS Trends produce beat the betting market?

## Raw data
- Every play since 2014 from the public `espn_cfb_pbp` release files (expected points added per play, success,
  explosive plays, havoc, turnovers, garbage-time flag, special teams EPA, player ids and yards). `pbp.py`.
- ESPN's scoreboard (neutral site, venue, indoor flag, conference game) and ESPN's odds feed: every listed book's
  closing spread and total (median), and the opening line ("Opening" book on older seasons, each book's open on newer).
  `lines.mjs`.
- Returning production derived from the play files: the share of last season's passing, rushing and receiving yards
  gained by players who record a play for the same team this season. Limitation, stated now: appearing this season
  is known only after the fact for players hurt in camp; preseason rosters give nearly the same information.
- Observed hourly weather at the venue city (Open-Meteo archive) at kickoff, outdoor games only.
- Not available from public sources without a login, and so not used: recruiting rankings, coaching changes, injury
  and opt-out reports.

## Splits (fixed now)
- 2014: warm-up only (ratings and priors need a season behind them).
- 2015-2023: development. Every setting is chosen here with walk-forward forecasts (each game forecast from earlier
  games only).
- 2024, 2025 and 2026 through Dec 18: holdout, scored once with the settings frozen at the end of development.
  Postseason games are included and also reported separately.

## Candidate model (v2)
1. Opponent-adjusted offense and defense ratings from non-garbage plays (EPA per play, success rate, explosive rate),
   ridge regression, recent games weighted more, special teams EPA per game added.
2. Preseason prior: last season's final ratings shrunk toward the mean by an amount that depends on returning
   production; a Kalman-style update moves from the prior to this season's ratings as games are played.
3. Margin = regression of final margin on the rating differences and home field (fitted on development only).
4. Totals = pace (plays per game for both teams) times points per play from the offense/defense ratings.
5. Market-anchored layer: regression of the closing spread on the opening spread and (v2 margin - opening spread).
6. Bowl games: the same model plus an indicator, reported separately.

## Tests on the holdout (each game counted once)
- H1 Margin accuracy. v2 vs v1 mean absolute error on final margins. Diebold-Mariano test on the per-game absolute
  error difference. Pass: v2 lower, one-sided p < 0.05.
- H2 Closing value (spreads). Games where |v2 margin - opening line| >= 3. Value = how far the line moved from open to
  close toward v2's side, in points. Pass: mean > 0 with t >= 3.
- H3 Against the close (spreads). Games where |v2 margin - closing line| >= 3, bet v2's side at -110. Pass: lower end
  of the 95% interval above 52.38%.
- H4 Totals. (a) v2 total MAE below v1, Diebold-Mariano p < 0.05. (b) Closing value on totals with |v2 - open| >= 3,
  mean > 0 with t >= 3.
- H5 Winners. Log loss of v2 win chance below v1's, reported beside the market's no-vig moneyline.

Multiple testing: Benjamini-Hochberg at 5% across H2, H3 and H4b (the betting claims).

## Trends (FBS Trends engine, unchanged)
The engine is re-run week by week from 2016 on using closing lines from `lines.mjs`; each week's trends are mined from
earlier games only, so every published trend is graded after it was found.
- T1 Do published trend sides cover? Top trend per game and all trends, by market (spread, total, moneyline).
  Development 2016-2023, holdout 2024-2026. Pass: holdout win rate lower 95% bound above 52.38% (spread, total) or
  positive moneyline profit with t >= 3; BH across the markets.
- T2 Value beyond the line. Logistic regression of the cover on the trend's shrunk record (empirical Bayes toward
  50%) with the spread size as a control. Pass: trend coefficient positive with p < 0.05 on the holdout.
- Trends that fail stay on the page as information with their measured record; only passing trends may feed the
  model or be called plays.

## College weather (the NFL angles)
For outdoor games with observed weather: rain (50%+ chance is a forecast idea; here 0.1+ inch in the game window),
wind 20+ mph, 20°F or colder, snow. Outcome: final total minus closing total, and Under rate.
- W1 per condition: mean residual below zero with t >= 2, BH across the four conditions. Pass -> confirmed for college
  (with the college size of effect). Fail -> the NFL angle is shown as untested or dropped if the college sign is
  opposite. Observed weather is known better than forecasts, so a pass is an upper bound on a bettable effect.

## Ship rules
- v2 replaces v1 on the page only if H1 passes.
- Anything is called a play only if its betting test (H2/H3/H4b, T1/T2, W1) passes after BH.
- A forward test starts with the 2027 season on the same rules, whatever the holdout result.

## Addendum (2026-12-19, after the line download and before any test): opening-line coverage
ESPN's feed has opening lines for 2014-2016, part of 2023 (382 games) and every holdout game (2024-2026), but none
for 2017-2022. The market-anchored layer (item 5) and the closing-value tests (H2, H4b) are therefore developed on
2015, 2016 and 2023 only. All other development uses 2015-2023 as planned. The holdout is unchanged.

## Addendum 2 (2026-12-19): data fix and one re-run of the holdout
After the first holdout run (and the trend mining had begun) a schedule bug was found: ESPN's postseason scoreboard
query without a week returns the whole calendar year, so in 2014-2023 about 400 games a season were labelled as
postseason and January bowls were filed under the following season. The query now asks for postseason week 1 and keeps
only events of the requested season and type. The data were rebuilt and the holdout evaluation re-run once with the
settings left exactly as frozen (no re-tuning on the corrected development data). Both runs are reported.

## Addendum 3 (2026-12-19, before the forward test logs its first game): forward test rules
- Starts 2026-12-19 (bowls) and continues through the 2027 season. Each game is logged once, the first time GOING
  publishes a v2 forecast with a line at least 2 days before kickoff, at that line.
- Bets: |v2 margin + logged spread| >= 3 (side v2 favours) and |v2 total - logged total| >= 3.
- Graded against the last line GOING saw before kickoff (the close) and the final score.
- Judged separately for spreads and totals after 300 bets each: pass if the mean move of the line toward v2
  (closing value) is above 0 with t >= 3. The record at the logged line is reported beside it.
- The page tags a gap "Early-line play" only while the line is unchanged from the first line GOING saw, that line was
  first seen 3+ days before kickoff, and kickoff is more than a day away.
