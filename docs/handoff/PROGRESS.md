# Progress log

Newest checkpoint last. Template fields follow the owner's brief.

## 2026-12-14T14:21Z | Claude (cloud session)

- Repository daboli69/GOING, main `f84c4e3`. The five PC-only commits were absent; work used main.
- Scope: read-only sections 2 and 3 of the brief.
- Done: diagnostic and replay; see `2026-12-14-ticket-ranking.md`. No holdouts opened.

## 2026-12-14 | Claude (cloud session)

- Scope authorized by the owner: fix the mixed-ticket comparison, push live.
- Change: `516b82e` (`site/parlay-core.mjs`, `site/nba-parlay-engine.mjs`, `test/nba-main-lines.test.mjs`), merged
  to main with these handoff notes.
- Tests: `npm test` 378 pass, 0 fail. Replay of 26 recorded menus: 0 tickets changed.
- Release note, pending because `site/releases.mjs` is only on the PC. Add on merge with the next version:
  "Suggested Parlays (GOING UP): when a ticket mixes Overs and Unders, GOING now compares candidate tickets by legs in
  the -190 to -700 range first, then by the estimated chance all legs hit. Before, a scoring shortcut could keep a
  slightly less likely ticket. Past tickets and tracker results are unchanged."
- Rollback: `git revert 516b82e`.
- Next: P0 grading and feed integrity items that do not overlap the PC-only commits.

## 2026-12-14T15:20Z | Claude (cloud session)

- Found: the six fixes proposed from the platform audit (NHL cutoff, CBB -110 default, SGP price identity and push,
  MLB doubleheader, NBA inactive backfill, sortable headers) were already on main in `556d7ef` (2026-12-11).
- Health feed at 2026-12-14T14:14Z: "NBA parlay leg tracker: 96 unresolved records across 4 confirmed final games".
  All 96 are DraftKings legs for six players missing from ESPN box scores: Terrence Shannon Jr. (401910095), Paul
  George, Payton Pritchard, Neemias Queta (401910098), Dylan Harper (401910102), Keegan Murray (401910103).
- Evidence: each is listed Inactive on the official NBA final scorer report (statsdmz.nba.com 20261212_MINPHX,
  20261213_BOSBKN, 20261213_LACSAS, 20261213_NOPSAC); finals match ESPN (131-119, 115-105, 111-106 OT, 122-110).
- Change: added them to `scripts/nba-inactive-backfill.mjs` (now one entry per player, so a game can have several),
  with a test in `test/audit-safety.test.mjs`. Replay on the tracker shards: 96 voided, 0 left pending.
- Not done here: automatic official-inactive grading. It exists only in the PC commit `e7a9e72`
  (`scripts/nba-official-inactives.mjs`); merge that rather than building a second one. Until then, new cases need a
  reviewed entry in the backfill list.
- Release note (pending, `site/releases.mjs` is PC-only): "Parlay Leg Tracker (GOING UP): 96 legs for six players who
  sat out on Dec. 12 and 13 are now graded void, using the NBA's official inactive lists. Other results are unchanged."
- Tests: `npm test` 379 pass. Rollback: revert this commit; the voided rows would need re-grading by hand.

## 2026-12-14T15:40Z | Claude (cloud session)

- Handoff P0 "honest ticket math": the shared Suggested Parlays summary (`site/parlay-ui.mjs`, used by NBA and NFL)
  showed "Combined line odds" and a gross return for every ticket. Books multiply leg odds only across different
  games, so for a same-game ticket that payout was not a real price.
- Change: new `ticketOddsLabel` in `site/parlay-ui.mjs`. Same-game tickets show "Leg odds multiplied" with "Not the
  book's same-game price: check the betslip" and no payout. Cross-game tickets keep "Combined line odds" and the gross
  return, now worded "if every leg wins at these prices". Test in `test/audit-safety.test.mjs`. `npm test` 380 pass.
- Release note (pending, `site/releases.mjs` is PC-only): "Suggested Parlays (GOING UP and GOING LONG): tickets with
  two legs from the same game no longer show a payout, because books price same-game parlays on the betslip. The
  multiplied leg odds are labeled as an estimate."
- Rollback: revert this commit.

## 2026-12-14T16:05Z | Claude (cloud session)

- Audit P1 "GOING Ladders": `gradeGoingWager` used the competition `endDate` as the settlement time and fell back to
  the time the grade was checked. ESPN NBA summaries currently omit `endDate` (checked on 401910098), so a result
  checked late could be stamped after the ladder deadline even when the game ended well before it.
- Change: `finalTime` in `site/going-ladders-data.mjs` uses `endDate`, else the last play's wall clock (NBA `plays`,
  NFL `drives.previous[].plays`), within tip..now. Only when neither exists does it use the check time, marked
  `settledFrom: 'Time checked'`. Saved wagers keep `settledFrom`, and the ledger then says "End time not reported, so
  the deadline is unconfirmed" instead of "After deadline". Test added to `test/going-ladders.test.mjs`.
- Not changed: the goal check in `site/going-ladders-core.mjs` still uses the stored time. Wagers already settled
  keep their stored time; nothing in saved history is rewritten.
- Release note (pending, `site/releases.mjs` is PC-only): "GOING Ladders: when ESPN doesn't report when a game ended,
  the settlement time now comes from the game's last play instead of when GOING checked the result. If neither is
  available, the ledger says the deadline is unconfirmed rather than marking the wager late."
- Tests: `npm test` 380 pass. Rollback: revert this commit.

## 2026-12-14 (commit f59ba0e) | Claude (cloud session) | branch claude/quant-foundation

- Correction to my own earlier entries: the checkpoint headings "15:20Z", "15:40Z" and "16:05Z" above were estimates,
  not recorded times. Commit times in `git log` are the authoritative times. From here on headings use `date -u` or a commit id. (The next heading was first written as "17:30Z", also an estimate; the system clock read 15:39Z shortly after. Corrected to the commit id.)
- Provenance defect confirmed (raised by an independent review): the 96 inactive voids from `ce99101` carry
  `resultSourceCheckedAt: 2026-12-14T15:05:00Z`, an estimate I entered, which is later than their `graded` time
  (14:39Z). The reports were actually downloaded at 14:33:55Z (BOSBKN, LACSAS, NOPSAC) and 14:34:02Z (MINPHX), from
  the saved files' timestamps. The five Dec 11 entries (17:08:04Z, graded 17:35Z) are consistent.
- Fix on the branch, not deployed: the backfill list uses the real download times, and
  `correctNbaInactiveProvenance` rewrites the stored check time on the 96 rows with an appended
  `corrections` entry (field, from, to, at, reason); results are unchanged. Replay on the tracker shards: 96 corrected,
  0 rows left with a check time after their grade. Test in `test/audit-safety.test.mjs`.

## 2026-12-14T15:42:09Z | Claude (cloud session) | branch claude/quant-foundation

- NBA opportunity model (C1-D) researched, validated and implemented on the branch; see
  `research/nba-opportunity/RESULTS.md` and `docs/handoff/VALIDATION-RESULTS.md`.
- Decision archive: `site/decision-archive.mjs` (schema going.decisions/1) and a hook in
  `scripts/track-nba-parlays.mjs` that appends the default Suggested Parlays menu for each slate to
  `site/data/tracker/nba-decisions-YYYY-MM-DD.json` whenever it changes: every eligible DraftKings main-line leg with
  price, estimate, rank score and position, the default ticket, and rejected legs grouped by reason. This fixes the
  replay problem in `2026-12-14-ticket-ranking.md` (rebuilt tickets matched only 2 of 26 recorded ones) for future
  slates. Not deployed; the files start appearing on the tracker branch once the branch is merged.

## 2026-12-14T15:48:14Z | Claude (cloud session) | branch claude/quant-foundation

- Repository daboli69/GOING. Branch started from main `7a6c01d`; current head after this entry is on
  `origin/claude/quant-foundation`. Production: unchanged, not approved for deployment.
- PC-only work (Codex `3a3d7c1` and parents, `site/releases.mjs`, `scripts/nba-official-inactives.mjs`) is on
  none of the 105 remote branches; nothing here duplicates it.
- Done on the branch: tracker provenance correction; NBA opportunity model research (Tests A to D) and production
  module; decision archive; paired no-vig NBA estimate; Ladders 'unconfirmed' status; NFL chance evaluation.
  Results: `docs/handoff/VALIDATION-RESULTS.md`. Interfaces: `docs/handoff/ASTRA-INTEGRATION.md`. Next steps:
  `docs/handoff/QUANTITATIVE-ROADMAP.md`.
- Tests: `npm test` 389 pass, 0 fail.
- Untouched holdouts: NBA winner trial; all games from 2026-12-15.
- Pending What's New entries (add to `site/releases.mjs` on merge, one version):
  1. Suggested Parlays (GOING UP): hit chances for DraftKings lines now remove the book's margin using both sides of
     the line, so Over and Under chances add up to 100%. One-sided prices keep the old estimate. Past results are
     unchanged.
  2. GOING UP player projections: a new projection built from expected minutes and per-minute opportunities, which
     predicted points, rebounds, assists and threes better than season or recent averages in testing. It is a
     projection, not a betting edge. (Only once Astra shows it.)
  3. GOING Ladders: when the time a game ended is unknown, a win recorded after the deadline is shown as unconfirmed
     instead of missed.
  4. Parlay Leg Tracker: 96 inactive-player voids now show the time the NBA report was checked, with a correction
     note. Results did not change.
- Next task: merge the PC commits, then the NFL ranking change (roadmap REJECTED item 2).
- Commands: see `research/nba-opportunity/RESULTS.md` (Commands) and `npm test`.

## 2026-12-14T18:35:11Z | Claude (cloud session) | branch claude/infra-reliability

- Infrastructure assignment. Findings, ledger, architecture, deployment steps and remaining requirements are in
  `docs/handoff/AD-READINESS.md`. Verdict there: NOT READY until the Cloudflare scheduler is deployed with a token
  and observed for 7 days.
- Changed: `scripts/live.mjs` (manifest.feeds), `scripts/freshness-policy.mjs` (new), `scripts/watch-delivery.mjs`,
  `workers/freshness-watch/` (new, not deployed), `scripts/coverage-report.mjs` (new), `site/parlay-ui.mjs`,
  `site/nba-parlays.mjs`, deploy.yml run name for Cloudflare dispatches. Tests: `npm test` 400 pass.
- Pending What's New entry (unreleased): "Suggested Parlays (GOING UP): when prices are too old to use, the page now
  says so and shows their age, instead of suggesting that your filters removed every leg."
- Production: not changed by this branch. Codex branch and `site/releases.mjs` still unavailable on GitHub.

## 2026-12-14T18:50:32Z | Claude (cloud session) | branch claude/infra-reliability

- Owner asked to move everything off the PC. Added `cloud-labs/` (private labs repo template, one-time setup script
  `setup-going-cloud.ps1`) and a lab trigger in the Worker (13:07 and 21:07 UTC). This session could not create the
  private repository (GitHub API 403 for this integration) or reach the PC's lab folders (no shared folder), so the
  script does those steps on the PC. Open item: each lab's `going-daily.sh` refresh command, to be written once
  `daboli69/going-labs` is attached to a session. PowerShell was not available here to run the script; it was
  reviewed by hand.

## 2026-12-15 | Claude (cloud session)

- Scope authorized by the owner ("work on it all"): fair-price chain, calibration, source tracker, NFL opportunity
  model, news-timing study. Branch `claude/fair-price` from main `cbbd5d5e`; not merged.
- NBA props: distribution, probability at the exact line, walk-forward recalibration, fair odds, paired no-vig,
  edge at the listed price (net of Kalshi's fee). Columns on the props pages; page `up/fair-prices.html`. Raw model
  slope 0.49 at DraftKings lines; recalibrated 0.84 and still behind no-vig; no profitable edge size, so the
  minimum edge is unset. Forward tests F1-F4 registered (`research/fair-price/PREREG.md`), scored weekly by
  `.github/workflows/fair-price-forward.yml`.
- Source Tracker: `sources.html`, `docs/source-tracker.md`. Needs the owner to publish a Google Sheet and set the
  repository variable `SOURCE_SHEET_CSV`.
- NFL C1-NFL: pre-registered, Test A passes receptions, receiving yards, passing yards (2025, opened once); Test B
  behind Kalshi. Reference fair price in Suggested Parlays' Why panel. VALIDATION-RESULTS rows J, K, L.
- News timing: `research/news-timing/PREREG.md` (amendment 1 before any reaction). Job runs on the lab server weekly
  (going-labs `server/studies/news_timing.py`); 6 qualifying events so far; counts only until 20.
- Tests: `npm test` 414 pass, 0 fail.
- Release notes to add on merge (`site/releases.mjs`): "GOING UP props now show the model's fair price at tonight's
  line, the no-vig market and the edge at the listed price, with a calibration page explaining why these are fair
  prices rather than picks." "New: Source Tracker grades any account's picks on closing line value." "GOING LONG
  Suggested Parlays: each leg's Why panel shows the C1-NFL fair price."

## 2026-12-15 | Claude (cloud session) | outside sources as market signals

- Branch `claude/source-signals`. Pre-registration `research/source-signals/PREREG.md` committed before any post was
  captured; amendment 1 (asymptotic confidence sequences with a 50-post burn-in, chosen by simulation) also before.
- Capture (lab server, every 5 minutes): post links from the Source Tracker sheet's `post_url` column; publish time
  from the post ID; text from X's official embed endpoint; raw record with SHA-256; deletion checks for 7 days;
  optional X API intake if `X_BEARER_TOKEN` is set. Ledger committed daily to branch `source-ledger`.
- Grading (weekly): exact Kalshi strike per pick (NBA, NFL, MLB props), event study, follower and fade CLV at 1, 5
  and 15 minutes, placebo, calibration, empirical-Bayes shrinkage, BH, stacking; labels per PREREG. Report
  `REPORT.md` on `source-ledger`.
- Plumbing tested on real past markets (NBA graded; NFL and MLB matched, excluded by the no-quote rule). No real post
  captured yet: the sheet link must be in the server's `.env` as SOURCE_SHEET_CSV (the token cannot read repository
  variables).

## 2026-12-16 | Claude (cloud session) | outside sources on the site, anonymized

- Source Tracker page: "Outside sources as market signals". Sources are named only Source A to D (mapping in the
  server's `store/posts/aliases.json`, never in the repository). Counts by market (NFL anytime TD, NHL goals, NBA
  props, spreads...), graded and settled counts, hit rate beside Kalshi's chance at the post, follower CLV at 1/5/15
  minutes with always-valid intervals, placebo, calibration, verdict. No pick is shown.
- Server grades daily at 11:15 UTC (`scorecards.py`), publishes `scorecards.json`, an anonymized `REPORT.md` and the
  anonymized ledger to `source-ledger`; the deploy copies `scorecards.json` to `data/source-scorecards.json`.
- Fixes before any NFL or NHL pick was graded (PREREG amendment 4): probability-only anytime goal and TD picks use
  the 1+ strike; NFL props match the week's game; picks captured after the start are excluded under that reason;
  games are graded only after they start, and partial price histories are never cached. The server ledger lost 1,316
  lines from the discarded first capture run before its first commit (backup `ledger.before-cleanup.jsonl`).

## 2026-12-16 | Claude (cloud session) | Fanatics NBA Jackpot: promo rules and entry construction

- Promo rules on the page (5 entries, $100K FanCash split per winning entry, a void disqualifies); any injury tag
  keeps a player out; a five-entry plan with no shared players; entry value at the $5 minimum.
- Study `research/jackpot-construction`: Fanatics' board against Kalshi at the same minute shows builder legs cost
  3 to 10 times more win chance per unit of price than legs from +150 to +250; same-game legs of different players
  show no positive correlation. Best tickets are 3 cross-game legs from about -150 to +400.
- Jackpot legs now use measured per-book price curves (`bookChance`), not one flat margin.
- New archive of Fanatics' NBA prop board each deploy (tracker `fanatics-nba-props-YYYY-MM-DD.json`); forward
  tests A to C in `research/jackpot-construction/PREREG.md`.
- Players (research/jackpot-players): teammates-out and home/rest effects improve the C1-D projection out of
  sample; studs and data-criteria legs hit as priced; blended with the price the model earns a 16% weight. The
  Jackpot shows GOING odds vs book odds on every leg, a Studs tonight section, studs that never get filtered out,
  estimated Fanatics prices for Kalshi or DraftKings legs, and a running record. Fixed: the opportunity model file
  was lost between deploys (cache paths); Under legs got the Over's reference chance.

## 2026-12-17 | Claude (cloud session) | GOING UP: schedule spots, travel effects, Trends

- Travel, time zones, altitude and back-to-back order tested on player props (research/jackpot-players/TRAVEL_*):
  points and assists passed and are in the Jackpot projection; rebounds and threes failed.
- New pages: up/schedule-spots.html (tonight's teams by spot, with measured effects) and up/trends.html (situational
  trends from every game since 2022-23 with ESPN closing lines, graded nightly, Trend Builder).
- scripts/nba-trends.mjs runs each deploy after the tracker restore: adds newly final games with closing lines
  (tracker nba-trends-games-update.json), publishes tonight's trends, grades past ones (tracker nba-trends-published.json).
  Seed history: scripts/data/nba-trends-seed.json (5,315 games, backfilled from ESPN's odds API).
- Fix: schedule spots and B2B tags also read the ESPN game list, because the box-score logs can be a day behind.

## 2026-12-17 | Claude (cloud session) | GOING LONG: weather study and Weather page
- research/nfl-weather: pre-registered check of a published fantasy weather study on 3,259 outdoor games (2010 to
  Week 14 2026), IEM airport observations and archived GFS MOS forecasts issued 6+ hours before kickoff.
  Rain-forecast Under 209-150-4 (58.2%, +13.3% ROI, p .015); rain games finished 1.95 points under the total.
  Wind, cold and snow did not beat the total. 34 of 106 player cells passed. See RESULTS.md.
- site/nfl-weather.mjs (conditions, tested effects) and site/nfl-weather-effects.mjs (generated by params.py).
  Projections (props, Suggested Parlays) take the largest tested effect for the player's position and stat. The TD model
  trims each team's implied total by 0.98 in rain-forecast games and moves TD share by the tested TD cells; this replaces
  the untested +5% rush share and the parlay engine's untested weather lifts.
- scripts/weather.mjs now also records the window's highest rain chance, mean wind, low and snowfall.
- scripts/nfl-weather.mjs runs each deploy after the tracker restore: freezes forecasts at 6 hours and at kickoff
  (tracker nfl-weather-log.json), grades the rain-forecast Under from Week 15, writes site/data/nfl-weather.json.
- New page: GOING LONG > Previews > Weather (long/weather.html).
- Follow-up (same day): effects now combine GOING's estimates with the published study instead of a GOING-only pass/fail
  (research/nfl-weather/BLEND.md, blend.py, blend.json). Like-with-like check: 22 confirmed, 22 consistent, 0 conflicts,
  3 not checkable. site/nfl-weather-effects.mjs adds EFFECT_SOURCE and TOTAL_RESIDUALS (rain −2.44, wind 20+ −1.54,
  20°F −2.34, snow +1.63); the TD model uses the largest applicable one. Weather page shows study / GOING / combined.

## 2026-12-18 | Claude (cloud session) | GOING UP Fanatics NBA Jackpot v2
- research/jackpot-v2: pre-registered post-mortem, walk-forward replay since Nov 13, signal tests against the price,
  same-game pairs. The page's blend overstated its picks (legs hit 0.894 of stated over 26 nights, 0.764 in December);
  book chances held up (0.995). No same-game pair beats its prices. See RESULTS.md.
- Leg ranking now uses `legChance` (price + GOING projection + closing spread + back-to-back + game total); the page states
  the book's chance with GOING's beside it.
- scripts/nba-jackpot-freeze.mjs (deploy step before the pick record is saved): freezes the published entries with
  headless Chrome before the first tip, plus book-only entries from the same legs, grades them, tracks closing value.
  tracker jackpot-entries-DATE.json and jackpot-forward.json; shown in the page's Forward test box. Verdict after 30 nights.
- Fix: the Jackpot page crashed on slates with a schedule spot (missing import); test/undefined-calls.test.mjs guards it.

## 2026-12-18 | Claude (cloud session) | GOING LONG Weather section
- New GOING LONG nav group Weather: Weather Plays (long/weather.html, nfl-weather) and Weather Research
  (long/weather-research.html, nfl-weather-research). Weather Plays loads the NFL parlay data path for prop rows.
- site/nfl-weather.mjs: TOTAL_PLAYS / totalPlay (rain Under = Play; wind 20+ and 20°F Unders, snow Over = Leans),
  heavyRain/heavySnow notes. site/nfl-weather-article.mjs: the published study's findings as data.
- Weather Plays per game: spread and total, weather-adjusted total, the total play with its evidence, player prop leans
  (tested effect moves the projection 5%+ off the line on the weather's side), fantasy calls, and a forward record of
  every weather total play (scripts/nfl-weather.mjs: snapshot.play, playGraded, out.plays).

## 2026-12-18 | Claude (cloud session) | Public Site Updates
- site/updates.mjs: version history shown on updates.html, as "What's new" on the homepage, and as a once-per-version
  pop-up (localStorage suite:going-updates-seen). Footer link "Site updates". Rule for every agent in AGENTS.md.

## 2026-12-19 | Claude (cloud session) | Edge threshold, tracker t statistics, evidence levels
- site/edge-test.mjs: edge counts only past fee + half spread + measured model error (bandErrors from graded pairs,
  summaryError from totals, wide 8-point default when unmeasured). Used by the TD Board (tdLog), First Basket (fbLog),
  GOING GOAL props (goal-record byMarket) and GOING LONG Best Plays (unmeasured: default).
- track-core: edgeOverPrice, edgeT (game-clustered), picksNeeded; Pick Tracker shows them per group and overall.
- site/evidence.mjs + scripts/evidence.mjs (deploy step "Build evidence levels"): levels 1-4 per pick tool from the
  Pick Tracker's recommended picks (lean !== false), data/evidence.json, badge under each tool's title.

## 2026-12-19 | Claude (cloud session) | Edge v3: where the losses come from, Book Lag
- research/edge-v3 (PREREG, build.py, analysis.py, model.py, RESULTS.md): losses are the margin (2.8 of 3.2 points on
  NBA props), side selection about even with the close, timing nil. T1/T2 book lag pass (DraftKings +4.0 closing
  value t 7.4 takeable; holdout t 8.1); speed, market selection and early lines fail.
- scripts/book-lag.mjs (deploy step after the NBA leg tracker), site/book-lag-page.mjs, route nba-book-lag
  (up/book-lag.html). Forward record from Dec 19 in data/book-lag.json.

## 2026-12-19 | Claude (cloud session) | GOING FBS Ensemble Forecasts, FBS Trends, college weather
- scripts/fbs-history.mjs: every FBS game since 2022 from ESPN's scoreboard with DraftKings odds (core odds API).
  `--seed` rebuilt scripts/data/fbs-history-seed.json (4,547 finals); each deploy adds this season to
  site/data/college/fbs-history.json (kept in the college feeds cache).
- scripts/fbs-trends.mjs: the NFL Trends engine (publishCompact, split out of scripts/nfl-trends.mjs) on FBS games.
  site/nfl-trends.mjs takes a league (LEAGUES nfl/fbs); route fbs-trends (fbs/trends.html). FBS wording: division ->
  conference, playoffs -> postseason.
- scripts/fbs-ensemble-core.mjs + scripts/fbs-ensemble.mjs: margin Elo, ridge power ratings, ridge offense/defense,
  replayed game by game; inverse-MSE stack. Settings tuned on 2023-25, 2026 untouched: trails the close by ~1.6 pts
  MAE; spreads at 3+ gaps 47.9% in 2026. Shown as a second opinion, no plays. Route fbs-ensemble (fbs/models.html).
- College weather: venue city geocoded (Open-Meteo, cached in college/fbs-geo.json), kickoff forecast via
  scripts/weather.mjs kickoffForecasts (split out of nflWeather), NFL TOTAL_PLAYS applied and labelled untested.
- Deploy: "Refresh FBS history", "Refresh FBS trends", "Build FBS ensemble forecasts" before "Save college feeds".

## 2026-12-19 | Claude (cloud session) | GOING FBS v2 (play-by-play model, early lines, trend and weather tests)
- research/fbs-v2: PREREG (3 addenda), RESULTS. Raw: espn_cfb_pbp release files 2014-2026 (pbp.py), ESPN open/close
  lines (lines.mjs), Open-Meteo observed weather (weather.mjs). Model: model.py (opponent-adjusted ridge toward a
  returning-production prior; EPA, success, explosive, points, pace) + v1 Elo input (elo.py == JS eloModel exactly).
- Holdout 2024-26: H1 pass (12.67 vs 13.25 MAE), H2/H4b pass (line moves toward v2 from the open), H3 fails (49.7% vs
  the close). College weather W1: no condition significant. Trends: side_results.json.
- Production: scripts/fbs-v2.py (Python, imports research/fbs-v2 code; state scripts/data/fbs-v2-state.json; play file
  re-downloaded only when its Last-Modified changes; deploy step guarded to every 3 h). scripts/fbs-ensemble.mjs uses
  v2 when present, logs the early-line forward test (site/data/tracker/fbs-v2-forward.json; site/fbs-forward.mjs) and
  now runs after "Restore pick record". fbs-history keeps firstSpread/firstTotal/firstAt and refreshes current lines.
- Fix: ESPN postseason scoreboard without a week returns the calendar year; fbs-history and college.mjs now ask for
  postseason week 1 (and fbs-history filters by event season/type). Seed rebuilt.

## 2026-12-21 | Claude (cloud session) | Audit fixes and evidence boards
- NHL: api.nhle.com/stats now rejects the season and game-date filters (SEASON, GAME_DATE, CANONICAL_ORDER errors).
  scripts/refresh.mjs falls back to web-API club stats (season totals) and box scores (per-game rows);
  scripts/nhl-model-data.mjs builds the GOAL model's day rows from box scores (dayFromBoxscores: even-strength and
  power-play time split by each skater's own share from the seed state, 10% if unknown). The stats API is still tried first.
  Test: test/nhl-fallback.test.mjs.
- Freshness: a later day's prices that were never posted ('missing') are not stale (scripts/freshness-policy.mjs); they were
  triggering a recovery run every 15 minutes overnight.
- Labels: NFL Best Plays has no "Strong" tier and caps the shown edge (tool is level 2, CLV negative); TD Board, GOAL and
  NFL TD Jackpot pages state their record / failed forward tests; Book Lag's forward sentence is data-driven; Fanatics
  Jackpot terms date, NBA Fair Price and Target Odds empty states say what they wait on.
- Feeds: ladder-game-lines.json always published; NHL line files requested only if in the manifest; GTA status not
  requested after its window; nba-tracking-stats keeps the last snapshot instead of failing every run.
- New pages (deploy step "Build evidence boards"): best-bets.html (scripts/best-bets.mjs), long/teasers.html
  (site/teaser-core.mjs, scripts/nfl-teasers.mjs), long/prop-pattern.html (site/prop-pattern-core.mjs,
  scripts/nfl-prop-pattern.mjs), payout-builder.html (site/payout-core.mjs; FanCash pays winnings only). Homepage
  "Proven today" strip. Tests: test/evidence-boards.test.mjs.
- Menus: MLB hidden until 2027-03-20 (config offSeasonUntil), NHL promo entries merged, parlay pages in one menu.

## 2026-12-21 (evening) | Claude (cloud session): live-price quote book and Parlay Builder

- Cause of wrong parlay legs: auto tools priced from the archives (`tracker/fanatics-nba-props-*`, `parlay-legs-*`), which keep every row ever seen and only record changes, so lines a book had taken down looked live. Details and the cases found: `research/parlay-v2/RESULTS.md`.
- New: `site/quote-core.mjs` (gates and fair chance, tested in `test/quote-core.test.mjs` with a regression per failure seen), `site/ticket-core.mjs` (DP builder: highest chance that still pays, one leg per game, 3-cent cushion, per-leg price floors), `site/data-check.mjs` (season-wide and matchup verdict, a filter and second opinion, not a chance adjustment), `scripts/quote-book.mjs` (writes `site/data/quote-book.json`), `scripts/auto-tickets.mjs` (daily tickets, forward log `site/data/tracker/auto-tickets-log.json` on the tracker branch, graded against the NBA leg tracker), `site/parlay-builder.mjs` (page `payout-builder.html`, now titled Parlay Builder; the old Payout Builder is gone).
- Book Lag open flags (`scripts/book-lag.mjs`) are checked against the current Fanatics board and live DraftKings files and priced at the board's price; a flag the book no longer offers is dropped.
- Deploy: `quote-book` and `auto-tickets` run in "Build evidence boards", after the NBA leg tracker.
- Evidence: market chance is calibrated (Kalshi mid slope 1.04); season, last-10, venue, average-vs-line, defense-vs-position, pace and the old engine's reads add nothing beyond it (|t| under 1.3). The data check is set before its forward test and scored by verdict in the builder's record box.
- Open: NFL props have no Fanatics or DraftKings feed (Kalshi only); Fanatics lines between Kalshi strikes have no fair chance; an independent minutes-times-rate model for the data side.

## 2026-12-22 | Claude (audit follow-up, step 2)

- Pick record storage: `scripts/tracker-store.sh` restores and saves `site/data/tracker`. Each deploy stores a working copy on the draft release `tracker-working` (latest three kept). The `tracker` branch gets a commit after 4 AM, noon and 6 PM Eastern, or when the working copy cannot be uploaded. Between those times the branch is behind the site. If a newer working copy exists and cannot be read, the run publishes but does not save.
- Both leg trackers use daily files of at most 16 MB (`scripts/leg-tracker-storage.mjs`). `nfl-parlay-legs-YYYY-MM.json` is replaced by `nfl-parlay-legs-YYYY-MM-DD-NNN.json`.
- Published history is gzip. Read it with `scripts/read-data.mjs` (Node) or `get` in `site/ui.mjs` (browser), using `trackerFiles(...).file`. Tracker picks are stored as columns (`site/columns.mjs`), without loss. Measured on the December 22 record: 415.6 MB before, 138.9 MB after, of which 65 MB is the old NFL monthly files that the next save retires.
- The leg tracker pages read small daily summaries (`*-lite-*`) and fetch a day's full records only when a leg is opened (`site/leg-feed.mjs`).

## 2026-12-22 | Claude (audit follow-up, step 3: speed)

- Season archives: `scripts/build.mjs` writes a content hash for each file over 50 KB into every page (`#archive-versions`). `dataURL` in `site/ui.mjs` adds it as `?v=`, and `site/sw.js` keeps the file until the hash changes. It saves a copy only when the bytes match the hash. Tabs open longer than 20 minutes, and outside readers, use the plain address. Boards and forecasts that open pages poll are left out.
- Page-only code: `site/page-code.mjs` lists the modules one NBA or NFL page uses. `app.mjs` loads them with the page's data and the build preloads them. Call them as `pageCode[id].fn` after the page has loaded.
- Photos: `scripts/nhl-photos.mjs` matches NHL players to ESPN ids by name (806 of 916 on December 21). Players without a match, or who share a name, keep the NHL photo.
- `scripts/normalize.py` rounds EPA, expected pass rate and win probability to four places. The NFL 2026 archive goes from 1.45 MB to 0.85 MB compressed.
- The jackpot search gave the same tickets as before on 98 random slates, in 453 ms against 2,156 ms.
- Live NFL checks wait until the published injury report is ten minutes old, except within two hours of a kickoff.
- `fair-price-forward.yml` saves its weekly result to the `forward-results` branch, because `main` will take only tested pull requests.
- Not done: a price-only refresh every five minutes with an hourly full deploy. It needs a job on the lab server.

## 2026-12-22 | Claude (audit follow-up, step 4: layout)

- Menus: all sports use Forecasts, Matchups, Props, Parlays, Promos, Record (`menus` in `site/config.mjs`). `tabGroups` lists pages that share one menu entry. Pages were grouped, not merged, so no address changed and no redirect was needed. `test/layout.test.mjs` checks both.
- Filters: `trackFilters` in `site/app.mjs` writes changed filters to the address as `f.<name>=<value>`, and `linkedFilters` reads them. Values are limited to plain characters because views draw some of them into the page. Search text and game choices are left out.
- History: scroll position is kept in `history.state.y`. An open dialog has its own history entry (`dialog:true`), handled by one observer on `#dialog`.
- Phone filters: put `data-sheet="<number of changed filters>"` on a filter panel and `dressPage` turns it into a sheet.
- `placeFreshness` adds one "Prices, Model" line to NBA, NFL and NHL pages. Other sports have no shared price feed, so they keep their own times.
- Checked: all 118 pages at 1440, 820 and 375 px for errors, one title and sideways overflow.

## 2026-12-22 | Claude (audit follow-up, step 5: models, tools, tracker)

- NBA: the forecast page leads with the no-vig market chance from `market-watch/nba.json`. Calibration groups games by Eastern date.
- NBA challengers registered today, before any graded game: `nba-model:Average of six (challenger)` (plain mean of the six saved chances) and `nba-model:Injury report (challenger)` (the feed's official injury report research copy). Rule: compare each with the published combination on log loss, same games, once at 300 graded games. Replace the combination only if the challenger is better and the 95% range of the paired difference excludes zero.
- CBB: `withEnsemble` in `site/college.mjs` puts the ensemble forecast on Winner Forecasts. `cbb-baseline` is retired from capture; its open picks are still graded.
- NFL Prop Pattern: frozen December 22, one log row per play in `tracker/nfl-prop-pattern-log.json`, verdict at 300 graded plays.
- Jackpot test restarted December 22. A night counts only when the slate was frozen before its first tip and every leg is graded.
- Auto tickets: the first set per day, book and level is frozen. Tickets whose legs are all void are void.
- Book Lag: a flag counts as takeable only if the price was still seen 15 minutes later. Fanatics rows now carry `seen`.
- Ticket chances: `legFair` and `marketCap` in `site/market-chance.mjs` hold a ticket at or below the market's no-vig chance.
- Tracker: `clv` compares the closing price with the first price at the same line. Ensemble members are left out of headline totals. Grades stored before today are unchanged, so NFL players who did not play and were graded lost stay lost.
- NHL archive: `scripts/archive-guard.mjs` refuses a season that shrank. Power-play results come from the game summary, 60 games a run until the backlog is done.
- Ratings on NHL props, NFL Best Plays and First Basket are hidden. The tracker still records them.
- Not done: rerun the YARD backtest before April (its page now shows the warning).

## 2026-12-22 | Claude (audit follow-up, step 6: seasons and code health)

- Season dates: `site/season.mjs` replaces 12 separate calculations. The NHL now changes on September 15, because it opened on September 29 this year. `scripts/season-files.mjs` publishes an empty archive in a season's first 60 days when none exists yet.
- Storage: `local` returns the default when a saved value is damaged or of the wrong kind. `store` saves and warns once when the browser refuses. `keep` still throws, for callers with their own message. `test/views.test.mjs` fails if a page saves outside a guard.
- A missing NHL archive is now an error with a retry, not an empty slate. The NFL accuracy panel refreshes while the page is open.
- `site/views.mjs`: one table for the pages that load a feed and draw it. `load`, `render` and the refresh timer in `app.mjs` read it. The NBA, NFL, NHL, college and UFC dashboards keep their own loading code.
- GTA 6 page removed with its scripts, snapshot and deploy steps. Its address forwards to Site Updates. The last encrypted evaluation is an Actions artifact that expires on February 18, 2027; the code is in git history before this commit.
- Christmas Ladder: after December 25 the page shows the final balance and log. It leaves the menu, home page and tool list by itself.
- Tests: seasons, the view table, pages on an empty season, storage, and one tracker run from capture to grade without network. The NFL archive test now checks shape instead of one game's exact numbers.
- README split into `docs/models/`, with a new `docs/RUNBOOK.md`.

## 2026-12-22 | Claude (audit follow-up, step 7: DraftKings prices and GitHub cleanup)

- DraftKings NBA lines now come from BALLDONTLIE (`scripts/nba-book-lines.mjs`). GOING used to call DraftKings' own site, which its terms forbid. Compared on the December 22 slate (3 games): all 93 main lines present, 90 on the same line, 759 milestones against 762. The output format is unchanged. If any game cannot be read after a retry, the whole board fails and the last complete one stays.
- The deploy and `nba-main-lines.yml` pass the key to those steps. Without the key, local runs show no DraftKings lines.
- The deploy for #220 failed on a rewritten test that only runs with real data: it read the pass defender column instead of the receiver. Nothing was published. Run the suite against a real `site/data` before shipping a change to a data test.
- GitHub: 100 merged branches deleted (each is restorable from its pull request) and five old workflows disabled: jp-probe, NBA player prop research pilot, Audit NBA sportsbook coverage, Capture NBA winner audit source records, Deploy GOING NBA main-line Worker. Branches that were never merged were kept.

## 2026-12-22 | Claude (audit follow-up, step 8: lab server capture, source names, ESPN lines)

- ESPN now answers 400 to a scoreboard request with a range of dates. NFL and MLB lines for GOING Ladders had stopped updating; `scripts/live.mjs` asks for one day at a time. A test stops new range requests.
- Going-labs has a prop capture job for the server (`server/market-first/capture_props.py`): raw NBA and NFL boards every 5 minutes, closing prices, and a health file on the `prop-archive` branch. `scripts/health.mjs` raises an alert when that file is over 90 minutes old. It starts after the owner runs the "Lab server" workflow with task `install`. No live request to the provider has been made from it yet.
- Kalshi: NFL ladders added (stored in `kalshi-nfl`), and both leagues now run to 4 hours after the start.
- Source names: `SOURCES.md` removed here and names taken out of the pre-registration. The code moved to going-labs `server/source-signals`. Four files in `research/source-signals/network` still name sources here, because the server runs this copy until `install` is run. Delete everything in `research/source-signals` except `PREREG.md` after that. Names also remain in git history.
- The YARD guide no longer describes half-Kelly staking. `scripts/build-yard-engine.mjs` drops those sentences and fails if hr-board adds new ones.
- Stale pages: right after a code deploy a browser could hold the old page and get new modules, so two builds ran at once and a page could fail to draw (seen live on the YARD guide). `reloadStalePage` in `site/ui.mjs` compares the two versions and reloads once.
- `main` now requires the `check` job from `verify-pr.yml` on pull requests. Administrators can still push directly.
- 248 NBA parlay legs from December 15 to 20 are ungraded: 16 players who appear not to have played. `scripts/nba-inactive-backfill.mjs` needs their official inactive reports.

## 2026-12-23 | Claude (cloud session): Book Lag alerts

- `scripts/notify-book-lag.mjs` runs in the deploy right after the quote book: posts new, verified Book Lag plays to a Discord webhook (`DISCORD_WEBHOOK_URL`) and optionally an ntfy push (`NTFY_TOPIC`). No secret set = dry run, never fails the deploy. State in `site/data/tracker/book-lag-notified.json` (tracker branch). Setup and rules: `docs/book-lag-alerts.md`. Tests: `test/notify-book-lag.test.mjs`.

## 2026-12-23 (later) | Claude (cloud session): faster Book Lag alerts

- Alerts moved out of the deploy into `.github/workflows/book-lag-alerts.yml` and `scripts/book-lag-alerts.mjs`: a two-minute loop during NBA hours, started by each finished deploy, one at a time. Announced plays carry over between runs in the Actions cache. Off until `DISCORD_WEBHOOK_URL` or `NTFY_TOPIC` is set. The deploy step that ran `scripts/notify-book-lag.mjs` was removed so nothing is sent twice.
- Not yet run against the live odds provider: its key exists only in GitHub Actions. Setup and limits: `docs/book-lag-alerts.md`.

## 2026-12-23 | Claude (cloud session): Fanatics NBA Jackpot v3

- `research/jackpot-v3`: replay on seven nights of real Fanatics prices. Tickets aim for +2200 (`jackpotTarget`), Fanatics prices expire after 90 minutes (was 6 hours), `nightPlan` prefers legs another book prices. Legs only Fanatics posts are graded from the player's actual stat (`actuals` in `scripts/nba-jackpot-freeze.mjs`). Forward test restarts Dec 24.
- Tested and not adopted: Kalshi midpoint as the chance, underpriced-leg picks, price-only tickets (still the comparison arm).

## 2026-12-23 | Claude (cloud session): Fanatics TD Jackpot refit

- `research/td-jackpot-v2` (rules committed before the fit). Anytime TD chances use the Kalshi ask as it is (`marketMargin.nflTd`), the joint model is unchanged, and the forward tests restart December 24 with errors clustered by game and pairs judged after scaling single chances.

## 2026-12-27 | Claude (cloud session): moneyline trend side

- `backs` in `site/nfl-trends-core.mjs`: a straight-up trend is judged against the market's expected win rate, not 50%. Before, a longshot trend that beat its price was published and graded as a bet on the opponent (4 graded NFL picks). NFL and FBS Trends share it.
- `TRENDS_VERSION` is 3, so the first deploy grades every stored week again for both leagues.

## 2026-12-27 (later) | Claude (cloud session): PropLine replaces BALLDONTLIE, NFL Book Lag, Price Finder

- `scripts/propline.mjs` reads every NBA and NFL sportsbook price (secret `PROPLINE_API_KEY`, 5,000 requests a day). DraftKings NBA lines, Fanatics NBA prices and Fanatics NFL Anytime TD prices use it and keep their output formats. Fanatics attempts and field-goal markets are no longer captured; no page read them.
- Alerts check NBA and NFL every minute; `NFL_ALERTS=off` drops the NFL. The two-feed audit mode is gone. Delivered alerts are settled through PropLine's bet tracking (`scripts/alert-record.mjs`).
- New pages: `long/book-lag.html` (`scripts/nfl-book-lag.mjs`; each finished game is replayed by `scripts/propline-replay.mjs`), `long/price-finder.html` and `up/price-finder.html` (`scripts/price-finder.mjs`). Rules and results: `research/nfl-book-lag`.
- The NBA winner trial reads games and moneylines from PropLine. Its records are encrypted with `BALLDONTLIE_API_KEY`, so that secret must stay saved until the trial has reported.
- PropLine's terms allow showing prices in a product but not publishing price history or bulk odds. Price Finder and NFL Book Lag publish short lists. The older public files (`quote-book.json`, the Fanatics NBA board, the TD price archive on `tracker`) are larger; ask support@prop-line.com whether they are fine.
- Off until the owner decides: the public verified record (`PROPLINE_RECORD_HANDLE`).

## 2026-12-27 (evening) | Claude (cloud session): Discord cards

- Book Lag alerts are Discord embeds, one card per sport (`CARDS` and `messages` in `scripts/book-lag-alerts.mjs`). The manual test run sends one sample card per sport.
- Every play has a label (`GRADES`, `grade`, `why`): perfect match, good match, mixed, conflict or no season data, best first. `scripts/alert-checks.mjs` publishes the season data for every tracked NBA and NFL line (`alert-checks.json`); the quote book it replaces here had only lines priced at build time, and no NFL. The label is not a tested edge.
- The matchup leads the label (`lean`, `matchup`): good and perfect need the opponent's rank for that position and stat to lean the play's way. `alert-checks.json` also has `nbaMatchups` and `nflMatchups`, which do not depend on the line.
- The season part of the label compares the hit rate with the price's break-even chance (`needs`, `record`), not the site data check's flat 55% and 40%. With the flat cutoffs all 41 alerts priced under 30% were conflicts. `site/data-check.mjs` keeps its fixed rule because its forward test is running.

## 2026-12-28 | Claude (cloud session): audit fixes, part 1

From a full audit of GOING UP and GOING LONG. This part is what mattered before the Week 16 Monday game.

- `scripts/track.mjs`: an NFL player missing from the play-by-play is graded from the snap counts (`gradeLeg`): zero if he played, void if not. The old rule voided every such pick after four days, which removed Over losses. Zeros saved without a source are checked again each run (3 old losses became voids). `normalize.py` keeps players the snap source labels HB.
- NFL Prop Pattern is 34-43 in its forward test, about 12 points behind the price. `patternBehind` (30+ graded, behind the price) takes its plays off Best Bets, the Payout Builder and the home strip. The rule is unchanged and keeps logging to 300.
- Same-Game Parlays use `ticketChance`, like Suggested Parlays. Anytime TD legs use the `nflTd` margin everywhere.
- `correlation`: a QB's attempts or completions and a teammate's carries or rushing yards conflict on the same side (36% to 41% same side, about 260 pairs each, 2026 season).
- `bookQuotes` names each quote's game and `gate` compares only inside it. Before, an alert could compare next week's price with this week's Kalshi line.
- A first-half or quarter prop whose text says so is dropped even when the provider leaves `period` empty (`periodProp`).
- `readDraftKingsLines` returns an empty board, not a failure, when the provider answered and the next game is 8+ hours away. The `nba-main-lines` job failed every night after the last tip.

## 2026-12-28 | Claude (cloud session): audit fixes, part 2 (NFL)

- Playoffs: `normalize.py` admits WC/DIV/CON/SB for the current season as weeks 19 to 22 (`nflWeekName`). Checked on the real 2025 files. Sleeper's playoff week numbers (`sleeperWeek`) could not be checked against past data; look at the projections on about January 12.
- `scripts/nfl-kickoffs.mjs` copies kickoff changes from ESPN into the live schedule. Week 18 games are `tbd` until times are set. Health reports an NFL schedule with no coming game.
- `site/nfl-official.mjs`: one definition of a carry, pass attempt and target. Against ESPN box scores the mismatches fell from 152 to 9 of 3,481; the rest are laterals. The QB history archive is now v3 (keeps kneels and spikes).
- Projection weight on RotoWire is 75% (`projectionWeight`). Average error on 3,819 graded lines fell for every stat, before and after December 10.
- `ticketChance` is the no-vig market chance. Log loss on 16,628 graded NFL legs: market 0.513, lower of market and hit rate 0.522, hit rate 0.529. Same order in both halves and on 160,914 NBA legs.
- New checks: bookmaker margin over 15% (cut), over 6% (warning), plus money (warning), plus-money Rush Attempts Over (cut, can be allowed).
- `site/nfl-forecast.mjs` drops a winner forecast when its quarterback is out or replaced. Match Previews, Market Watch and the parlay engine use it.
- Nicknames in `nflName`: Gainwell, Knight and Carter failed the snap-count match and would have been voided.
- Tested and not changed: the defense-against-position ranks. The audit asked to drop the running back receiving rank as noise, but legs the rank favors beat legs it opposes against the price (all positions -0.5 against -3.0 points; RB receiving +0.7 against -5.3).
- Forward test registered: `research/nfl-favored-unders`.

## 2026-12-28 | Claude (cloud session): audit fixes, part 3 (NBA)

- `voidAbsentPlayer` (`scripts/nba-inactive-backfill.mjs`) voids a DraftKings leg a day after tip when the player is missing from the complete box score. It settles all 1,430 stuck legs. The typed list stays for its history; nothing needs adding to it.
- `track.mjs` checks graded NBA props against the season archive each run and corrects the ones the league changed (128 of 23,527 values; the old value is kept in `corrections`).
- Kalshi's fair chance at the same line is the NBA leg estimate when the quote is tight (`kalshiOver`). Same-moment test on 7,961 DraftKings legs: log loss 0.6816 against 0.6823 for DraftKings no-vig, better in both halves. A price more than 3.5 points above it is cut (`kalshiGapMax`): -6.6 points against -0.7.
- Defense by position no longer cuts a leg: -3.3 with a favorable rank, -3.5 without, among legs passing everything else.
- The Fanatics Jackpot keeps its registered checks (`frozen` in `jackpotScreening`), because its forward test restarted on December 24. The Kalshi gap has not been tested on Fanatics prices.
- First Basket `benchFloor` is 0.11 (was 0.03). Starters scored first in 88% of live games; the model gave them 96%.
- NBA nicknames live in `site/nba-names.mjs`; every name comparison uses it.
- Auto tickets: one use per player, book and night; dated by tip-off. The seven tickets built early on December 24 are graded with December 25 results.
- Checked, no change needed: NBA tracking stats older than three days are already hidden. `ticketLegRatio` is not used by any page.
- Not done: a traded player keeps his old team until his first game for the new one. The site has no current-roster feed.

## 2026-12-28 | Claude (cloud session): audit fixes, part 4 (alerts and health)

- One Discord alert per player, stat and side in one game, best gap first, with the other open lines listed. On 154 logged alerts, 62 repeated an idea already sent. A card says when the other side also qualified.
- Longshots: a price under 10%, or a gap smaller than Kalshi's own bid-ask spread, is no longer sent. This is about noise, not a tested edge.
- Each alert's label, matchup, season, gap, price age and last Kalshi chance are saved (`_log` in `.alerts/state.json`) and joined to its result as `said` in `tracker/alert-record.json`. The deploy reads the alert loop's saved cache, which updates when a run of the loop ends (up to three hours). `judged` in `alert-record.json` compares labels with results.
- Health also watches alert season data, the alert record, auto tickets, the jackpot record, NBA closing lines and NBA game markets, and reports 50 or more records older than a week with no result.
- The daily NBA projection archive keeps the last copy before the first tip. It used to keep the first of the day.
- `auto-tickets.mjs` publishes its record when no price is live. It used to skip, and the file was missing from the site at night.
- Not changed: NFL alerts still start three days before kickoff, and the price rule is the tested one (2 to 10 points, 60 minutes). Unmapped provider markets are still not recorded.

## 2026-12-28 | Claude (cloud session): audit leftovers

- `scripts/nba-rosters.mjs`: current rosters from ESPN's team feed, read by `live.mjs` every three hours and written into the season archive as `roster`. `players()` in `site/nba.mjs` uses it from that day on; past slates keep the old team. An incomplete read (any team missing) changes nothing. Checked with a made-up trade on all 27 GOING UP pages.
- Tested, not adopted: the 3.5-point Kalshi gap on Fanatics NBA prices. At 60 minutes before tip, legs over it lost 5.0 points and legs under it 4.4 (5,524 legs, Dec 16 to 27). Fanatics' margin is wider, so the cut would drop two thirds of its legs. Over 8 points the loss is 16, but on 70 legs.
- Kalshi NBA legs: a two-sided cost over 6 cents is cut (`kalshiSpreadMax`), skipped when `cfg.frozen`. Results minus price: under 2 cents -0.6, 2 to 4 -1.3, 4 to 6 -2.3, 6 to 10 -3.5, over 10 -7.9.
- Layoffs: against the model's own minutes average, players were 2.3, 4.2 and 7.4 minutes short in the first game after 8, 14 and 28 days off (2026), and 3.1, 3.0 and 8.6 in 2027. The legs are only flagged: first-game Overs lost 8.8 points against 4.0 normally, which is within luck (532 legs, 44 games). The C1-D projection is unchanged because running forward tests froze it.
- Teaser spots keep separate records; the ticket uses each leg's own.
- Auto tickets: a second set (`set:'tip'`) in the last 90 minutes before the first tip. `record` still covers only the first set; `recordTip` is the new one.
- Dropped: excluding old quotes from the headline records. Two of about 171,000 graded legs were stale.
- `nbaPriceRatio` was not refit: the Fanatics Jackpot reads it, and changing it would change that running forward test.

## 2026-12-28: Best estimate on the NBA and NFL forecast pages

- `scripts/best-estimate.mjs` (deploy, two PropLine requests a run) writes `best-estimate.json`: Pinnacle's main line per upcoming game as home chance without the margin, home margin and total. Only these derived numbers are published. PropLine's terms (section 2a, December 23) allow showing prices in a product; Pinnacle is not one of its three licensed books.
- `site/best-estimate.mjs` picks Pinnacle, then the Market Watch sportsbook price, matched on teams and start time, no older than three hours (for a started game: three hours before the start).
- The ensembles, their records and the NBA winner shadow trial are untouched. Pinnacle is not mixed in: the best model weight beside it was about zero (`research/sharp-books/RESULTS.md`).
- A gap of ten or more points shows "Check the news". In 60 such games the results did not favor the model.
- Lab feed `spread_home` is the home margin (positive = home favored), not a betting line. The page showed it as a betting line until now.

## 2026-12-28: NBA Injury News

- `up/injury-news.html` (`site/nba-injury-news.mjs`): the browser reads ESPN's injury report every three minutes and falls back to the copy from the last deploy. No key and no new capture job.
- The forecast pages' "Check the news" note names NBA players whose entry changed in the last seven days, for the team the model likes more. The model's numbers do not change.
- ESPN's `date` is the last change to an entry, not the day the player got hurt.
- Not built: the league's own report (a PDF every 15 minutes; `research/market-first/capture_injury.py` reads it on the lab server).

## 2026-12-28: NBA pick capture

- `scripts/track.mjs` harvests the rendered All Props table. Since Dec 22 that table has drawn 50 rows at a time (`limit:50` in `site/nba.mjs`), so the Pick Tracker saved about 8 NBA prop picks a game (350 over 43 games, Dec 22 to 27) instead of about 100. It now asks for every row. On the Dec 28 feed: 354 picks captured, 74 before. The lost days cannot be rebuilt exactly; leave them as they are. Any page the tracker harvests must be drawn in full.

## 2026-12-28: fixes for tonight from the weekly audit

- First basket (`firstBasketBoard`): usage divided a traded player's shots for all his teams by his current team's games only, so the .45 cap was hiding inflated values. Each game is now compared with the team he played for. Past logged boards are unchanged.
- NFL alerts: "allows the Nth most yards" used the opponent-adjusted efficiency rank. Legs now also keep the per-game rank (`defense.perGame`) and the alerts use it. Leg scores on the site still use the efficiency rank.
- `injuryLevels` replaces `injuryMap`: with team codes and the game's teams it ignores a namesake on another team (Justin Jefferson, MIN WR and CLE LB). `site/nfl-names.mjs` holds NFL nicknames for both name matchers (Skattebo added).
- Alerts: quotes carry the Kalshi price's age (`fairAgeMin`), shown at 3 minutes or more and logged. Refused Discord messages count as failed passes, and a run that ends failing with no warning delivered is marked failed. The log splits quotes by sport, and no NFL price at Kalshi on game day is a failure. The Book Lag rule itself did not change.

## 2026-12-28: weekly audit, website and data jobs

- Forecast board: side and verdict come from the raw six-model chance (what the tracker grades); the rescaled chance only sets the strength, at least 50%. The rescaling did not beat the raw number walk-forward (219 games, log loss .6634 against .6588), so the page no longer says it fixes overconfidence. Not switched either way on this evidence.
- `lateVoid`: NFL rows priced after the scheduled kickoff are void. It matches 357 legs and 32 picks, all from PIT at PHI on Nov 22.
- Health: NBA legs count as ungraded after 30 hours (players who sat out are voided after 24), missing NHL lineups count only in the last three hours, Price Finder and Best estimate are checked per sport, the schedule check runs through the Super Bowl, and a stopped or failed alert loop is reported.
- The keeper starts the NBA winner shadow trial every 15 minutes while a tip is 60 to 150 minutes away. GitHub's cron ran it 3 to 5 times a day, and 115 of 167 sealed games had no usable price. The rules are unchanged; lost games stay lost.
- Price Finder and Best estimate read the sport they read longest ago first. The alerts no longer hold back 100 requests.
- `legsByVerdict` keeps its per-ticket counts for the running test and adds `legs`, `legFair`, `legHit`, which count a leg once a night. The page shows the second set.
- Kept as they are until their tests end: `nbaPriceRatio` (longshots look too generous: +1000 and longer hit 0.45 of the price's chance against 0.632 assumed), the Carlton/Bub Carrington name match, and `rotationFor` for teams missing from the injury report. All three change the Fanatics Jackpot.
- Favored Unders: when that test ends, also report it without Week 18.
- Owner's decision on Dec 28: leave the NBA.com tracking columns on Role Changes.

## 2026-12-28 (later): Book Lag for more bet types

- `site/book-lag-names.mjs` lists the added markets and writes a play in words. `gameLeg` in `scripts/propline.mjs` turns a spread, moneyline or total into a player-style line (a spread is the home margin over or under a number), so `quote-core`, the replay and the alerts work on it unchanged.
- The alerts ask for every market and period in the same single request. If that answer fails, the original stats are read alone. Added types need a 3-point gap, two sightings, and are labelled 🆕.
- `scripts/book-lag-more.mjs` (deploy, at most every 30 minutes: 4 requests, plus 2 per finished game) writes the page data and the forward record. The older NBA and NFL records are untouched, and `alert-record.json` counts the added types as `nbaMore` and `nflMore`.
- Replay before launch and the forward rule: `research/book-lag-more`.

## 2026-12-28 (afternoon): plain wording for chances

- Differences in chance read as "extra wins per 100 bets" (`site/plain-chance.mjs`) on the site and in Discord. "Points" is kept for points scored, spreads and totals. Use `per100`, `moreTimes` and `luckNote` for new text. Rules, thresholds and records did not change.
- Perfect Match check, not published: 1,739 past Book Lag ideas graded with the alert labels. Perfect Matches won 5.2 more times per 100 bets than the other labelled plays, measured against the price (t 1.3), so the label is still unproven.

## 2026-12-28 (evening): today's Book Lag picks

- The Book Lag pages list every pick waiting to be graded. NBA: the forward-test flags of the day (`today` in `book-lag.json`) joined with the Discord alerts (`today` in `alert-record.json`). NFL: the alerts only, because the NFL record is replayed after each game. The day turns over at 6 AM ET (`slateDay`).
- Alert references now end in the book's letter (`-f`, `-d`), because the provider does not store the book and the alert log is saved only when a loop ends. No rule or record changed.

- Win record per alert label on both Book Lag pages (`labels` in `alert-record.json`), beside the past-games test in `research/book-lag-labels`. Alert references end with the book and label letters (`-fp`), so the label is known even before the alert log is saved. Alerts sent before December 28 have no saved label and are not counted.
- Today's picks moved to the top of both Book Lag pages, open plays first; the explanation is behind a tap. On a phone the list had been two screens down.
- Every pick in the Book Lag lists has a label. `scripts/book-lag-labels.mjs` (after `alert-checks.mjs`) uses the alert's own rule (`said` + `grade`, unchanged) for picks without a Discord label, keeps the last label from before tip in `tracker/book-lag-labels.json`, and a Discord label always wins. These labels are not counted in the win record per label.
- `alert-checks.json` also has each player's game values (`nbaSeason`, `nflSeason`), so a line the tracker did not follow (longshots, alternates) gets a season record. Counting from them gave the tracker's exact record on all 1,946 NBA and 88 NFL tracked lines. The alerts use them too, so fewer say "no season data".

## 2026-12-28 (night): NBA Live

- New page `up/live.html` (`site/nba-live-page.mjs`), fed once a minute by `scripts/nba-live.mjs` through a small Cloudflare Worker (`workers/live-prices`). Setup and limits: `docs/nba-live.md`. It stays "not connected" until the owner adds the `CLOUDFLARE_API_TOKEN` secret and runs the Live Worker workflow.
- It is separate from the alert loop: no alert rule or message changed. It keeps 350 of the day's odds requests for the alerts.
- Tracking only. The live rules are being tested in `research/live-halftime` on branch `claude/live-halftime-study`.
- Homepage: a red LIVE banner (`liveBanner` in `site/home.mjs`) shows while ESPN has an NBA game in progress and links to the Live page.
- Live audit fixes: prices older than three minutes are dropped and two prices seen more than 90 seconds apart are not compared; no green badge until a rule passes the test; scores stay up when ESPN's player stats fail; the page keeps checking its own age; NBA Live has its own menu entry; the red banner (`site/live-now.mjs`) is on every NBA page. Left alone on purpose: the blowout cut in the projection, because it is the formula under test and the evidence against it is ten games.

## 2026-12-28 (night): bet slip links

- Prices and parlays on GOING UP and GOING LONG open a filled-in slip at Fanatics or DraftKings, with the book's logo. Design and rules: `docs/bet-slips.md`. Discord cards have an "Open this bet" link.
- No alert rule, label or record changed. Discord messages are now split by size as well as by count (6,000 characters is the limit).
- College football and the other sports have no links.
- NBA and NFL Trends show Fanatics' current line and price beside each trend (`linePick`). Display only: how trends are found and graded did not change.
- Live halftime study finished (branch `claude/live-halftime-study`, `research/live-halftime/RESULTS.md`): none of the three final rules passed on the 81 locked games, so NBA Live stays tracking only and flags no bets.
- Bet links stop when a game starts, except on NBA Live. Numbers now go stale per bet type, a game with every bet pulled is sent empty, and links go away five minutes after the Worker stops answering.

## 2026-12-28 (late): NBA Live faster, and gold targets

- Scores every 10 seconds, prices every 20 (once a minute when requests run short), and the Worker tells open pages over a socket. Measured: the provider itself sees each book about once a minute, which is now the limit.
- Gold cards follow a fixed rule under test (`research/live-targets/PREREG.md`). Do not change it while the test runs. The log lives in the Worker at `/targets`.
- Better-than-Kalshi prices need a second check. The red banner falls back to GOING's own live file when ESPN does not answer.

## 2026-12-28 (late): audit fixes, first part

- `injuryStatus` in `site/feeds.mjs` reads ESPN's fantasy status, because "Out" stays from the last game. `syncLines` in `scripts/nfl-kickoffs.mjs` keeps NFL lines current.
- `book-lag.json` now has `books`, `days` and four days of `recent`. The rule and the forward record are unchanged.
- Evidence levels 1 and 2 are named "Too few prices to judge" and "Not proven".

## 2026-12-28 (late): audit fixes, second part

- The NBA board shows the raw six-model chance, the one the tracker records. The rescaled one is only in the game detail.
- Conclusions under records are computed (`fullVerdict`, `forwardSo`), not typed.
- `onSchedule` in `scripts/best-estimate.mjs` replaces the provider's NFL start times.

## 2026-12-28 (late): reliability

- Worker: bet link games moved from table `games` to `slips` (`WITHOUT ROWID`, one written row a game). `/bets` allows 90 requests a minute per visitor. `test/live-worker.test.mjs` runs `board.mjs` against `node:sqlite`.
- `slipSender`: a game over 3 hours away is sent at most every 5 minutes.
- `health.mjs` checks the live Worker: NBA Live older than 5 minutes with games on, bet links older than 60 minutes.
- Discord: a card refused with HTTP 400 is sent again play by play.
- Price Finder: failed lookups are marked `failed` and tried again on the next build.
- A failed NBA main-line read during a deploy is a warning; run on its own it still fails.

## 2026-12-28 (late): one row layout for phones

- `table(..., {cards:'TSPmms'})` in `site/ui.mjs` turns rows into cards under 700 px. One letter a column; the comment above `table` lists them. Computers keep the table.
- `minusSigns` in `site/platform.mjs` sets one minus sign on every page after drawing.
- `ownTime` in `site/app.mjs` lists pages that show their own price time.
- `.ledger` pages use the site's colors.

## 2026-12-28 (late): Your slip

- `site/my-slip.mjs`: bets picked with the + that `bet-slip.mjs` draws beside a current Fanatics or DraftKings price. Kept in `suite:slip`, 12 bets at most, dropped after tip-off. Not offered on NBA Live.
- A stored spread line is the away team's number; `legOf` turns it into the chosen team's own number.
- Saved slip bets carry `slip:{q,player,a,h}`. `nbaResult` and `nflResult` grade them by name, teams and date. `undefined` means a bet type My Plays cannot grade ("Tracked").

## 2026-12-28 (late): Tonight, NFL Injury News, and audit leftovers

- `site/tonight.mjs` (`tonight.html`): saved bets, open Book Lag picks, games with lines, injuries. No odds requests. It takes the Tracker's place in the phone's bottom bar; the Tracker stays in the top menu and on the homepage.
- `nba-injury-news.mjs` takes a sport. ESPN's "Active" entries are left out.
- `drawBet` shows the other book when it pays at least 1 more win per 100 bets on the same line. Not on NBA Live or for Jackpot legs.
- `ticket(..., {min})`: warns when a cross-game total is under the Jackpot minimum.
- TD Board: Fanatics Anytime TD prices fill in when Kalshi has none (hold setting applied). They never rank a player or make a pick, because early one-sided prices mostly show roles the model has wrong. `scripts/track.mjs` does not load them, so the saved record is unchanged.
- Held on purpose: changing `propOdds` to prefer Fanatics would change which price the Pick Tracker records.

## 2026-12-28 (late): King of the Court chart

- `tile(html,value,t)` in `site/ui.mjs` draws a number on a red-to-green tile (t from 0 to 1); tables use it with `cls:'compact tiles'`. `courtChart` in `site/nba.mjs` scales each column. On a phone the player column stays put and the rest scrolls sideways.
- The spread is from the player's own team's side.

## 2026-12-29: rest of the site audit

- NBA and NFL share the menu groups Tonight/This Week, Bets, Parlays, Research, Record (`menus` and `sportMenu` in `site/config.mjs`). `relatedPages` draws the "See also" row. Addresses did not change.
- `best-bets.json` has `lag`: today's Book Lag counts for the homepage and the tracker's "Today so far" card.
- TD Board (`research/nfl-td-share`): idle games count as zero, missed games since joining as half. The Fanatics TD Jackpot keeps the old number (`jackpotModel`, also saved on the board log) until its forward test ends.
- `pricesFor` in `site/bet-slip.mjs` asks the Worker for many bets at once. First Basket uses it in the browser only, so the saved First Basket log is unchanged.
- The Worker answers `{line,near:true}` when a book has only a one-sided alternate near the line asked for.
- `readableDate` (platform.mjs) turns a lone 2026-12-27 into "Dec 27" after drawing. `gameName` and `fold` are in `site/ui.mjs`.
- Deploys: `tracker-store.sh` downloads the `tracker` branch only when the working copy is missing or older. The GOING GOAL state has its own cache and is rebuilt hourly.
- The alert loop runs 60 minutes instead of 170, so new code and the alert log arrive within the hour. The next queued run takes over.
- NFL pages use our own injury and projection copies when they are under 20 minutes old, unless a game starts within 3 hours.

## 2026-12-29: capitals and Matchup Keys

- `site/text-case.mjs` sets capitals as text reaches the page (`watchText`, a MutationObserver, so dialogs and live updates are covered): Title Case for headings, tabs, buttons, table headings and number labels; other notes only get a capital first letter. It also does the minus signs, dates and game names that `platform.mjs` did. Add a brand written in lowercase to `own`, an acronym to `upper`, or put `data-keep-case` on an element to leave it alone. The CSS has no `text-transform:uppercase` any more.
- `matchupTable` in `site/ui.mjs`: Stat, offense, defense, Matchup. Used by NBA Matchup Keys, NFL General Stats and TD Data; the Matchup Map and Defense Targets use the same tiles. Good is an average league place of .64 or more, Tough .36 or less.
- `lowIsBetter(side,key)` in `site/nba.mjs`: a defense wants a high opponent turnover rate. It was ranked the other way.

## 2026-12-29: no emoji on the site

- `emoji` in `site/text-case.mjs` removes them as text reaches the page, and a test keeps them out of `site/`. The ↗ arrow counts: iPhones draw it as an emoji. Discord alerts keep their icons (`GRADES` in `book-lag-names.mjs`).
- Every sport on the homepage uses the same `card`.

## 2026-12-29: FBS bowls, missing players, one model on every FBS page
- `research/fbs-bowls` (PREREG, RESULTS): missing regulars matter in bowls (12.1 to 11.2 points missed); the line is still best, so `best` is 94% line.
- `scripts/fbs-v2.py` now also writes `players`, `played` and `pairs`. `scripts/fbs-outs.mjs` reads PropLine NCAAF props (one request an hour, bowls within five
  days) into `college/fbs-outs.json`. `site/fbs-bowls.mjs` holds the rules. `forecast` in `fbs-ensemble.json` stays plain v2 for the frozen early-line test;
  `adjusted` counts missing players and `best` adds the line. Calls are logged in `tracker/fbs-bowl-outs.json`.
- Game Previews, Game Lines, Market Watch and the bracket used season Elo; they now use v2. `fbs-baseline` and `fbs-total` retired from the Pick Tracker.
- `test/live-worker.test.mjs` had a game time that had passed; it now moves with the clock.
- Tried rating the backup quarterback (research/fbs-bowls, Addendum 1): no gain on holdout bowls, not used.

## 2026-12-29: NBA Live box scores, King of the Court lines

- NBA Live reads ESPN from the browser every five seconds (`site/nba-live-game.mjs`); prices, targets and the PRA race come from the Worker file. See docs/nba-live.md for what was measured.
- King of the Court (`research/king-of-the-court`): the projection is 75% Kalshi's points + rebounds + assists lines when a player has them, and the spread follows the projection instead of the player's own history. `courtRecord` on the page replays our numbers without the lines.
- `tracker/nba-tracking-stats.json` has been stuck at Nov 23 since NBA.com refuses cloud addresses. Left as it is; the page shows its date.

## 2026-12-29: King of the Court trends

- `research/king-trends` (PREREG, RESULTS): 1,186 slates since 2018-19. `site/nba-king-core.mjs` counts the conditions for the page and the research; `nba-king-trends-data.mjs` and `nba-king-versus.mjs` are made by `publish.mjs`. Weights are fitted on 2018-24 and frozen.
- The King of the Court chart now uses 0.3 of the opponent adjustment and half recent, half season minutes (`courtOpponentWeight`).

## 2026-12-29: NBA Live delay

- Four research agents (free sources, paid feeds, our own chain, ESPN's cache). Findings in `docs/nba-live.md`, "Where the delay comes from".
- Page: independent slots for file, scores and game; reads follow ESPN's `max-age`; silent sockets reopen. Job: runs last 340 minutes, slow odds no longer hold a pass, ESPN's play delay is logged.
- Open for the owner: the ESPN and Kalshi terms. (PropLine Streaming Lite, $39 a month: declined December 29.)

## 2026-12-29: Book Lag checks around the clock

`scripts/book-lag-alerts.mjs` no longer waits for 9 AM Eastern. `checkEvery` sets the pace: every minute from 9 AM until an hour before the last start, every two minutes from 6 AM, every five overnight, and one minute after a play that still needs its second look. The NBA list now holds today and tomorrow (one ESPN request a day each; a date range is refused with a 400). `alert-checks.json` has `nbaNext` (each player's team and position, each opponent's last rank by position), so a play on tomorrow's game is labeled with tomorrow's opponent. Messages from midnight to 6 AM use Discord's silent flag. Price Finder runs about hourly from midnight to 7 AM to pay for the extra requests. In the replay of 90 games, 27% of the added NBA bet types first appeared before 9 AM. Play rules, labels and forward tests did not change.

## 2026-12-29: +EV Bets

`plus-ev.html`, a section of its own in the site-wide bar with both sports (`site/plus-ev-page.mjs`), lists Fanatics and DraftKings prices at least 1% above the average fair chance at Kalshi, Novig and Pinnacle. `scripts/plus-ev.mjs` makes the list inside the Book Lag loop, whose one request a sport now also asks for Novig and Pinnacle, so it costs no extra requests. The alerts and bet slips still get only the books they were tested with. The list goes to the live Worker (`PUT /ev/nba`, `/ev/nfl`), and the page reads it once a minute. "Strong" is the "all agree" rule from `research/sharp-books/RESULTS.md` (two or more sharp markets, each 2 to 10 wins per 100 above the price). The list is not graded yet.

## 2026-12-29: one Book Lag bet, counted once

`bookLagFlags` could return one bet (same `id`) twice when the Fanatics archive held it under two spellings or as both a milestone and an over/under. `onePerBet` now keeps the first one found (the better price in the same minute). This changes the counts in the NBA forward record; the play rule itself is unchanged.

## 2026-12-29: Strong +EV record

`scripts/plus-ev.mjs` registers each Strong bet with the odds provider's bet tracker (refs `goingev-…`) after two checks in a row, and keeps the tracked bets in the Worker's `/ev` file (`tracked`, ten days). `scripts/alert-record.mjs` settles them in the same read as the alerts and writes `tracker/ev-record.json` (all) and `ev-record.json` (page), with the logic in `scripts/ev-record.mjs`. The rule is fixed in `research/sharp-books/FORWARD.md`.

## 2026-12-29: Save image draws the real layout

`site/save-image.mjs` (loaded on click) replaces the old table redraw in `ui.mjs`. It lays out a full-width copy of the box or chart out of view and paints what the browser computed: backgrounds, borders, text, images. Charts over 32 rows are cut to the top 25. Boxes with the class `in-picture` go under the chart, side by side (King of the Court trends). It does not draw CSS pseudo-elements or shadows.

## 2026-12-29: Jackpot trends

`research/jackpot-trends/`: 37 spots (weekday, spread, total, rest, injuries, minutes) tested on nine seasons of box scores and against this season's prices. None beats its price. Missing teammates and rising minutes are large but priced in. Void risk is the usable part: 10.3% on back-to-backs against 3.2%. The Jackpot page text no longer says blowouts and back-to-backs beat their prices; the frozen model weights are unchanged.

## 2026-12-29: NBA Jackpot construction and Bet Calculators

Jackpot: tickets are chosen by price chance x projection pull x chance the player plays (`sitRates` in `site/nba-jackpot-players.mjs`, by hours to tip and back-to-back, from `research/jackpot-trends/`). The spread, total and back-to-back price signals are gone because they did not repeat. Unders win near-ties. The page shows void risk and a time to bet. The forward test restarted on 2026-12-29 (`RESTART` in `scripts/nba-jackpot-freeze.mjs`); the December 24 to 28 run had 0 winning nights of 3, against 0.59 expected.

Calculators: `site/calculators.mjs` (pure functions first, page below), route `calculators.html`, no data load. NFL margins are a fixed table from 3,258 games, 2015 to December 26, 2026.

## 2026-12-29: TD Jackpot trends

`research/td-jackpot-trends/`: price timing (63 games of Fanatics, DraftKings and Kalshi price history) and 43 matchup spots over nine seasons. Early prices are not better and players sit more often (25% of three-leg tickets at five days, 6% at 90 minutes). Backup backs behind a questionable starter are the one early lead, from 7 games. No matchup trend beats its price. The page has a "When to Bet" box (`betTimes` in `site/nfl-td-jackpot-page.mjs`); ticket choice and its forward test are unchanged.

## 2026-12-29: staying inside 5,000 odds requests a day

The owner does not want a bigger plan. The day was heading past 5,000: about 130 requests an hour came from site refreshes that read the same prices up to ten times each. Now one refresh reads each sport once (all markets, ten books) and its jobs share the answer for three minutes. A filtered part was identical to the direct request (12,884 NBA and 6,384 NFL outcomes). Page jobs leave what the alerts and NBA Live need until the reset (`needUntil`), and the alerts slow down instead of stopping (`stretch`). Streaming stays off the list.

## 2026-12-29: King of the Court, team trends and similar games

Tested team over/under and spread trends, mixes of spread, total and defense, and each player's similar games (`research/king-context`). None improved the leader's chance on later nights, so the model is unchanged. The page has a new box, "What Goes With a Big Night", with how those games ended (over 64% when a top player beats his PRA projection by 20%).

## 2026-12-29: NBA over/under leans

Three agents built separate over/under methods on 2018-19 to 2023-24; all were graded once on the 2,940 games since (`research/nba-totals`). Their average passed: strongest 20% 383-282 (57.6%). `scripts/nba-totals/tonight.py` (Python, deploy step "NBA over/under leans", at most every 20 minutes) writes `tracker/nba-totals.json` with tonight's leans and the forward record from today. King of the Court shows them beside the players they suit; they are not in the lead chances. Frozen: do not refit or move the 0.954 cutoff before 200 leans have settled.

The same day the owner asked for player targets, not totals bets: King of the Court now opens its trends with "Players to Target Tonight" (`targetsBox`), the ten highest projected players in games leaning Over. Worth about half a PRA (`research/nba-totals/targets.py`).

## 2026-12-29: King of the Court leans

Four agents searched matchup, roster, schedule and the player himself on 2018-19 to 2023-24; graded once on the nights since (`research/king-leans/RESULTS.md`). `scripts/king-leans/tonight.py` runs in the same deploy step as the over/under leans and writes `tracker/nba-leans.json`. "Players to Target Tonight" now groups the ten highest projected players by lean, adds long shots and a cross-off list (`targetsBox`). Chances to lead are unchanged. Frozen until 60 nights have settled.

The same day: every player in the King of the Court chart has a color (`site/nba-king-calls.mjs`), the chart is sorted by the combined Final %, and `scripts/track-king-calls.mjs` keeps the record by slate size ("Where the Kings Came From").

King of the Court also has "How Much PRA Wins the Slate" (`numberBox`, tables in `site/nba-king-calls.mjs`, checks in `research/king-leans/winning_number.py`). The tables are fixed numbers through December 28, 2026.

King of the Court also has a High column and "Big Night Watch" (`highsBox`, `scripts/king-leans/highs.py`, `high_range.py`, `high_drivers.py`): who has a raised chance of a new season high, voted on by three separate searches (`research/king-leans/HIGHS-PREREG.md`). Frozen; record in `tracker/nba-leans.json` under `highs`.

Save Image on King of the Court makes a phone-width sheet for friends (`shareSheet` in `site/nba-king-trends.mjs`, saved by `pictureOf`); the full table has its own button. New boxes on the page no longer go into the picture.

## 2026-12-29: Prop Leans

Four agents searched for what moves a player above or below his projection in ten stats; graded once on nights since October 2024, all passed (`research/stat-leans/RESULTS.md`). `scripts/stat-leans/tonight.py` runs in the same deploy step as the King of the Court leans and writes `tracker/nba-stat-leans.json` (tonight's leans, likeliest legs, and the record from today). Page: `up/prop-leans.html` (`site/nba-prop-leans-page.mjs`); shared notes and the tap-open details are in `site/nba-prop-leans.mjs`, also used on Player Props, Suggested Parlays and the NBA Jackpot. The Jackpot's frozen ticket rule is unchanged. Rules and cutoffs are frozen until 60 nights have settled.

## 2026-12-29: Build Your Parlay

`site/nba-parlay-maker.mjs` is a box at the top of Suggested Parlays and on Prop Leans: stake, payout, legs (2 to 10 or Any), sides, stats, same game or not, bonus bet, with Keep, Swap and Remove. It picks the likeliest legs that reach the payout from the Fanatics board (`solve`, a price-weighted search with swaps), then checks each picked leg with `pricesFor` and replaces any that are gone. A leg's chance is the price without the margin, moved by GOING's own chance by at most 3 in 100: on 90,243 graded Overs about two thirds of the claimed difference was real, and it is not proven at Fanatics. No record is kept for these tickets.

## 2026-12-29: FTN charting tested, not used

FTN's play tags (drops, catchable, contested, first read, "luck") did not improve NFL receptions or receiving yards on 2025 and 2026 (`research/ftn-charting/RESULTS.md`). The free play-by-play numbers used as the control did (target depth, yards after catch, team pass attempts, opponent catch rate), but that was a secondary comparison and is not in production.

## 2026-12-29: King of the Court night review

`scripts/night-review.mjs` (deploy step after the King calls) compares what was saved before tip (colors, player leans, Big Night Watch, prop leans) with final box scores from `loadNbaFinals`, and fills in `tracker/nba-night-review.json` as games end. A finished night is not changed. Shown as "Did We See It Coming?" (`site/nba-night-review.mjs`). `track-king-calls.mjs` now also saves each chance without the leans (`plain`); December 29 uses `beforeLeans`, which recovers it from the saved chance.

## 2026-12-30: NBA Live targets audited

Numbers in `research/live-targets/PREREG.md`. Fixed: results are read again hours later (stat corrections), in the target log and the night review; the page no longer compares the live record with the past-games test as if they were the same.

## 2026-12-30: Fanatics NBA Jackpot, fourth version

Three agents, judged on Dec 21 to 29 (`research/jackpot-v4/PREREG.md`). Picking moved to `site/nba-jackpot-picks.mjs`: exact +2000 search on Fanatics legs only, Kalshi's middle price first, projection and prop leans as a small push, more weight on players who may sit, and every picked leg checked at Fanatics with `pricesFor`. The page opens with the five entries; "I Placed This" keeps an entry in this browser. Removed: +2200 target, league-night swings, the longshot and alternative tickets, DraftKings reference tickets. The running test restarts today (`RESTART`), with a price-only set beside it. Frozen for 30 nights. A night with open legs is now `anyHit: null` instead of false.

## 2026-12-30: second Jackpot audit
Four separate methods against the Jackpot picker, tested once on 21 held-back nights: no change to the picks (`research/jackpot-v4/PREREG.md`). Open lead: same-player points and threes, which needs Fanatics' same-game slip price.

## 2026-12-30: NFL Incentives & Milestones
`long/milestones.html`. `scripts/nfl-milestones.mjs` (each deploy) reads nflverse weekly stats, `scripts/data/nfl-career-2025.json` and Kalshi's lines, and finds season and career marks in reach by itself. Bonuses and records are listed by hand in `site/nfl-milestones-list.mjs` with totals through Week 16; the script adds later weeks and warns when a listed total does not match the stats. Next season: new list, new `THROUGH`, new career file. Test of round numbers: `research/nfl-milestones`.

## 2026-12-30: Jackpot entries always +2000
`confirmed` in `site/nba-jackpot-page.mjs`: an entry shows only with current Fanatics prices at +2000 or longer. The page follows prices the slip buttons read (`priceNow`, event `going:prices`), re-checks about once a minute, and waits rather than show old prices when Fanatics does not answer.

## 2026-12-30: Jackpot Stars, Regulars, Everyone
`planFor` in `site/nba-jackpot-picks.mjs`; the choice is kept in the browser (`nba-jackpot-who`), Stars by default. The frozen test still saves Everyone (`?freeze=1`), with five Stars entries beside it (`stars` in the saved file, `starsEntriesWon` in the record). Numbers: end of `research/jackpot-v4/PREREG.md`.

## 2026-12-30: Jackpot Strong Entry and +EV marks
`isStrong` (5.5%) and `strongEv` in `site/nba-jackpot-page.mjs`. Why the +EV data is a mark and not part of the chance, and the timing test: end of `research/jackpot-v4/PREREG.md`.

## 2026-12-30: Discord alerts for the NBA Jackpot
`scripts/jackpot-alert.mjs`, called from the Book Lag loop with the events it already read (Wednesdays and Fridays). State in `.alerts/jackpot.json`, graded each deploy into `tracker/jackpot-strong.json`. Docs: `docs/book-lag-alerts.md`.

## 2026-12-30: Jackpot tickets on Discord
The Jackpot messages now have their own sender name and color, a morning plan, and the remaining tickets an hour before the first game (`kind: 'rest'` in the record, left out of the strong summary). Optional secret `DISCORD_JACKPOT_WEBHOOK_URL` gives them their own channel.

## 2026-12-30: GOING pick for NBA winners
`scripts/nba-winners/tonight.py` averages three frozen methods (research/nba-winner) into `tracker/nba-winners.json`; view in `site/nba-winners-view.mjs`, on Ensemble Forecasts. History to 2025-26 is stored beside the script; after this season add it and raise `LAST`. The six-model feed, its tracker picks and the shadow trial are unchanged.

## 2026-12-30: Pick Tracker no longer reads the pages
Prop rules moved out of `nba.mjs`, `nfl.mjs` and `nhl.mjs` into `site/*-picks.mjs`; `scripts/track.mjs` records what those return instead of searching drawn HTML for `data-play`. `scripts/pick-capture.mjs` keeps recorded picks when a tool or its data fails, and the failure goes to the feed health issue. Same picks: 53,016 records on the December 30 data match the old tracker field for field, and so do four further runs with moved and withdrawn lines and graded games. No page changed. Known difference: with an incomplete feed, a pick now also keeps its earlier tool labels and last price. Left as found, for the owner to decide: the NHL limit of 100 recorded rows per tool; NHL ratings recorded with the fallback error because the tracker never passes `goalRecord`; `track-nba-first-basket.mjs` and `track-nfl-td.mjs` still write their files in place. Tests: `test/pick-capture*.test.mjs`. Docs and undo steps: `docs/pick-generation.md`.

## 2026-12-30: Pick Tracker, damaged prices and safe saves
An outside audit found that price rows without a player name still looked like lines taken down: 150 picks gone in a test, no warning. `scripts/quote-check.mjs` now judges each missing pick by the price rows themselves, and tools return what they leave out as `skip`. `scripts/market-data.mjs` reports listings it cannot read. `scripts/record-files.mjs` saves the record in one step that can be finished later, and a month that loses its last pick is emptied. Details, limits and undo steps: `docs/pick-generation.md`. Tests: `test/quote-check.test.mjs`, `test/record-files.test.mjs`. A second audit found that names damaged in the first run without a list of known names still cost picks. The list now holds when each unknown name first appeared, and a missing pick is dropped only if every such name in its market was there when its own price was last seen. A third audit found that an incomplete feed could still count as that proof. Such a sighting now moves `at` only, and `confirmed` on the pick keeps the last complete one.

## 2026-12-30: Kalshi fee per order, and one table for the pricing math
Records and fair-price edges now take Kalshi's fee on an order of 100 contracts, rounded once (`kalshiOrderFee`), instead of a whole cent per contract. Kalshi picks: -6.92% to -5.62% after fees, -1.90% before. Saved picks are untouched. The GOAL forward tests, the NFL prop pattern and the plays gate (`edge-test.mjs`) keep the older rule because it decides what qualifies. Method, sources, both sets of numbers and the script: `docs/kalshi-fees.md`. `americanNumber` now refuses damaged odds and reads "1,100", "EVEN" and any dash as a minus. `test/pricing-reference.test.mjs` checks every copy of the odds, margin, value and fee math against fractions worked out by hand; add a new copy there. Undo: revert the merge.

## 2026-12-30: prices behind the picks

Each new NBA and NFL pick now keeps the DraftKings and Fanatics price and the fair chances at Kalshi, Novig and Pinnacle from when it was made (`tracker/pick-prices-YYYY-MM.json`), and each Strong +EV bet keeps its first and last prices before the start (`prices` in `tracker/ev-record.json`). `scripts/price-record.mjs` uses the answer the alert loop already reads; no extra odds requests. Format and gaps: `docs/price-record.md`. Nothing reads these files yet.

## 2026-12-31: Jackpot alerts after their first night
Dec 30 audit at the end of `research/jackpot-v4/PREREG.md`. `scripts/keeper.mjs` now starts the Book Lag and Jackpot alerts when no run is up (deploys it starts itself do not trigger them). `scripts/jackpot-alert.mjs` looks for strong tickets in the last hour too, holds one ticket for late news and logs each ticket it sends.

Later: the usual Discord Jackpot tickets use the Regulars view instead of Stars (user's choice), from Jan 1.

## 2026-12-31: NBA Live, stronger Fanatics targets marked
`BACKED` and `isBacked` in `site/nba-live-core.mjs`: a display mark with its own record (`record.backed` in the live file) from Dec 31. The target rule is unchanged. Numbers: end of `research/live-targets/PREREG.md`.

## 2026-12-31: college football in +EV Bets, and a board for FBS forecasts
- `scripts/college-ev.mjs` reads NCAAF moneylines, spreads and totals (one request every five minutes from 9 AM ET, ten before, on its own clock inside the alert loop) and sends the list to `/ev/fbs`. Rules are those of `plusEv`. The frozen Strong test stays NBA and NFL only: `evRecord` counts college apart as `fbs`. The Worker must be deployed first (`workers/live-prices` changed, so the push does it).
- College teams keep the provider's school name; `schoolIn` in `scripts/propline.mjs` matches the books' spellings.
- `site/fbs-ensemble.mjs`: score tiles, game strip, one board and one game's detail instead of a card for every game. No forecast changed.

## 2026-12-31: faster NBA parlay pages
No pick or number changed: old and new builds were compared on the same frozen data and clock, with every list open, and the HTML was identical.
- `site/early.mjs` starts a page's large downloads while the code loads. The list is `earlyFiles` in `scripts/build.mjs`; `readJson` takes each file once and asks again if it failed.
- `later(name, build)` in `site/ui.mjs` builds the inside of a closed `<details>` when it opens; `render` refills the ones that were open. Outside a browser it builds at once, so tests see everything.
- Jackpot: legs are kept for a minute while their inputs are the same objects (`candidatesFor`), dates and schedule spots are read once, `bestTicket` uses typed arrays. Maker: `solve` skips repeated starts, `ticketFor` keeps the last answers.
- Main thread time on the build machine: Jackpot 4.3 s to 1.2 s, Suggested Parlays 1.1 s to 0.6 s.

## 2026-12-31: Build My Parlay on the homepage
- `scripts/safe-legs.mjs` runs in the deploy and writes `safe-legs.json`: a short list of likely legs for the NBA, the NFL and college game lines. It uses the boards the deploy has already read, plus one request for college. Nothing in the alert loop or Discord uses it. Only tested bet types, a chance from Kalshi or two sharp markets, no injury tags, no whole-number lines.
- `site/home-parlay.mjs`: `bestLegs` is exact on a grid of payouts, one leg a game. `pickParlay` prefers legs that are likely on their own (`floors`) while the parlay keeps 93% of the best chance (`worth`). `confirm` reads every chosen price again at the book. Only part of a better-than-fair price is counted (`legChance`).
- No forward record is kept, and the page says the difference from break-even is not proven.

## 2026-12-31: smaller downloads for the NBA parlay pages
Same picks: old and new builds gave the same HTML on frozen data (Jackpot, Suggested Parlays, Same-Game Pricer, Schedule Spots).
- `site/nba-pack.mjs` packs `nba-parlay-{year}.json` at build time (738 to 327 KB) and `app.mjs` unpacks it. Shots are sorted within a game; the team that shot first stays first, because the assist research reads the teams in that order.
- The Jackpot reads `nba-season-games.json` and `models/nba-situations-packed.json`, both made by the build. `jackpot-alert.mjs` still reads the originals.
- `extras` in `app.mjs`: live prices start when the day's games are in, not after the season file.
- `bestTicket` skips starts that another one beats on both payout and chance, and the Jackpot reads each player's role once. Same tickets on frozen data.

## 2026-12-31 (evening): Fanatics TD Jackpot uses live Fanatics prices

- The page built tickets from the prices saved at the last deploy while the slip buttons used live ones, so half the tickets were under +1000 or had a leg missing. It now asks the Worker for every priced scorer when it opens and every two minutes, and follows the buttons' own answers. The forward test and its rules are unchanged.
- The Kalshi set is shown only when Fanatics prices fewer than three games.
- Slip links were checked against the provider's own `/v1/bet-links/parlay` answer for the same three legs: identical. On a computer, Fanatics redirects the link to its website and drops the bets; every ticket now says so.
- Near the end of the provider's day (reset 7 PM ET) the deploy cannot save `fanatics-nfl-td.json`, and the page lost every Fanatics price. It now asks the Worker for up to 240 likely scorers, saved price or not.

## 2027-01-01 (morning): Jackpot alerts could miss the fifth ticket
- `sportSource` passed the Jackpot only games 60+ minutes away, so the ticket held until 35 minutes before the later games was never built on slates like today's (one 5 PM game, five from 7:30). It now gets every game not started, and the NBA is read until 10 minutes before the last start on Jackpot nights (`open`).
- Two checks in a row may be 12 minutes apart (was 7; short days space checks to 10). A failed refresh of GOING's data keeps the last copy. BET NOW tickets are looked for until the third-last start.
- How tickets are built, the 5.5% cutoff and the frozen test are unchanged. Still open: the live Worker serves prices up to an hour old as current when the loop is down; traded players give their new team false game dates (`readData`).

## 2027-01-01 (midday): Jackpot entries built around a price that is far behind
- Ten studies and a test on kept-aside nights: `research/jackpot-v5/README.md`. Most ideas failed. What worked: a leg with chance x price of 1.15 or more goes on every entry that is left, chosen together and bet at once, when that adds 4 points or more to the night.
- `site/nba-jackpot-set.mjs` (`planTogether`), used by the page and by `scripts/jackpot-alert.mjs` (`togetherNow`, `togetherMessage`). The freeze view and its test are unchanged. Discord entries of this kind are logged as `together`, outside the strong-entry record.

## 2027-01-01: Jackpot reminders on Discord
- `callMessage`: last call 30 minutes before the first game (when there are later ones) and 20 minutes before the later games, listing today's tickets that can still be bet, or saying none was sent. Messages with `ping` mention @everyone (`sender`): time to bet, BET NOW, the held ticket and the last calls. Never overnight.

## 2027-01-01 (evening): price record verified (PR 319)
- Seven saved copies on the tracker branch and the working copy compared: no row duplicated, changed or lost; every pick made since December 30, 20:19 UTC has a row.
- Fixed: closing prices waited for the provider's reset when the daily limit was nearly used (`alert-record.mjs` now saves them first); two player names; rows now say `original` and `stale`.
- `node scripts/price-check.mjs --history` repeats the check at no cost. Format and gaps: `docs/price-record.md`. No visitor can see a difference, so there is no Site Updates item.

## 2027-01-01 (night): Tonight's Picks, PR 1 of 5 (`docs/specs/tonights-picks.md`)
- The homepage's NHL lineup count covers only teams on today's slate (`lineupsPosted` in `scripts/lineups.mjs`). The saved lineups file is unchanged.
- NBA Player Props: "Why this leg?" moved from the Evidence column, far off screen, to the player's cell. The column is gone. Assists keeps its layout.

## 2027-01-02: Tonight's Picks, PR 2 of 5 (`docs/specs/tonights-picks.md`)
- `site/tonight-picks.mjs` picks up to three open Strong +EV bets. The Book Lag loop runs it after each NBA and NFL check and sends `top` (`at`, `now`, `log`) with both lists. `alert-record.mjs` saves the log as `tracker/top-picks.json`; `ev-record.json` gains `top`.
- Nothing is shown yet, so there is no Site Updates item. `topSince` is null: the log is a trial until PR 3 sets it. Rule: `research/sharp-books/TOP-PICKS.md`.
- The Strong rule, its tracking and the requests to the odds provider are unchanged. An error here only logs a warning. The Worker needs no deployment. The loop uses this code from its next run.
- To watch: "Tonight's Picks were not chosen" or "were not saved" in the Book Lag and deploy logs.

## 2027-01-02: Tonight's Picks, PR 3 of 5, for review (`docs/specs/tonights-picks.md`)
- `site/tonight-picks-view.mjs` draws the picks on Tonight and the homepage. It only draws `top.now`. `bet()` gained `both` and `limit`; other pages draw as before. `ev-record.json` `top` now lists its picks.
- Before merging: set `topSince` in `site/tonight-picks.mjs` to the deploy time. While it is null the page says the record has not started, and earlier picks are not listed. Check the date of the Site Updates item too.
- After a usability check: links to a part of an open page (`jumps` in `site/app.mjs`) now scroll. The general link handler took those clicks first and redrew the page at the top, which also broke "Build a parlay" on the live homepage. `bet()` gained `pass`: every price is gray and opens nothing; so is a single price under `limit`. With no pick, the box says when to look again and links to Book Lag and the parlay builder.
