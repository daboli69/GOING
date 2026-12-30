# FTN charting and NFL receiving props: rules written before any 2025 or 2026 result

**Question.** Do FTN's play tags (drops, catchable, contested and created catches, first read, screens, play action, blitzes) improve
GOING LONG's receptions and receiving yards projections, beyond what free play-by-play already gives?

**Data.** nflverse FTN charting 2022 to 2026 (through Week 16), joined to play-by-play targets by game and play. Player-games and the C1-NFL
projection come from `research/nfl-opportunity` with its frozen settings. Rows: RB, WR, TE with 3+ earlier games that season. Every
feature uses earlier games only (decay .9 a game, carry-over .3), shrunk toward the position average.

**Models** (negative binomial on a log scale, ridge penalty)
- M0: C1-NFL with a level and slope by position.
- M1: M0 plus free play-by-play: target depth, yards after catch per catch, catch rate over expected for depth (cp), team pass attempts
  a game, the opponent's catches and yards allowed per target.
- M2: M1 plus FTN. Player: drop rate, catchable share, contested share, created-catch share, first-read share, screen share, play-action
  share, and "luck" (catches minus the catches expected from the tags). Quarterback side: team catchable share. Opponent: catchable and
  contested share allowed, blitz rate.

**Fitting.** Penalty chosen by fitting on 2022-23 and scoring 2024, for M1 and M2 separately. Then refit on 2022-24. Test: 2025 and
2026 together, opened once.

**Primary result.** Loss (negative log likelihood per player-game) of M2 minus M1, for receptions and receiving yards. The interval
resamples whole weeks. Benjamini-Hochberg at 10% over the two.

**Pass:** the interval is below zero, both test seasons point the same way, and the gain is at least .002 (receptions) or .004 (yards),
about a tenth of what C1-NFL gained over a season average. Otherwise nothing goes on the site.

**Secondary, reported but not deciding.** M1 against M0. "Luck" alone added to M1. At real two-sided 2026 lines in GOING's tracker: does the
M2-over-M1 change predict the result beyond the no-vig price?

**License.** FTN data is CC-BY-SA 4.0. If anything ships, that piece must be offered under the same terms, with FTN and nflverse named.
