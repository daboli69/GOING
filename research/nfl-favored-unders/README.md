# NFL favored Unders: forward test

Registered 2026-12-28, before any game it covers.

**Rule** (`FAVORED_UNDERS`, `favoredUnder` in `site/nfl-parlay-engine.mjs`): a main-line NFL prop Under, not a touchdown market, priced -299 to
-140, where the two sides together cost no more than 6% over 100%. Each player, stat and line counts once at its last quote before kickoff.
Games from 2026-12-28.

**Why:** on tracked legs from Nov 15 to Dec 27, 2026 these Unders won 5.2 points more often than their price needs (817 legs, standard error 1.7
points, clustered by game): +4.4 through Dec 6 and +6.1 after. It was found by looking through many groups, so part of it is probably luck. The
same rule on NBA props lost 0.8 points (7,037 legs).

**Decision:** at 300 graded legs, the edge must be above zero by two standard errors (clustered by game) to be promoted to any board. Until then
it appears only as a breakdown on the NFL Leg Tracker. Changing any number restarts the test.
