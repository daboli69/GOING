# Strong +EV bets: forward test

Set on 2026-12-29, before the first tracked bet. Do not change the rule while it runs; a new rule starts a new record.

- **Bet:** Fanatics or DraftKings, NBA or NFL, props and game lines. At least two of Kalshi, Novig and Pinnacle have a usable fair chance, and each is 2 to 10 wins per 100 above what the price needs (`agree` in `scripts/plus-ev.mjs`, with its `RULES`).
- **When it counts:** the same line at the same book is Strong in two checks in a row. The price is the one at the second check. One bet per player, stat and side in a game: the first one found.
- **Result:** settled by the odds provider from the official stats. Pushes and voids do not count.
- **Measure:** wins minus the wins the prices needed, per bet, with errors clustered by game. The bar for "proven" is t 3 with at least 20 games.
- **Expected from the past month:** +6.5 per 100 at Fanatics (t 3.3), +2.9 at DraftKings (t 1.8). About 800 results are needed to confirm an effect of 5.

**College football (added 2026-12-31).** The list also shows college game lines, chosen by the same rule. The past-price test had none, so its Strong bets are recorded apart (`fbs` in the record) and never count in this test.
