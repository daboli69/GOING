# King of the Court: betting lines and spread (Dec 29, 2026)

Question: does the PRA (points + rebounds + assists) projection get better with the betting lines, and are the lead chances sized right?

Data: every slate from Nov 2 to Dec 27, replayed with box scores from before each date, and Kalshi's last pregame points, rebounds and assists lines
from the leg tracker (37 slates with lines; `lines.mjs` finds the line at which Over and Under are even). Both used the players who actually played.
Spread fitted on slates before Dec 1, checked on slates from Dec 1.

| Projection, players at 28+ PRA (853) | Average miss |
|---|---|
| Before | 7.84 |
| Season average | 7.42 |
| Betting lines | 7.21 |

At 25+ PRA the lines were 0.51 closer (t = 7.0 by slate, 1,243 players).

Chance given to the actual leader (log loss, lower is better), with the exact rule used:

| Slates | Before | New spread only | New spread and lines |
|---|---|---|---|
| Nov 2 to Nov 30 (27, used for fitting) | 3.26 | 2.99 | 2.85 |
| Dec 1 to Dec 27 (24, check) | 2.39 | 2.15 | 2.10 |

On the check slates the top pick led 11 times, against 7.8 expected and 10 before.

Limits: the comparison of leaders rests on 24 later slates (t = 1.8). Several weights were tried, and 50%, 75% and 100% lines did about the same.
The lines are the last ones before tip; earlier in the day they know less. Most of the gain is likely minutes and injuries the lines already count.
Nothing here says the Fanatics "Most PRA" price can be beaten.

Rule used: projection = 75% lines + 25% ours; spread = sqrt(10% own variance + 90% of 1.65^2 x projection), never under 4.

Run from a folder with `t/` (tracker branch files) and `nba-2027.json`, with `W` set to the repository: `lines.mjs`, `bt.mjs`, `fit.mjs`.
`bt.mjs` has to run on the version from before this change: it reads the projection as it was.
