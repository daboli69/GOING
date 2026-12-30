# FTN charting and NFL receiving props: results

Rules: PREREG.md, committed before any test result (5352a95). Fit on 2022-24, tested once on 8,819 player-games from 2025 and 2026
(through Week 16). Loss per player-game, lower is better; intervals resample weeks. Full numbers: `results.json`.

| | Receptions | Receiving yards |
|---|---|---|
| C1-NFL, level and slope by position (M0) | 1.5419 | 3.2915 |
| + free play-by-play (M1) | 1.5382 | 3.2862 |
| + FTN tags (M2) | 1.5390 | 3.2865 |
| **M2 minus M1 (primary)** | **+.0009 (+.0002 to +.0016)** | **+.0003 (-.0009 to +.0017)** |
| M1 minus M0 | -.0038 (-.0056 to -.0019) | -.0054 (-.0069 to -.0039) |
| "Luck" added to M1 | +.0002 (-.0001 to +.0005) | +.0001 (-.0002 to +.0002) |

**Verdict: FTN fails.** It makes receptions worse and does nothing for yards. "Unlucky" receivers (fewer catches than their targets deserved)
did not bounce back more than the projection already expects. Nothing from FTN goes on the site.

**Lead from a secondary comparison.** The free play-by-play numbers used as the control improved both stats in both seasons. Leaving one out
at a time, team pass attempts matter for both stats, the opponent's catch rate mostly for receptions, and target depth and yards after catch
for yards.

**At real lines** (`price.py`: 2,199 two-sided Kalshi lines, 23 slates, Nov 15 to Dec 28, 2026): price .679, M0 .730, M1 .725, M2 .722. The
price is far better than every model. The M1-over-M0 change did carry weight beside the price (.68, .27 to 1.31); the M2-over-M1 change was not
clear (.74, -.05 to 1.59). Neither decides anything: the period is short, and these were secondary checks. The change needs a frozen forward test
before it is called a signal.
