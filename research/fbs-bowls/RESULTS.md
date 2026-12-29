# FBS bowls and missing players: results (2026-12-29)

Rules: `PREREG.md`. Numbers: `results.json` (`python3 test.py`). Holdout: 2024, 2025 and 2026 through December 27.

**How accurate v2 is.** 2,704 holdout games with a line: 74.1% of winners (favorites 75.8%), margin miss 12.65 (closing line 11.87), total miss
12.66 (12.42). 116 bowls: 64.7% of winners (favorites 66.4%), margin miss 12.12 (line 11.16), total miss 13.74 (13.78).

- **B1.** In development bowls a missing regular quarterback is worth 6.4 points (t -2.9) plus his own value, and missing runners and receivers
  9.1 points times their share (t -1.7). Over all games the quarterback is worth 1.4: v2 already carries recent games without him.
  The closing line has the quarterback in full (-0.1, t -0.2).
- **B2 passes in bowls** (12.12 to 11.20, t -2.4; 39 bowls with a quarterback out 14.07 to 11.32, t -2.7). It fails across all games with someone missing
  (12.27 to 12.25, t -0.6). So the forecast counts missing players in bowls only.
- **B3 passes against v2** (12.65 to 11.88, t -8.6), not against the line alone (11.87). The weights are 0.94 line and 0.05 model: the
  best estimate is the line with a little of the model.
- **B4.** Missing players do not improve totals (t -0.1). The blend with the line does (12.61 to 12.43, t -2.8).
- **B5.** Bowl win-chance log loss: v2 0.625, with missing players 0.614, best estimate 0.588, market 0.582.

**After the fact, not a rule:** knowing who sits, bets of 3+ points at the opening line went 39-19 in holdout bowls but 37-38 in development, and the
line moved 2.9 and 1.3 points toward them. Nobody has that news when a line opens, so this is no proof of an edge.

## Seeing it before kickoff
ESPN's college injury feed and depth charts are empty. Sportsbook player props show who books expect to play. Rule: a team is read once 8 books list
its best-covered player; a regular listed by under a fifth of that number is likely out. The rule was chosen on the 19 bowls and playoff games below, so
its real test is the live log (`tracker/fbs-bowl-outs.json`). At the final prices it marked 12 regulars, and 11 did not play. It found 5 of 7 missing
quarterbacks and 6 of 24 missing runners and receivers. One request an hour, counts only, no prices kept.

**Limits.** The size was fitted on who really played. Transfers, coaching changes, linemen and defenders are not seen. The backup's own quality is
not counted, so a good backup makes the change too big.

## Addendum 1: the backup quarterback
**B6 fails.** Rating the backup on his own past plays did not help: 11.46 points missed against 11.33 in 39 holdout bowls with a quarterback out
(t 0.4). Most backups have too few plays to rate. The forecast stays as it was.
