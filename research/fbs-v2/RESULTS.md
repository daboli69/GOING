# FBS v2 results

Rules: `PREREG.md` (written before any test, with three dated addenda). Holdout: 2024, 2025 and 2026 through Dec 18,
2,741 finished games. Settings were chosen on 2015-2023 only and not changed afterwards.

## In plain words
- **The new model is more accurate.** v2 reads every play (expected points per play, success rate, explosive plays,
  garbage time removed), adjusts for opponents and starts each season from last season's ratings, scaled by how much
  production returns. It missed final margins by 12.7 points per game against 13.2 for the live v1, and totals by
  12.6 against 13.1. Both gains are far beyond chance. It is now the forecast on the page.
- **It is still less accurate than the closing line** (11.9 on margins, 12.4 on totals). No public-data model is
  expected to beat the close, and v2 does not.
- **It beats early lines.** When v2 was 3+ points away from the opening line, the line moved toward v2 by the close:
  0.67 points on spreads (1,324 games, t 8.7) and 1.14 points on totals (1,123 games, t 14.4). Betting v2's side at
  the opening number won 52.6% of spreads and 56.6% of totals (descriptive, not a pre-registered test).
- **It does not beat closing lines.** v2's 3+ point disagreements with the close won 49.7% (1,321 bets), below the
  52.4% needed. Any value is gone by kickoff, so a v2 gap is only worth betting while the line is still near where it
  opened.
- **Trends do not beat the line.** Every trend the FBS Trends engine would have published since 2016 was graded
  after it was found (22,511 trend bets). In 2024-2026 the top trend per game won 49.0% of spreads (959) and 48.4% of
  totals (1,059); all trends 51.8% of spreads and 47.2% of totals. A stronger trend record did not predict a better
  result once the line is known. Trends stay on the page as information, not plays.
- **Weather:** the NFL angles point the same way in college (more Unders in rain, wind, cold and snow) but none is
  clear enough to bet. They stay on the page as leans.

## Pre-registered tests
| Test | Result | Pass |
|---|---|---|
| H1 margin error, v2 vs v1 | 12.67 vs 13.25 points, Diebold-Mariano t -7.4 | Yes |
| H2 closing value from the open, spreads (3+ gap) | +0.67 points, 1,324 games, t 8.7 (639 toward, 453 away) | Yes |
| H3 against the close, spreads (3+ gap) | 657 of 1,321, 49.7% (95% low 47.0%) | No |
| H4a total error, v2 vs v1 | 12.64 vs 13.07 points, t -6.5 | Yes |
| H4b closing value from the open, totals (3+ gap) | +1.14 points, 1,123 games, t 14.4 | Yes |
| H5 winner log loss | v2 0.490, v1 0.507 (all games); priced games: market 0.512, v2 0.531, v1 0.548 | Reported |

Benjamini-Hochberg across the betting claims (H2, H3, H4b): H2 and H4b pass, H3 does not.

By season (margin error, points): 2024 v2 13.0 / v1 13.6 / close 11.9; 2025 12.3 / 12.8 / 11.9; 2026 12.7 / 13.3 / 11.7.
Postseason (97 games): v2 11.6, v1 11.7.

## Trends (T1, T2)
| Trend bets, holdout 2024-2026 | Bets | Won | Pass |
|---|---|---|---|
| Top trend, spread | 959 | 49.0% | No |
| Top trend, total | 1,059 | 48.4% | No |
| Top trend, moneyline | 120 priced | +14.1% per bet, t 1.5 | No |
| All trends, spread | 1,727 | 51.8% | No |
| All trends, total | 1,590 | 47.2% | No |
| All trends, moneyline | 352 priced | +5.7% per bet, t 1.0 | No |

Development (2016-2023) looked similar: all-trend spreads 52.4% of 4,275, totals 51.0%. T2 (logistic regression of the
cover on the trend's shrunk record, spread size controlled, clustered by game): holdout coefficient +0.40, z 1.6,
one-sided p 0.056; development -0.16. Not a pass.

## College weather (W1)
Observed weather at kickoff, 10,225 outdoor games with a closing total. Dry, calm, mild games finished 0.66 points
over the total on average.
| Condition | Games | Total vs close | Under rate | t | Pass |
|---|---|---|---|---|---|
| Rain (0.1+ inch in the game window, above 34°F) | 381 | -1.16 | 55.8% | -1.45 | No |
| Wind 20+ mph | 48 | -2.64 | 62.5% | -1.11 | No |
| 20°F or colder, dry | 16 | -2.81 | 62.5% | -0.84 | No |
| Snow | 69 | -2.80 | 62.3% | -1.40 | No |
Same direction as the NFL research in every case, none clear enough to bet. They stay on the page as leans.

## Checks on the early-line result
- **Timing.** The opening line could have been posted before the previous week's games, and the model might be
  using results the opener did not have. Refitting with the most recent 7 days of results withheld, the edge shrinks
  but remains (first run's data: spreads +0.45, t 6.1; totals +0.82, t 10.4); with 14 days withheld, totals still
  +0.67 (t 8.8). Not pre-registered; reported as a robustness check.
- **By season** (spreads, first run): 2024 +0.22, 2025 +0.60, 2026 +1.28. The opening-line source changed from ESPN
  BET (2024-25) to DraftKings (2026); a larger 2026 effect may partly reflect how early DraftKings posts its first
  number.
- **The market-anchored layer** (predicting the close from the open and v2) did not help: its predicted closes
  missed by 1.95 points against 1.81 for "the close equals the open". Not shipped.
- **Data fix.** A schedule bug (ESPN's postseason query returning the whole calendar year) was found after the first
  holdout run. Data were rebuilt and the holdout re-run once with frozen settings. First run vs re-run: H1 12.63 vs
  12.67, H2 +0.74 vs +0.67, H3 49.3% vs 49.7%, H4b +1.14 vs +1.14. Conclusions unchanged.

## Limits
- Opening lines exist for 2014-2016, part of 2023 and all of 2024-2026 in ESPN's feed; none for 2017-2022.
- What ESPN calls the open is the first number its partner book posted, which can carry low limits.
- Returning production uses players who record a play this season, which is known after the fact for injured players.
- No recruiting, coaching, injury or opt-out data (not public without logins).

## What shipped
- v2 is the forecast on GOING FBS Ensemble Forecasts (v1 shown beside it), refreshed from the daily play file
  (`scripts/fbs-v2.py`, same code as this research; production matched research within 0.05 points on 69 past games).
- "Early-line play" tags (rules in Addendum 3) and an early-line forward test from 2026-12-19, judged after 300 bets.
- Trend notes per game and the college weather check, both as information.

## Files
`pbp.py`, `lines.mjs`, `weather.mjs` (raw data); `dataset.py`, `model.py`, `elo.py`, `v1.mjs` (model and baseline);
`tune.py` (development tuning, tune*.json); `evaluate.py` -> `results.json` (run1/ holds the first run);
`trends.mjs`, `side_tests.py` -> `side_results.json`; `export.py` -> `scripts/data/fbs-v2-state.json`.
