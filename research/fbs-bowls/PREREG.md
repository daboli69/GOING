# FBS bowls and missing players: rules written before any test (2026-12-29)

Base forecast: FBS v2 exactly as shipped (research/fbs-v2). Development: 2015-2023. Holdout: 2024, 2025 and 2026 to date.
Every coefficient is fitted on development only. "Bowls" are ESPN postseason games, playoff games included.

**Who is missing.** Read from the play-by-play of the game itself, so history has perfect news. This is an upper bound
on what the live version can do.
- Regular quarterback: most pass plays for the team over its last 4 games (30 or more). Out if he has no pass or run in the game.
- Regular skill players: 8% or more of the team's runs and targets over its last 6 games, not a passer. `skill` is
  the summed share of those with no run or target in the game.
- `qbval`: the missing quarterback's EPA per pass play over those games minus the season's average, times 30.

**Tests**
- B1. Do missing players move the result beyond v2? Regress (margin - v2) on home-minus-away qb, skill and qbval in
  development. One fit on all games, one on bowls only.
- B2. Does adding them cut margin error on holdout games (a) in bowls, (b) in every game with a player missing? Pass: lower mean
  absolute error, paired t <= -2.
- B3. In bowls and in all games: margin = c + a*v2 + b*(line), fitted on development. Pass: lower holdout error than v2, t <= -2. Also
  reported against the line alone.
- B4. Totals: the same for the total, with the sum of missing players instead of the difference.
- B5. Win chance: log loss of the shipped number, the B2 number and the B3 number on holdout bowls.

**Ship rules.** B2 (either part) passes: missing players change the forecast. B2 fails: they are shown as information and
the size is not applied. B3 passes: the page shows a "best estimate" that includes the line. v2 stays visible, and the early-line forward test keeps using plain v2.
No result here makes a bet: a forecast that includes the line cannot be compared with that line.

## Addendum 1: the backup quarterback (written 2026-12-29, before the test)
When the regular quarterback is out, `bval` rates the quarterback who plays: his career EPA per pass play before the game minus the season's average,
pulled to a typical backup by 60 plays (average of development backups), times 30. History uses the quarterback with the most pass plays in the
game; live uses the one most books list. Fit on development bowls: qb, skill, qbval, bval.
- **B6.** Pass: lower mean absolute error than the B2 bowl version on holdout bowls with a quarterback out, t <= -2. If it fails, the forecast stays as it is.
