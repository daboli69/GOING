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
2. A capture job is `{tool, markets, run}`, with `view` for a tool that has several and `games` if it covers only some games.
   `run` returns an array of picks and may throw. It must account for every price it can match: a pick the tool's own rule leaves
   out (bench player, ruled out, edge too small) is returned with `skip: 'reason'`. It is not recorded. Without it, the tracker
   takes the posted price for one that was not matched and keeps the pick.
3. In `scripts/track.mjs`, add the sport to `openDay` and `knows`, its price feed to `series` in `market-data.mjs`, and call `capture(...)` with its jobs. Add its result function.
4. Have the page draw the same rows.
5. Add the sport to the frozen slate and to the page-against-tracker test.

## When something breaks

A recorded pick that a run does not find is dropped only if the run can show that the line is gone. `pick-capture.mjs` judges the
tools and feeds, `quote-check.mjs` the price rows, one pick at a time.

| What happened | New picks | Picks already recorded | Reported |
|---|---|---|---|
| Everything worked, the line is gone | recorded | dropped | count in the run log |
| No games, or no prices yet | none | nothing dropped | no |
| A price, slate or injury feed is old, missing, unreadable or listed as missing in the live manifest | recorded from what is there | all of that sport kept, with their tools and last price | the feed check already reports it; the reason is in the run log |
| A tool threw an error | other tools carry on | that tool's picks kept for the games it covers | yes |
| A price row has no name, an unknown market, a game that is not on the slate or no line | the row is not used | every pick the row may belong to kept, with its last price | yes |
| A price is not a possible American price, or a row has none at all | recorded without that price | that pick kept, with its last price | yes, once a pick is kept |
| A player's price is posted, but a tool that recorded him neither picks it nor says why not | others carry on | that pick kept | yes |
| A pick goes missing while its game and market has a name that matches no player and was not there before | others carry on | the missing picks of that game and market kept | yes |
| A tool leaves a player out by its own rule | | dropped, as always | no |
| A player with recorded picks is missing from the season archive | others carry on | his picks kept | yes |
| The season archive is missing while prices are posted | none | all of that sport kept | yes |

"Reported" means a `::warning::` in the deploy log, an entry in `capture.problems` of `tracker/index.json`, and a line in the
"GOING feed health" issue through `scripts/health.mjs`. The same index lists each tool's status and number of picks.

Nothing is changed once a game has started or a pick is graded. The first price and line seen are kept when either moves. The
line is not part of a pick's identity (`captureKey`), so a moved line updates the same record.

**Unknown names.** Some names never match: rookies, "Elias Pettersson (#25)". They are not faults, but one could also be a recorded
player whose name was damaged. Two prices posted together belong to two people, so the tracker keeps when each unknown name first
appeared (`capture.strangers` of `tracker/index.json`) and compares it with the last time the pick's own price was seen in a complete
feed. That is `at`, unless the pick has `confirmed`: an incomplete feed can hold an old price next to the damaged one that replaced
it, so a sighting there moves `at` and leaves the earlier time in `confirmed` (null if there is none). The next complete feed removes it.
- The name was there then: it is someone else, and the missing pick was withdrawn.
- The name is newer, or nothing is known about it: it may be the pick, so the pick stays.

Only a complete feed adds or removes names. An index that is missing, damaged or older than the picks counts as knowing nothing, so
the first run is the careful one. Team defenses and "No Touchdown" are never taken for a player.

The price of this care: a line really taken down in the same hour a new name appears in its game and market, or in the first run without a
list, cannot be told from a damaged name. That pick stays until the name leaves or the game starts, and is then graded at its last
price. Picks seen beside that name are judged as usual from the next run on. The same goes for a line
seen only in incomplete feeds.

**At the source.** `market-data.mjs` counts an open, priced listing without a player name or line as a market that was not read, so
the live manifest reports it. On December 30 none of 2,680 open listings in seven markets was like that.

These are not caught:
- Rows that are simply absent while the manifest says the feed is complete look the same as lines taken down.
- A wrong value that is possible: one player's name on another's price, or a line of 25.5 for 15.5.
- An archive with every player and half of his games. The counts per tool in the index are the place to look.

## The record on disk

`record-files.mjs` saves all changed files as one step. They are written in full beside the old ones, then `record.commit` is put in
place, then they are moved over the old ones. A run stopped before the commit leaves the old record, one stopped after it is finished
by the next run, or by `tracker-store.sh` before it stores a copy. A month that loses its last pick is saved as an empty list and
left out of the index. A month file that cannot be read stops the run before anything is written: restore it as the
[runbook](RUNBOOK.md) says. A damaged promo or ensemble log is reported and left alone.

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
- `test/quote-check.test.mjs`: damaged and unmatched prices in every sport, next to real withdrawals, and recovery.
- `test/record-files.test.mjs`: the tracker killed at every step of its save, emptied months, damaged files.

They run the real tracker in a temporary folder with the clock stopped (`TRACK_NOW`) and the network off. To try one by hand,
copy `site/data` somewhere else and run `GOING_DATA=/that/copy TRACK_NOW=2026-12-30T16:34:00Z node scripts/track.mjs`. Never
point a test at the real tracker folder.

## Undo

Revert the commits of this change, newest first. If a run was cut off just before, first run
`node scripts/record-files.mjs recover DIR` on the tracker folder. No stored file changes shape: the monthly pick files are as before, and `capture` in
`tracker/index.json` is an extra field that older code ignores.
