# GOING UP and GOING LONG reliability audit

Baseline `41ab47b` on November 30, 2026. The review follows published data, Suggested Parlays, and the two leg trackers. All patched browser checks ran against a local Pages build with public data or an explicitly identified fault replay.

## 1. Public data delivery

- The three latest successful workflows finished at 10:36:25, 11:08:11 and 14:08:36 UTC. The preceding successful run finished at 05:08:29 UTC. Finished-to-finished gaps reached **5 h 28 m** and **3 h** despite the intended 15-minute cadence. The failed 01:29 run hit the 100 MB Git limit on an NBA history file. The baseline already included the separate change that split that file. [05:08 run](https://github.com/daboli69/GOING/actions/runs/46357317180) · [10:36 run](https://github.com/daboli69/GOING/actions/runs/46401175567) · [11:08 run](https://github.com/daboli69/GOING/actions/runs/46406063957) · [14:08 run](https://github.com/daboli69/GOING/actions/runs/46435155265) · [Failed run](https://github.com/daboli69/GOING/actions/runs/46335163549)
- In the 14:08 run, the live-capture step ran from 14:07:28 to 14:07:33 UTC. The public snapshot reported **14:07:33.497 UTC**. The most recent of 293 NBA DraftKings main-line captures was **14:07:29.669 UTC**. The most recent of 86 NFL Kalshi captures was **14:07:30.755 UTC**. The NFL ESPN report timestamp was **14:07:22 UTC**, with an availability check at **14:07:30.635 UTC**. These files were read directly from the custom domain with a cache-busting request. [Manifest](https://goingplaybook.com/data/live/manifest.json) · [NBA quotes](https://goingplaybook.com/data/live/nba-main-lines-2026-11-30.json) · [NFL quotes](https://goingplaybook.com/data/live/odds-nfl.json) · [NFL availability](https://goingplaybook.com/data/live/nfl-availability.json)
- The public leg indexes reported **14:08:05.117 UTC** for NBA and **14:08:07.712 UTC** for NFL. Both values fell inside their corresponding capture steps. The contemporaneous health file also flagged 208 ungraded NBA props from 15 finals at least eight hours old. Index freshness and grading coverage are separate measures. [NBA index](https://goingplaybook.com/data/tracker/parlay-legs-index.json) · [NFL index](https://goingplaybook.com/data/tracker/nfl-parlay-legs-index.json) · [Health file](https://goingplaybook.com/data/health.json)

| Feed | Delivery target | How it is checked |
| --- | --- | --- |
| Public live manifest | Within 35 minutes | Public JSON with a cache-busting query. Older snapshots can request one recovery subject to the existing active-run and 45-minute cooldown checks. |
| NBA main and NFL prop prices | Within 35 minutes when offered and kickoff is within six hours | Match quotes to those fixtures and count games with fresh prices. No listed prices are reported separately. GOING's existing two-hour eligibility cutoff stays in effect. |
| NFL availability | Check within 35 minutes and source report within 180 minutes when kickoff is within six hours | Compare the upstream report timestamp and check timestamp independently. |
| NBA and NFL leg index | Within 60 minutes when a game starts within six hours | Compare the public index timestamp. Grading health still uses the existing final-game backlog checks. |

The previous watchdog could pass a fresh manifest while an individual source was delayed. Local fault replay reproduces that case and shows the source separately. The same replay confirmed an expired NFL quote retains its 03:00 ET source timestamp and is ineligible. Existing publisher fallback retains recent verified prices when requests fail. Stale prices can age out of the eligible board. The new deployment step polls the public URL until its live manifest and both tracker indexes are at least as recent as the artifact being deployed. Source delays surface separately from aggregate recovery.

Run `node scripts/watch-delivery.mjs --check-only` from another machine for a read-only probe. `node scripts/watch-delivery.mjs --verify-artifact` uses the expected timestamps in `dist/data`. The same GitHub scheduler still starts the workflow and its watchdog, so that scheduler can delay both. A first end-to-end production run of the new step requires approval to deploy.

## 2. Leg tracker

The captured archives contained 59,660 NBA quote rows and 7,285 NFL quote rows. I picked one hit and one miss in each of four recent finals per sport where exact player and market matching was possible. All 16 timestamped pregame records matched the ESPN final box score and archived grade. This verifies the sampled joins and grading. It gives no population accuracy estimate and does not validate pushes, voids, or the known grading backlog.

In a browser replay one NBA tracker shard returned HTTP 503. The baseline showed statistics from **57,661 of 59,660** expected rows. The patch showed **zero statistics** on that incomplete first load and restored all **59,660** after Retry. A separate test confirms that an already loaded complete snapshot stays visible, with its original age, during a later partial failure.

The summary compares Suggested against Other eligible, market and side, and NBA standard against alternate lines. The first 60% of dates form the earlier window and the remaining dates form the later window. All grouping uses the last verified pregame capture, where quote time precedes capture and capture precedes tip or kickoff. Pushes, voids, pending and unverifiable timestamps stay out of the binary analysis. On NBA's suggested cohort, the DraftKings record represents the builder quote where an exchange record refers to the same threshold. Brier scores and hit rates are separate from hypothetical flat-stake ROI. Each card opens the exact records for its period.

The following rows are descriptive. Each window needs at least 50 forecasted legs, 20 games, and eight distinct dated slates for a calibration finding. The interval clusters by date so multiple lines and related outcomes on the same slate are not treated as independent observations. NBA historical probabilities use the recorded pregame inputs and current probability function where the archive lacks a frozen estimate. New captures save the probability explicitly. Provider, market and line distributions differ between cohorts.

| Later window | Legs / games / slates | Hit rate | Mean estimate | Brier | Hypothetical ROI |
| --- | ---: | ---: | ---: | ---: | ---: |
| NBA Suggested, Nov 22–29 | 42 / 29 / 7 | 57.1% | 63.8% | 0.2530 | −4.1% |
| NBA Other eligible, Nov 22–29 | 1,127 / 33 / 7 | 81.4% | 70.3% | 0.1518 | approximately 0% |
| NBA Standard, Nov 22–29 | 123 / 30 / 7 | 56.1% | 61.6% | 0.2495 | −2.9% |
| NBA Alternate, Nov 22–29 | 1,046 / 32 / 7 | 83.4% | 71.1% | 0.1444 | +0.1% |
| NFL Suggested, Nov 25–29 | 11 / 11 / 4 | 54.5% | 71.3% | 0.1969 | −25.0% |
| NFL Other eligible, Nov 25–29 | 86 / 13 / 4 | 82.6% | 79.1% | 0.1214 | +10.7% |

Every row is **too little data** for a validated strong or weak calibration finding. Among these observations the higher alternate-line hit rate came with essentially flat hypothetical returns. The data does not justify changing ticket selection or forecast formulas.

### Follow-up on the NBA grading backlog

The 208 pending legs were DraftKings props on players absent from ESPN's final player rows. All 15 corresponding NBA official finals matched the ESPN fixture's scheduled time, teams, and score. The official inactive lists confirmed all 208 rows. This included Joel Embiid in Portland at Philadelphia, where ESPN omitted his player row. [NBA official final](https://stats.nba.com/stats/boxscoresummaryv3?GameID=0022600288) · [ESPN final](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910037) · [DraftKings participation rule](https://sportsbook.draftkings.com/help/general-betting-rules)

The fallback checks the official inactive list only for unresolved DraftKings legs from confirmed games. It matches the fixture and an unambiguous full name on the recorded team, checks for contradictions, and marks confirmed absences as void. Replaying the same captured evidence reduced this 208-row backlog to zero locally. The graded rows keep their original pregame capture, line, and price. Source failures or uncertain matches leave grades pending for a later refresh.

## 3. Shared UI

| Measured task | Baseline | Local patch |
| --- | ---: | ---: |
| UP Generate position on a 390 × 844 viewport | 938 px from top | 608 px |
| LONG Generate position on a 390 × 844 viewport | 1,270 px | 702 px |
| UP Leg history position on a 390 × 844 viewport | 3,109 px | about 1,429 px, with a direct jump and cohort records |
| LONG Leg history position on a 390 × 844 viewport | 3,793 px | about 1,402 px, with a direct jump and cohort records |
| LONG root width on a 1,440 px viewport | 1,583 px | 1,425 px content width with scrollbar, without horizontal page overflow |

Both builders produced and saved a two-leg ticket at both widths. LONG had one qualifying game during the check, so the same-game test used a two-leg ticket with the one-per-game setting off and previously saved legs permitted. Locking a leg and viewing a dated, quoted, officially graded tracker record were checked in the browser. Loading delays, zero-item archives, 503s, and artificially aged quotes are controlled replays, rather than claims about an outage at the time of testing.

- [Desktop before and after](flows-desktop.jpg)
- [Phone before and after](flows-mobile.jpg)
- [Desktop loading, empty, error, and stale states](states-desktop.jpg)
- [Phone loading, empty, error, and stale states](states-mobile.jpg)
- [Missing shard and recovery](recovery-mobile.jpg)
- [Saved tickets and exact record](tasks-mobile.jpg)

## Pregame-to-final spot check

All timestamps below are in UTC on November 29 except where the earlier quote and capture date is specified. The times are source quote, archived observation, and scheduled start, respectively. NBA players were matched by ESPN player ID. NFL stat records were matched by game and normalized player name in the corresponding official stat group. The captured lines and raw results were directly compared by side.

| League | Frozen leg | Quote / observation / start | ESPN / saved stat | Regrade / saved grade | Source |
| --- | --- | --- | ---: | --- | --- |
| NBA | Meleek Thomas Over 8.5 Points | 20:17:10 / 20:17:36 / 20:30 | 18 / 18 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910054) |
| NBA | Bobby Portis Under 5.5 Rebounds | 20:17:10 / 20:17:36 / 20:30 | 9 / 9 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910054) |
| NBA | Cam Spencer Over 4.5 Assists | 20:47:30 / 20:48:04 / 21:00 | 6 / 6 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910051) |
| NBA | Ty Jerome Over 1.5 Threes | 20:47:30 / 20:48:04 / 21:00 | 1 / 1 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910051) |
| NBA | Derrick White Over 1.5 Rebounds | 20:47:30 / 20:48:04 / 21:00 | 5 / 5 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910052) |
| NBA | Keldon Johnson Over 3.5 Rebounds | 20:47:30 / 20:48:04 / 21:00 | 2 / 2 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910052) |
| NBA | Ace Bailey Over 1.5 Assists | 21:07:09 / 21:07:40 / 22:00 | 3 / 3 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910053) |
| NBA | Oso Ighodaro Under 9.5 Points | 21:07:09 / 21:07:40 / 22:00 | 10 / 10 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910053) |
| NFL | Jordan Mason Under 59.5 Rushing | 15:37:49 / 15:38:20 / 18:00 | 58 / 58 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873084) |
| NFL | Kirk Cousins Over 249.5 Passing | 17:37:38 / 17:38:15 / 18:00 | 186 / 186 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873084) |
| NFL | Derrick Henry Over 49.5 Rushing | 17:37:38 / 17:38:15 / 18:00 | 83 / 83 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873085) |
| NFL | Derrick Henry Over 9.5 Receiving | 17:37:38 / 17:38:15 / 18:00 | 3 / 3 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873085) |
| NFL | Dohnte Meyers Under 2.5 Receptions | 17:37:38 / 17:38:15 / 18:00 | 1 / 1 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873087) |
| NFL | Samaje Perine Under 7.5 Rush Attempts | 17:37:38 / 17:38:15 / 18:00 | 14 / 14 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873087) |
| NFL | Deion Burks Under 19.5 Receiving | Nov 28 14:11:25 / Nov 28 14:11:57 / 18:00 | 17 / 17 | won / won | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873088) |
| NFL | Laquon Treadwell Over 19.5 Receiving | 17:37:38 / 17:38:15 / 18:00 | 12 / 12 | lost / lost | [Final box](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873088) |
