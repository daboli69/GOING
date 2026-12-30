# Price record

Collected from December 30, 2026 to answer later whether GOING's picks have value at DraftKings and Fanatics. Data only: no page, pick, alert or rule reads it.

The Book Lag alert loop already reads DraftKings, Fanatics, Kalshi, Novig and Pinnacle in one answer. `scripts/price-record.mjs` passes that answer to GOING's live Worker (`/ev/nba/prices` and `/ev/nfl/prices`, private), and the site refresh reads it from there. No extra request goes to the odds provider. Times are in seconds since 1970 (UTC).

## `tracker/pick-prices-YYYY-MM.json` (month of the start, UTC)
One row per NBA or NFL pick and line, written once by the refresh that made the pick and never changed.
- `key`: the pick's `k` in `picks-*.json` plus its line (or the team for a model's winner). `at`: when the pick was made. `start`: scheduled start. `odds`, `provider`, `prob`: what the pick itself carried.
- `draftkings`, `fanatics`: `[American odds, time last seen]`. `kalshi`, `novig`, `pinnacle`: `[fair chance of this side, time]`, by the +EV rule. `null`: no price on this exact game, player, stat, side and line.
- `fair`: average of the sharp chances no more than ten minutes old. `board`: when the prices were read; `null` if there was no board from the last 15 minutes.
- A pick that changes its line gets a new row. A pick without a row was made before this started, or while the step failed.

## `prices` in `tracker/ev-record.json`
- `open`: every source at the check that registered the Strong bet. Bets registered before this started have none.
- `last`: `[price or chance, time last seen by the provider, time of the last check that found it]` for each source. `check`: the last check of the game. `start`: scheduled start at that check.
- `closing`, added after the start: `verified` (still posted at a check in the last five minutes before the scheduled start), `last` (seen before that, or gone by the last check), `stale` (over ten minutes old when read), `missing`.

## Known gaps
- The loop stops 60 minutes before the last start of a sport, so the last game or games of a day have `last`, not `verified`. Closing that gap needs more requests to the odds provider.
- NHL and college are not in the answer the loop reads. NFL rush attempts, pass attempts and completions are not either.
- A late change of start time counts as the scheduled start only once the provider has it.
