# Integration package for Astra

Everything here is computed by the quantitative layer. Astra displays it and never re-derives the math. All
probabilities are stored as numbers from 0 to 1; display them as percentages. A difference between two probabilities
is in percentage points, not percent. Branch: `claude/quant-foundation` (not merged, not deployed).

## 1. Player projections and outcome distributions (NBA)

Data: `data/models/nba-opportunity.json`, schema `going.nba.opportunity-state/1`, rebuilt by
`scripts/nba-opportunity-state.py` during the twice-daily full archive refresh (`scripts/refresh.mjs`). If the build
fails the previous file stays and the workflow logs a warning.

| Field | Type | Units | Meaning |
|---|---|---|---|
| `model` | string | | Model version, e.g. `nba-opportunity-c1d-2026-12-14` |
| `built` | ISO time | UTC | When the file was built; state covers games completed before then |
| `params.nbSizeByMean[stat]` | {c0, c1} | | Dispersion: size = exp(c0 + c1 ln(max(mean, 0.05))) |
| `players[id].name`, `.team`, `.group` | string | | ESPN athlete id key; group G, F or C |
| `players[id].gamesThisSeason` | int | games | Games played this season |
| `players[id].lastGame` | date | | Last game in the state |
| `players[id].minutes` | number | minutes | Projected minutes if he plays |
| `players[id].perMinute.{p2a,p3a,fta,oreb,dreb,ast}` | number | per minute | Shrunk rates |
| `players[id].makes.{p2,p3,ft}` | 0..1 | | Shrunk make rates |
| `players[id].recent[]` | list (up to 10) | | `minutes`, `minutesProjected` (before that game), `points`, `pointsFromOpportunities` |

Functions in `site/nba-opportunity.mjs` (pure, no I/O). Stat keys: `pts`, `reb`, `ast`, `tpm`
(`opportunityMarkets` maps Points, Rebounds, Assists, Threes).

| Function | Returns | Null when |
|---|---|---|
| `opportunityMeans(player, {minutes?})` | `{minutes, pts, reb, ast, tpm}` expected values if he plays | player has no rates |
| `lineProbabilities(stat, mean, line, params)` | `{over, under, push, mean, size}`; push is 0 on half-point lines; the three sum to 1 | bad mean or line |
| `quantiles(stat, mean, params, qs)` | `{0.1: n, 0.5: n, ...}` integer outcomes | no params |
| `realityCheck(player, games=5)` | `{available, pointsActual, pointsFromOpportunities, shootingDifference, minutesActual, minutesProjectedBefore, minutesDifference, evidence, note}` | `available:false, reason:'fewer_recent_games'` |
| `minutesScenario(player, stat, line, minutes, params)` | `{baseline, scenario, withinRecentRange, recentMinutesRange}` | player has no rates |

Example valid output (values from a real player state on 2026-12-14):
`lineProbabilities('pts', 27.57, 24.5, params)` gives `{over: 0.599, under: 0.401, push: 0, size: 13.34}`.
Example unavailable: `realityCheck({recent: []})` gives `{available: false, reason: 'fewer_recent_games', games: 0}`.

How to explain it to users:
- "GOING projection": the expected value if the player plays, built from his minutes and per-minute opportunities.
  It predicts better than season and last-10 averages (VALIDATION-RESULTS rows A and C).
- Never call it an edge: it does not beat DraftKings' no-vig price (row B). Show it beside the market number, not as
  a replacement.
- Reality Check, `shootingDifference`: "Points above or below what these shots usually produce. Over a few games this
  has not carried into the next game" (row G). Do not label it a regression score.
- Decision Lab, `minutesScenario`: show baseline and scenario side by side, and say "hypothetical" when
  `withinRecentRange` is false. The frozen projection never changes.
- All numbers assume the player plays; a missed game voids a prop.

## 2. Market vs model numbers on NBA legs

`site/nba-parlay-engine.mjs`:
- `nbaLegEstimate(leg)` (0..1): the market's chance for the leg.
- `nbaEstimateSource(leg)`: `'no-vig'` (both sides quoted by the same book; label "No-vig market chance"),
  `'price-less-margin'` (one side only; label "Estimated from one price"), or `'hit-rate'` (no price).
- `noVigChance(price, pairedPrice)` for any two-sided quote.
- `nbaTicketRank(leg)` is a ranking score (estimate + 1 inside the -190 to -700 window). It is not a probability.
  Never display it as one.

## 3. Pregame decision archive

Files: `data/tracker/nba-decisions-YYYY-MM-DD.json`, schema `going.decisions/1`, appended by the NBA tracker when the
default Suggested Parlays menu changes. Shape: `{schema, keys: [legKey...], revisions: [...]}`. Each revision has:
`decidedAt`, `policy` (id, rank and estimate method, default settings), `menuHash`, `eligible[]` (`k`, `price`,
`estimate`, `rank`, `position`, `selected`), `ticket[]` (leg keys), `rejected` (reason to key indices, or null with
`rejectedFrom` naming the revision that holds it), `counts`, `revision`. Use `menuAt(log, time)` from
`site/decision-archive.mjs` to get the menu at any moment. Join results from the leg tracker on `k`. Records only the
public default policy; no user data.

This is the base for Pick Passport: a passport is `menuAt(log, decidedAt)` plus the leg's tracker row (result,
`resultSource`, `graded`, `corrections`).

## 4. Tracker corrections

Leg rows can carry `corrections: [{field, from, to, at, reason}]`. Show the current value and a "corrected" note with
the history. Original grades are never overwritten silently.

## 5. GOING Ladders status

`planLadder(...).status` can now be `'unconfirmed'`: a winning result came in but the end time is unknown, so whether
the target was reached before the deadline is not yet confirmed. Text is in `site/going-ladders.mjs`
(`statusText.unconfirmed`); no new wager is suggested in this state. Wagers carry `settledFrom`: `'ESPN end time'`,
`'ESPN last play'`, `'Time checked'` or absent for older records.

## 6. Not yet built (do not imply in the UI)

Opponent-adjusted matchups (tested: small effect, row D), joint teammate/lineup scenarios, NFL opportunity model,
model-based joint ticket probabilities, failure analysis dashboard. See QUANTITATIVE-ROADMAP.md.
