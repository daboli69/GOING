# Price record

Collected from December 30, 2026 to answer later whether GOING's picks have value at DraftKings and Fanatics. Data only: no page, pick, alert or rule reads it.

The Book Lag alert loop already reads DraftKings, Fanatics, Kalshi, Novig and Pinnacle in one answer. `scripts/price-record.mjs` passes that answer to GOING's live Worker (`/ev/nba/prices` and `/ev/nfl/prices`, private), and the site refresh reads it from there. No extra request goes to the odds provider. Times are in seconds since 1970 (UTC).

## `tracker/pick-prices-YYYY-MM.json` (month of the start, UTC)
One row per NBA or NFL pick and line, written once by the refresh that made the pick and never changed.
- `key`: the pick's `k` in `picks-*.json` plus its line (or the team for a model's winner). `at`: when the pick was made. `start`: scheduled start. `odds`, `provider`, `prob`: what the pick itself carried.
- `draftkings`, `fanatics`: `[American odds, time last seen]`. `kalshi`, `novig`, `pinnacle`: `[fair chance of this side, time]`, by the +EV rule. `null`: no price on this exact game, player, stat, side and line.
- `original` (from January 1, 2027): `true` when GOING first made the pick at this time, `false` when the pick had moved to another line. Use only the originals to judge a pick, or it counts more than once. For older rows `scripts/price-check.mjs` works it out from the pick's own `first`; a pick that was withdrawn stays unknown.
- `stale` (from January 1, 2027): the sources whose price was over ten minutes old. Leave those prices out of a comparison.
- `fair`: average of the sharp chances no more than ten minutes old. `board`: when the prices were read; `null` if there was no board from the last 15 minutes.
- A pick that changes its line gets a new row. A pick without a row was made before this started, or while the step failed.

## `prices` in `tracker/ev-record.json`
- `open`: every source at the check that registered the Strong bet. Bets registered before this started have none.
- `last`: `[price or chance, time last seen by the provider, time of the last check that found it]` for each source. `check`: the last check of the game. `start`: scheduled start at that check.
- `closing`, added after the start: `verified` (still posted at a check in the last five minutes before the scheduled start), `last` (seen before that, or gone by the last check), `stale` (over ten minutes old when read), `missing`.

## Checking the record
`node scripts/price-check.mjs` reads the record on the site and reports coverage, missing prices, duplicates, invalid rows, closing prices, age and where the collector sends requests. Add `--history` after `git fetch origin tracker` to compare every saved copy, or give a tracker folder to check that instead. It asks no odds provider for anything and ends with code 1 when a row is duplicated, invalid, changed or lost.

## Known gaps
- The files in `tracker/` are public, on the tracker branch and on the site. Only the live board on the Worker is private.
- Many Unders have no price because the books post "10+ points" without the other side. That is a bet nobody could place, not a failed match.
- Ordinary picks keep their first prices only. Closing prices are kept for the Strong +EV bets.
- Two players were spelled differently by the provider until January 1, 2027 (Bub Carrington, Cam Thomas). Their older rows have no prices and stay that way. The check lists new cases under `neverMatched`.
- The loop stops 60 minutes before the last start of a sport, so the last game or games of a day have `last`, not `verified`. Closing that gap needs more requests to the odds provider.
- NHL and college are not in the answer the loop reads. NFL rush attempts, pass attempts and completions are not either.
- A late change of start time counts as the scheduled start only once the provider has it.
