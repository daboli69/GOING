# TD Board: counting games without a chance

December 29, 2026. A backup who plays now and then used to get a full game's share of his team's touchdowns, because only the games where he had a carry or target were averaged.

**Change.** A game he played on offense without a carry or target counts as zero. A game he missed since joining the team counts as half a game. All positions.

**Replay.** Weeks 5 to 16 of 2026, each week from earlier weeks only, scored on the 102 games whose pregame board was saved (2,365 players not ruled out).

| | Before | After | Scored |
|---|---|---|---|
| Log loss | 0.39573 | 0.39172 | |
| Third back and lower | 9.7% | 8.1% | 6.0% to 6.4% |
| Second back | 21.9% | 22.3% | 19.4% to 19.9% |
| Lead back | 40.2% | 42.2% | 46.4% |

The gain is 0.093 per game (t 2.7 by game). Six versions were tried on the same games: running backs only gained 0.02 to 0.03, all positions 0.07 to 0.09. The half game is a choice made on these games, so expect a smaller gain later. Backups are still a little high.

**Not changed.** The Fanatics TD Jackpot falls back to this model when a player has no Kalshi price, and its forward test started December 24. It keeps the old number (`jackpotModel`), which the saved board stores beside the new one.
