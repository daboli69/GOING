# NBA winners: results (Dec 30, 2026)

Rules: PREREG.md. Programs frozen before the held-back games were opened; each run once. Grading: `judge.py`. Standard errors are by night.

## Held-back games (2,940, 2024-25 to Dec 27, 2026)
| | Winners picked | Log loss | Winners per 100 vs the favorite (se) |
|---|---|---|---|
| Closing favorite | 68.8% | .5820 | |
| **Plain average** | 68.7% | .5875 | -0.1 (0.5) |
| B. Players | 69.8% | .5848 | +0.9 (0.5) |
| B, morning version (no news) | 68.5% | .5948 | -0.3 (0.6) |
| C. Market's memory | 68.1% | .5930 | -0.8 (0.5) |
| A. Teams | 67.2% | .6006 | -1.7 (0.6) |
| Fitted weights (older games) | 69.1% | .5837 | +0.3 (0.4) |

By season the average was -1.3, +1.2 and -0.4 against the favorite. Its log loss is worse than the favorite's (+.0053, se .0022). Where the average picks another team than the favorite (219 games) it won 49%, so this is no betting edge.

## This season's games with a saved six-model forecast (289)
| | Winners picked | Log loss |
|---|---|---|
| Closing favorite | 64.0% | .6428 |
| Plain average | 63.3% | .6430 |
| Players | 66.1% | .6382 |
| Six models | 61.9% | .6832 |

Average against six models: log loss -.0402 (se .0127), one-sided p .0008; winners +1.4 per 100 (se 1.5). **All three conditions of the rule are met**, so the plain average is shown as the GOING pick. The winner gain by itself could be luck; the better chances are not.

## Read with care
- Players did best here, but in the older walk-forward tests it was 0.7 behind the favorite. The rule said a better single method is reported, not swapped in. Its live record is kept beside the average.
- "Who played" was known in these tests, including starters. Live, starters are the last five still available, and late scratches after the last run are missed. The morning version shows the cost: about 1.3 winners per 100 for Players.
- The six-model forecast is from about 8 AM ET with no news, so part of the gain is time of day.
- Leak check on three dates in the held-back seasons: changing every result, line and box score from a date on left all forecasts up to that date unchanged.

## What went wrong in the six models
Too sure: calibration slope .53 (1 is right). They picked another team than the favorite in 32 of 268 games and won 14. No injury news.

## Live record
From Dec 30, 2026 in `tracker/nba-winners.json`. First look after 200 graded games: average and Players against the closing favorite and the six models.
