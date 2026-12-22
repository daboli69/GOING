# GOING FIGHTS: UFC model

The UFC feed, the ensemble and how it is graded.

The Pages refresh workflow publishes [ESPN UFC](https://www.espn.com/mma/) cards, results, fighter profiles and available moneylines and round totals. The fight card lists outcomes for recent events and shows scheduled bouts for upcoming cards. Tale of the Tape compares fighter attributes, career stats and the last five bouts in the archive. The feed excludes Contender Series and Road to UFC cards.

Ensemble Forecasts starts from the betting market and adds a fighter model where it has earned weight. The market chance is the median no-vig price across ESPN's sportsbooks. The fighter model is one regularized logistic model. It uses Elo (finishes move ratings 25% more than decisions), recent results against opponent strength, experience, layoffs, prior meetings, age on fight night, reach, height and stance, striking and grappling matchups, and results against similar opponents. The page also shows each of these groups as a separate component view.

Each year is scored by a fighter model fitted only on earlier years. A calibration step then maps those out-of-sample scores to outcomes, and the market blend is fitted the same way on earlier bouts with a closing line. When no price exists, the forecast is the calibrated fighter model alone. Every listed bout gets a forecast, including debuts. The Backtest, Against the Betting Market and Calibration tables show how the forecast, fighter model, Elo and market scored on the 2024–2026 test years.

Historical bout statistics and results back to 1994 come from the pinned [UFC Stats archive compiled by UFC DataLab](https://github.com/komaksym/UFC-DataLab/tree/8524e139a08384cff001c222db3b173e2a7a3776), with newer completed bouts filled from [ESPN FightCenter](https://www.espn.com/mma/). Fighters' records before 2020 carry over to their ESPN profiles by name. Birth date, height, reach and stance come from ESPN athlete profiles, falling back to the DataLab fighter file. The DataLab career averages are not used because they include later fights. Closing lines come from ESPN's odds feed (most bouts from 2020, about half of 2019). Bios and closing lines are cached once fetched, and each refresh fills at most 900 missing entries.

Pick Tracker captures the ensemble and Elo forecasts before the card starts, grades them by ESPN results, and counts hypothetical ROI where it captured a matching moneyline. Draws push, no contests and canceled bouts are void, and missing outcomes stay pending. Live ensemble tracking starts at deployment. Round totals are displayed for research.

For a local preview, run `npm run fights`, `node scripts/track.mjs`, and `npm start`.
