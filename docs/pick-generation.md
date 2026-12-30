# How picks are made, shown and recorded

Each NBA, NFL and NHL prop tool has one set of rules, kept in a plain data file. The page draws the picks those rules return.
The Pick Tracker records them. Neither one reads the other.

```
season archive, prices, slate, injuries
                |
     site/nba-picks.mjs   site/nfl-picks.mjs   site/nhl-picks.mjs      rules: who counts, which quote, chance, edge, order
                |          (shared: site/pick-core.mjs)
        +-------+--------+
        |                |
 site/nba|nfl|nhl.mjs    scripts/track.mjs + scripts/pick-capture.mjs
 filters, columns, HTML  what was found, what is really gone, grading, monthly files
```

## Before December 30, 2026

`scripts/track.mjs` loaded the page modules, filled in the browser state (`S`), drew each page and searched the HTML for
`data-play="..."`, the attribute on the Save checkbox. An error while drawing gave an empty list, and the sport was still
marked as fully captured. So a renamed attribute, a drawing error or a smaller row limit looked the same as sportsbooks
pulling their lines. On the data of December 30 the renamed attribute made the tracker exit normally, record 578 picks instead
of 1,877 and delete 485 that were already recorded.

| Sport | Tools recorded | Rules |
|---|---|---|
| NBA | `nba-props` | `nba-picks.mjs` |
| NFL | `nfl-best`, `nfl-props`, `nfl-td` | `nfl-picks.mjs` |
| NHL | `nhl-best`, `nhl-shots`, `nhl-goals`, `nhl-points`, `nhl-saves`, plus the promo and ensemble logs | `nhl-picks.mjs` |

Model picks, GOING YARD, college, UFC, first basket, King of the Court, the parlay trackers and the ladders already worked from
data and were left alone. One tool still goes through a page: `scripts/nba-jackpot-freeze.mjs` opens the Jackpot page in a
browser and reads the JSON block written there for it.

## The rules

- A pick rule (who qualifies, which quote matches, a threshold, a chance, an order that decides who is picked) belongs in
  `site/<sport>-picks.mjs`. A rule shared by sports belongs in `site/pick-core.mjs`.
- Those files take everything as arguments: a slate `{day, today, games, odds, data, ...}`. They do not touch the DOM, HTML,
  `S.f` filters, sorting, paging or browser storage.
- A choice about what is on screen (filters, columns, rows drawn first) stays in the page file and must not change a capture.
- `scripts/track.mjs` imports the pick files, never `ui.mjs`, `nba.mjs`, `nfl.mjs`, `nhl.mjs` or `app.mjs`. A test checks this.
- Keep new modules directly in `site/`. The build adds version hashes only to imports there.

## Add a market to a tracked sport

1. Add it to the sport's market list (`propStats` for the NBA, `nhlMarkets` for the NHL, the tables in `nfl-picks.mjs`) and
   teach the sport's result function (`nbaResult`, `nflResult`, `nhlResult`) to grade it.
2. If the price feed uses another name, add it to `aliases` in `pick-core.mjs`.
3. Add it to the `markets` of the capture job that should record it.
4. Add prices for it to `test/fixtures/capture-slate.mjs` and update the golden records (below).

## Add a sport

1. Write `site/<sport>-picks.mjs` with its rows, a captures function, a result function and a `knows(archive, id)` check. Build
   picks with `makePick`.
2. A capture job is `{tool, markets, run}`, with `view` for a tool that has several, `games` if it covers only some games, and
   `everyQuote: true` if the tool lists every posted price of its markets. `run` returns an array of picks and may throw.
3. In `scripts/track.mjs`, add the sport to `openDay` and `knows`, and call `capture(...)` with its jobs. Add its result function.
4. Have the page draw the same rows.
5. Add the sport to the frozen slate and to the page-against-tracker test.

## When something breaks

A recorded pick that a run does not find is dropped only if the run can show that the line is gone. `pick-capture.mjs` decides.

| What happened | New picks | Picks already recorded | Reported |
|---|---|---|---|
| Everything worked, the line is gone | recorded | dropped | count in the run log |
| No games, or no prices yet | none | nothing dropped | no |
| A price, slate or injury feed is old, missing, unreadable or listed as missing in the live manifest | recorded from what is there | all of that sport kept, with their tools and last price | the feed check already reports it; the reason is in the run log |
| A tool threw an error | other tools carry on | that tool's picks kept for the games it covers | yes |
| An `everyQuote` tool finds nothing although its prices are posted and it had picks | none | all of that sport kept | yes |
| A player with recorded picks is missing from the season archive | others carry on | his picks kept | yes |
| The season archive is missing while prices are posted | none | all of that sport kept | yes |

"Reported" means a `::warning::` in the deploy log, an entry in `capture.problems` of `tracker/index.json`, and a line in the
"GOING feed health" issue through `scripts/health.mjs`. The same index lists each tool's status and number of picks.

Nothing is changed once a game has started or a pick is graded. The first price and line seen are kept when either moves. The
line is not part of a pick's identity (`captureKey`), so a moved line updates the same record.

One case is not caught: an input that is wrong but complete enough to look normal, such as an archive with every player and
half of his games. The counts per tool in the index are the place to look.

## Two numbers that came from the pages

They are kept so the record stays the same sample, and they no longer follow the page.

- `nhlRecordedRows` (100): each NHL tool records its 100 highest-ranked rows, because the page drew 100. On December 30 this left out
  157 goal rows with a line, 69 of them with a price. Recording all of them would be a one-line change, but it changes what the Goals
  record is a sample of.
- `tdListed` (15): TD Data lists 15 players a team.

## Tests

- `test/pick-capture-golden.test.mjs`: 307 records from a frozen three-sport slate, made with the tracker as it was before this
  change. After an intended rule change, regenerate with `GOING_GOLDEN=write node --test test/pick-capture-golden.test.mjs` and
  read the difference before committing it.
- `test/pick-capture.test.mjs`: moved and withdrawn lines, missing and damaged feeds, failing tools, started and graded games,
  the page files deleted or changed, and each page against what the tracker recorded.

Both run the real tracker in a temporary folder with the clock stopped (`TRACK_NOW`) and the network off. To try one by hand,
copy `site/data` somewhere else and run `GOING_DATA=/that/copy TRACK_NOW=2026-12-30T16:34:00Z node scripts/track.mjs`. Never
point a test at the real tracker folder.

## Undo

Revert the commits of this change, newest first. No stored file changes shape: the monthly pick files are as before, and `capture` in
`tracker/index.json` is an extra field that older code ignores.
