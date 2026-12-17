# NFL weather: results (run 2026-12-17)

Pre-registration: PREREG.md. Data: 3,259 outdoor and open-roof US games, 2010 through Week 14 of 2026. 99.3% have
airport observations and every game has a GFS MOS forecast issued at least 6 hours before kickoff (median lead 8.1 hours).
Checks against the Fantasy Points article: the wettest game is ATL at TB, 2026 Week 8 (36.6 mm here, 34.2 mm there), and
the windiest is LV at CLE, 2020 (38.0 mph here, 38.2 there). Observed temperature matches nflverse's game notes at r = .975.

## Changes made after seeing output

1. GFS MOS lists a precipitation type every hour, even when no precipitation is expected. The first run counted 560 cold
   games as "forecast snow", which also left the 20°F-or-colder group empty. Snow now requires the snow type (or a 50%+
   conditional snow chance) together with a 30%+ precipitation chance, or forecast snowfall. This changes the snow and
   cold rows only. The rain rule, which already required temperature above 34°F, gave the same 363 games before and after.
2. The first run also left cold or snowy games out of the wind groups, which the pre-registration did not say to do.
   The wind groups now include them, as written.

## W1: Under when rain is forecast (50%+): PASS

| Sample | Games | Record | Win rate | ROI | p (vs 52.38%) | Points vs total |
|---|---|---|---|---|---|---|
| 2010 to Week 14 2026 | 363 | 209-150-4 | 58.2% | +13.3% | .015 | −1.95 |
| 2010-17 | 154 | 81-71-2 | 53.3% | +4.7% | .44 | −0.69 |
| 2018-26 | 209 | 128-79-2 | 61.8% | +19.7% | .004 | −2.88 |

This agrees with the article (59.7% over 478 games from 2001). It is not independent evidence: the seasons and the game
results are the same, and only the weather source differs. The forward test from Week 15 is the independent check.

## W2: what the betting total left out

| Forecast | Games | Points vs total | 95% interval | Result |
|---|---|---|---|---|
| Rain 50%+ | 363 | −1.95 | −3.29 to −0.66 | PASS |
| Wind 15-19 mph | 235 | −1.22 | −2.88 to +0.39 | fail |
| Wind 20+ mph | 96 | −1.18 | −3.73 to +1.40 | fail |
| 20°F or colder | 62 | −1.61 | −5.72 to +2.52 | fail |
| Snow | 73 | +0.24 | −2.92 to +3.49 | fail (W4: no Under edge in snow, as the article says) |
| None of these | 2,385 | +0.71 | +0.18 to +1.22 | not a test condition |

Observed (not forecast) heavy rain of 6 mm or more finished 7.5 points under (39 games), but nobody knows that before
kickoff. Wind and cold may also beat the total; the samples are too small to show it.

## W3: player effects from the forecast

Effect = the player's output in these games against his own average in his other games that season, relative to the
same comparison in outdoor games with none of the conditions. "Used" means the 95% interval excludes zero and both
halves (2018-22, 2023-26) agree in sign. 34 of 106 cells pass.

| Condition | Pos | Stat | Effect | 95% interval | Games | In GOING |
|---|---|---|---|---|---|---|
| rain | QB | PPR points | -11.6% | -16.5 to -5.9 | 207 | used |
| rain | QB | pass yds | -8.4% | -12.2 to -4.3 | 207 | used |
| rain | QB | pass TDs | -15.5% | -24.0 to -7.0 | 207 | used |
| rain | QB | rush yds | -0.1% | -9.6 to +10.8 | 207 | not used |
| rain | RB | PPR points | -3.2% | -8.0 to +1.7 | 209 | not used |
| rain | RB | rush yds | +1.8% | -3.2 to +6.8 | 209 | not used |
| rain | RB | rec yds | -5.1% | -12.7 to +3.5 | 209 | not used |
| rain | RB | receptions | -6.9% | -12.8 to -0.8 | 209 | used |
| rain | RB | TDs | -6.7% | -17.6 to +5.7 | 209 | not used |
| rain | WR | PPR points | -10.3% | -14.7 to -5.5 | 209 | used |
| rain | WR | rec yds | -11.1% | -15.6 to -6.2 | 209 | used |
| rain | WR | receptions | -9.5% | -13.2 to -5.6 | 209 | used |
| rain | WR | TDs | -8.8% | -20.0 to +3.2 | 209 | not used |
| rain | TE | PPR points | -11.6% | -18.0 to -5.1 | 205 | used |
| rain | TE | rec yds | -10.0% | -16.7 to -2.2 | 205 | used |
| rain | TE | receptions | -6.2% | -12.1 to +0.2 | 205 | not used |
| rain | TE | TDs | -25.0% | -40.3 to -7.3 | 205 | used |
| wind15 | QB | PPR points | -8.5% | -15.6 to -1.4 | 130 | used |
| wind15 | QB | pass yds | -5.9% | -10.5 to -1.5 | 130 | used |
| wind15 | QB | pass TDs | -9.8% | -20.6 to +1.4 | 130 | not used |
| wind15 | QB | rush yds | -5.4% | -17.9 to +8.8 | 130 | not used |
| wind15 | RB | PPR points | +0.2% | -5.8 to +6.5 | 130 | not used |
| wind15 | RB | rush yds | +4.5% | -1.5 to +10.6 | 130 | not used |
| wind15 | RB | rec yds | -3.8% | -13.6 to +7.0 | 130 | not used |
| wind15 | RB | receptions | -7.3% | -14.2 to -0.5 | 130 | used |
| wind15 | RB | TDs | +1.3% | -13.6 to +17.1 | 130 | not used |
| wind15 | WR | PPR points | -6.7% | -12.4 to -1.2 | 131 | used |
| wind15 | WR | rec yds | -6.3% | -11.8 to -0.8 | 131 | used |
| wind15 | WR | receptions | -4.6% | -9.2 to +0.2 | 131 | not used |
| wind15 | WR | TDs | -9.7% | -23.0 to +4.3 | 131 | not used |
| wind15 | TE | PPR points | -6.8% | -14.6 to +1.6 | 128 | not used |
| wind15 | TE | rec yds | -2.8% | -11.7 to +6.8 | 128 | not used |
| wind15 | TE | receptions | -5.9% | -12.4 to +0.5 | 128 | not used |
| wind15 | TE | TDs | -18.6% | -38.6 to +2.8 | 128 | not used |
| wind20 | QB | PPR points | -11.8% | -20.7 to -2.2 | 55 | used |
| wind20 | QB | pass yds | -10.9% | -17.5 to -3.9 | 55 | used |
| wind20 | QB | pass TDs | -16.0% | -31.1 to +0.8 | 55 | not used |
| wind20 | QB | rush yds | -0.7% | -18.7 to +18.6 | 55 | not used |
| wind20 | RB | PPR points | -1.3% | -9.3 to +7.5 | 56 | not used |
| wind20 | RB | rush yds | +7.6% | -2.0 to +17.0 | 56 | not used |
| wind20 | RB | rec yds | -10.1% | -22.8 to +5.1 | 56 | not used |
| wind20 | RB | receptions | -13.9% | -23.2 to -3.4 | 56 | used |
| wind20 | RB | TDs | -2.5% | -25.4 to +22.9 | 56 | not used |
| wind20 | WR | PPR points | -10.7% | -18.1 to -2.9 | 56 | used |
| wind20 | WR | rec yds | -13.8% | -21.0 to -6.2 | 56 | used |
| wind20 | WR | receptions | -9.3% | -15.0 to -3.9 | 56 | used |
| wind20 | WR | TDs | -6.7% | -26.3 to +14.1 | 56 | not used |
| wind20 | TE | PPR points | -12.2% | -23.3 to -0.2 | 54 | used |
| wind20 | TE | rec yds | -6.7% | -17.5 to +4.4 | 54 | not used |
| wind20 | TE | receptions | -4.9% | -16.3 to +7.4 | 54 | not used |
| wind20 | TE | TDs | -34.1% | -59.1 to -6.6 | 54 | used |
| cold20 | QB | PPR points | -10.6% | -23.2 to +3.2 | 26 | not used |
| cold20 | QB | pass yds | -8.1% | -15.5 to +0.1 | 26 | not used |
| cold20 | QB | pass TDs | -11.6% | -31.1 to +9.1 | 26 | not used |
| cold20 | QB | rush yds | -3.1% | -30.0 to +26.1 | 26 | not used |
| cold20 | RB | PPR points | -6.5% | -17.1 to +6.5 | 26 | not used |
| cold20 | RB | rush yds | -8.3% | -19.0 to +2.6 | 26 | not used |
| cold20 | RB | rec yds | -5.5% | -26.7 to +16.5 | 26 | not used |
| cold20 | RB | receptions | +7.9% | -5.1 to +20.6 | 26 | not used |
| cold20 | RB | TDs | -15.2% | -43.5 to +18.9 | 26 | not used |
| cold20 | WR | PPR points | -12.3% | -23.0 to -0.8 | 26 | used |
| cold20 | WR | rec yds | -12.6% | -23.8 to -0.0 | 26 | used |
| cold20 | WR | receptions | -12.0% | -20.1 to -3.4 | 26 | used |
| cold20 | WR | TDs | -6.2% | -31.7 to +26.6 | 26 | not used |
| cold20 | TE | PPR points | -0.0% | -16.7 to +16.8 | 25 | not used |
| cold20 | TE | rec yds | +1.6% | -14.6 to +18.2 | 25 | not used |
| cold20 | TE | receptions | +3.7% | -9.9 to +19.0 | 25 | not used |
| cold20 | TE | TDs | -9.8% | -49.4 to +32.1 | 25 | not used |
| snow | QB | PPR points | -19.3% | -28.2 to -9.8 | 41 | not used |
| snow | QB | pass yds | -19.9% | -28.6 to -11.4 | 41 | not used |
| snow | QB | pass TDs | -26.0% | -42.1 to -8.2 | 41 | not used |
| snow | QB | rush yds | +7.5% | -12.7 to +30.3 | 41 | not used |
| snow | RB | PPR points | +1.9% | -8.0 to +12.7 | 42 | not used |
| snow | RB | rush yds | +13.3% | +0.4 to +27.1 | 42 | used |
| snow | RB | rec yds | -12.6% | -28.7 to +6.1 | 42 | not used |
| snow | RB | receptions | -15.7% | -26.2 to -4.6 | 42 | used |
| snow | RB | TDs | +5.7% | -19.5 to +32.6 | 42 | not used |
| snow | WR | PPR points | -10.9% | -22.3 to +1.6 | 42 | not used |
| snow | WR | rec yds | -14.1% | -24.8 to -2.6 | 42 | used |
| snow | WR | receptions | -11.9% | -20.6 to -2.1 | 42 | used |
| snow | WR | TDs | -2.8% | -28.8 to +29.4 | 42 | not used |
| snow | TE | PPR points | -10.8% | -23.6 to +2.6 | 42 | not used |
| snow | TE | rec yds | -0.2% | -15.3 to +16.4 | 42 | not used |
| snow | TE | receptions | -6.9% | -19.6 to +7.8 | 42 | not used |
| snow | TE | TDs | -44.0% | -68.8 to -16.1 | 42 | used |
| dome | QB | PPR points | +2.4% | -1.1 to +6.1 | 721 | not used |
| dome | QB | pass yds | +0.6% | -1.7 to +3.0 | 721 | not used |
| dome | QB | pass TDs | +0.8% | -4.5 to +6.5 | 721 | not used |
| dome | QB | rush yds | +1.7% | -5.5 to +8.7 | 721 | not used |
| dome | RB | PPR points | +2.1% | -1.1 to +5.2 | 726 | not used |
| dome | RB | rush yds | +1.4% | -1.8 to +4.8 | 726 | not used |
| dome | RB | rec yds | +1.9% | -3.0 to +7.1 | 726 | not used |
| dome | RB | receptions | -0.8% | -4.5 to +3.0 | 726 | not used |
| dome | RB | TDs | +5.5% | -2.0 to +13.2 | 726 | not used |
| dome | WR | PPR points | +3.9% | +1.1 to +6.8 | 726 | used |
| dome | WR | rec yds | +3.9% | +1.1 to +6.8 | 726 | used |
| dome | WR | receptions | +1.7% | -0.5 to +4.0 | 726 | not used |
| dome | WR | TDs | +8.5% | +1.3 to +16.3 | 726 | used |
| dome | TE | PPR points | -1.6% | -6.0 to +2.9 | 705 | not used |
| dome | TE | rec yds | -1.9% | -6.4 to +2.4 | 705 | not used |
| dome | TE | receptions | -3.2% | -6.8 to +0.7 | 705 | not used |
| dome | TE | TDs | -0.3% | -11.8 to +13.0 | 705 | not used |
Read the pass/fail column with care: it treated "GOING alone cannot confirm" as "do not use", which was the wrong rule.
See the next section.

## Combined with the published study (BLEND.md, blend.json)

Measured like with like (observed weather, the article's definitions and baseline), GOING's data and the article agree:

| Result | Findings |
|---|---|
| Confirmed: GOING finds it too, same direction | 22 |
| Consistent: within the combined margin, GOING's sample alone too small | 22 |
| Conflict | 0 |
| Not checkable: too few games in GOING's data (heavy snow, QB/RB/TE) | 3 |

Two earlier readings came from GOING's method, not from the article:
- RB rushing in 20+ mph wind: on observed wind GOING finds +13.7% (article +10.5%). The forecast-based test found +7.6%,
  not significant, because a forecast of 20+ mph often does not happen (observed effects shrink to 58% on forecast).
- QBs in snow and cold: large drops in both studies. They failed only the split-halves rule for lack of recent games.

One forecast-basis difference: QBs in forecast snow lose 18% in GOING's data against the article's 6% for all snow games.
GOING's forecast-snow games need precipitation to be likely, so they lean toward heavier snow, where the article finds
−25%. The blend uses −12%.

Totals: the combined residuals are −2.4 points (rain likely), −1.5 (wind 20+), −2.3 (20°F or colder) and +1.6 (snow).

## What changed in GOING

- Player projections (GOING LONG props and Suggested Parlays) use the combined effect for the player's position and stat
  (66 cells: 32 combined, 20 GOING-only, 14 where a position's combined fantasy effect stands in for passing yards or
  catches). Conditions never stack: the largest applicable effect is used. A retractable roof gets no outdoor effect.
- The TD model moves each team's implied total by half the combined residual for the largest applicable condition
  (rain −1.22, 20°F or colder −1.17, wind 20+ −0.77, snow +0.81 per team). TD-specific cells move TD share between
  positions. This replaces the old untested rule that added 5 points of rushing-TD share in wind or rain.
- The parlay engine's old untested lifts (wind 10-14 mph, 25°F, 60% rain) are removed, because the effect is now in
  the projection. Its bad-weather screen now also covers a 50%+ rain chance and snow.
- The rain-forecast Under is tracked forward on the GOING LONG Weather page. It is not a GOING pick until 40 games are graded.

## Limits

Airport stations can be miles from the stadium. Live forecasts come from Open-Meteo, while the study used GFS MOS, so
the live rain chance may run differently. Player prop lines already move with the forecast, so a better projection does
not by itself mean an edge against the book. No historical NFL prop prices were available to test that.
