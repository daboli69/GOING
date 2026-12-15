# NBA prop fair prices: forward tests (registered 2026-12-15, before any game on or after 2026-12-15 is scored)

Frozen inputs: model C1-D (research/nba-opportunity, `scripts/data/nba-opportunity-params.json`), the recalibration
map in `walkforward_results.json` (`frozen_map`, by stat), and the fee rules in `site/fair-price.mjs`. Nothing below
may be refit on the forward period.

Data: DraftKings two-sided main lines (Over and Under at the same line) captured before tip by the NBA leg tracker
(`data/tracker/parlay-legs-*.json`), graded won or lost, games from 2026-12-15 onward. The model probability for a
date is rebuilt from box scores before that date only. Intervals resample whole dates (2,000 draws).

| Test | Measure | Pass | Earliest read |
|---|---|---|---|
| F1 | Log loss, recalibrated model minus DraftKings no-vig | whole interval below 0 | 30 slates |
| F2 | Calibration slope of the recalibrated model | interval contains 1 | 30 slates |
| F3 | Return per unit betting the side with model edge of at least 2% (then 5%) at the DraftKings price | whole interval above 0 | 30 slates and 500 bets |
| F4 | Calibration slope of DraftKings no-vig (from VALIDATION-RESULTS row I) | interval above 1 | 30 slates |

Decision rules, fixed now:
- F3 passing at 2% or 5% sets the published minimum edge to the smaller passing size, and the props page may then
  mark lines that meet it. Until then the columns stay fair prices only.
- F1 failing with F2 passing means the probabilities are honest but the market knows more: keep the model as a
  reference price, not a betting input.
- F2 failing means the recalibration map no longer holds; the page reverts to raw model probabilities labeled as
  uncalibrated until a new map passes a new pre-registered test.
- Results are reported whether they pass or fail, in `forward_results.json` and on the Fair Price Calibration page.
