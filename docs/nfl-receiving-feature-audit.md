# GOING LONG receiving-yard signal audit

## Data and design

GOING LONG already uses target volume in its receiving projection and compares recent and season target share when scoring legs. The archived hit probability is calculated from the applicable game results with shrinkage. This audit tested whether a recent change in target share or intended air yards helps either probability in isolation. It uses GOING's own pregame receiving-yard lines and does not import the chart's correlations or treat them as coefficients. [Receiving inputs](../site/nfl.mjs) · [Parlay probability and ranking](../site/nfl-parlay-engine.mjs)

The public tracker pull contained 7,287 legs and agreed with its index count at 6:07:46 p.m. ET on November 30, 2026. The evaluation keeps one current receiving-yard line per player-game across WR, TE, and RB. It uses only the latest fresh pregame observation with a stored GOING probability. When both sides remained at the same observation, it preferred the side that qualified, then Over. Only archived official binary grades with known receiving yards are scored. The selection of a line or side does not use the result. All evaluated quotes came from Kalshi. [Public tracker index](https://goingplaybook.com/data/tracker/nfl-parlay-legs-index.json)

Each feature compares the receiver's last three verified same-team appearances with the earlier same-team stint, with at least three earlier appearances. Target share is the player's identified targets divided by the team's identified targets. Air yards per appearance count intended air yards on completions and incompletions, including negative air yards. Positive offensive snaps establish zero-target appearances. Missing depth remains unknown. The same matched rows are used for both candidates and the baseline. Historical play-by-play is reconstructed from the public nflverse archive with a 36-hour lag from past kickoff. This restricts features to completed earlier games and leaves time for publication. The final archive may contain stat corrections that were unavailable in the original version. [nflverse update schedule](https://nflreadr.nflverse.com/articles/nflverse_data_schedule.html) · [Play-by-play data dictionary](https://nflreadr.nflverse.com/articles/dictionary_pbp.html)

The candidate adds one regularized signal to the fixed GOING log-odds, with separate fits for target share and air yards and no combined arm. The directional coefficient is constrained to be nonnegative so support for the proposed role-based boost must come from the fit. The scale is 5 percentage points of target share or 20 air yards per appearance, oriented toward the side that was quoted. Results through November 23 had to be graded before noon ET on November 25 to enter training. November 25–29 was held out. No model weights were optimized on the later window.

## Results

The audit retained 494 pregame player-game lines, of which 470 had verified outcomes and 338 met both feature requirements. The training data had 214 of 298 verified lines with features across 24 games, five dates, and two NFL weeks. The holdout had 124 of 172 across 15 games, four dates, and one NFL week. The archived grades gave a 42.74% hit rate on the held-out sides compared with GOING's mean probability of 49.98%.

Both fitted coefficients were **zero**. The fitted alternatives therefore reproduce GOING's held-out Brier score of **0.24779**, log loss of **0.68873**, and average overprediction of **7.24 percentage points** exactly. A zero paired difference here means the probabilities were identical by construction.

I also evaluated a fixed, exploratory positive boost after the fitted coefficients landed at zero. The boost was 0.10 log-odds per unit, about 2.5 probability points from 50%. It was evaluated on the exact same lines.

| Later group | Legs / games / dates | Target-share boost Δ Brier | Air-yards boost Δ Brier |
| --- | ---: | ---: | ---: |
| All screened lines with both features | 124 / 15 / 4 | +0.00676 | +0.00600 |
| Qualifying recommendation sides | 13 / 8 / 2 | −0.00164 | −0.00382 |
| Pregame quarterback change | 12 / 4 / 1 | −0.00345 | −0.00322 |
| Pregame teammate absence | 50 / 12 / 4 | +0.00949 | +0.00789 |

Positive differences mean worse than GOING's current probability. For the full pool, log loss rose to 0.70249 with target share and 0.70091 with air yards. Average overprediction rose to 7.76 and 7.84 percentage points, respectively. The paired game-cluster Brier intervals were [+0.00230, +0.01131] and [+0.00183, +0.00992]. Date-cluster intervals were [+0.00048, +0.00880] and [+0.00353, +0.00689]. Both use 2,000 resamples and describe the captured window. The qualifying and quarterback-change game intervals span improvement and harm. The latter group comes from one date, which gives no independent date-level interval. Pregame role-change groups overlap.

As a score check, 121 of the 124 held-out receiving yard totals matched a fresh sum from the archived play-by-play exactly. All three deltas were in Chicago at Detroit. The ESPN final independently confirmed all three stored totals. In particular, the raw play sum would have flipped Jameson Williams over 59.5 from a hit to a miss. This evaluation uses the verified final receiving total for the outcome and the play-by-play for pregame usage features. [ESPN final](https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873081)

## Decision and replay

The tested probability boosts did not earn integration. The broad pool worsened under fixed boosts, while just 13 held-out legs were recommendations and the whole holdout covers one NFL week. A promotion decision needs at least four distinct held-out weeks. The comparison concerns probability accuracy and does not measure betting returns.

    node scripts/audit-nfl-receiving.mjs <tracker-rows.json> <schedule.json> <nfl-archive.json> <nfl-extra.json> [prospective-output.json]

The research files are in `%LOCALAPPDATA%/GOING/research/nfl-receiving`. The detailed replay includes calibration bins, paired game- and date-cluster intervals, and fingerprints for the four input files. At 6:43:49 p.m. ET on November 30, the prospective capture froze the three forecasts for 12 Carolina–Tampa Bay props before kickoff. The fitted alternatives matched the current probabilities on all 12. The capture's file SHA-256 is `888baf40ccfe129c20f97a5418bc528a7a28bfa2c8c240f849144500708a5747`.
