# NFL weather: pre-registration (written 2026-12-17, before any outcome was computed)

## Why

A Fantasy Points study (Dec 15, 2026) reports large weather effects on NFL scoring and fantasy points, and a rain-forecast
Under rule (281-190-7, 59.7%, 2001 through Week 13 of 2026). The author notes the 50% threshold and the extreme-weather
cutoffs were chosen after seeing the data. GOING already pulls kickoff forecasts but its weather adjustments are untested
rules of thumb. This study checks the claims with a different weather source and decides what goes into GOING's models.

Our sample overlaps theirs (same seasons, same nflverse results), so a match is a replication with different weather data,
not independent proof. The only independent evidence is the forward test (section 5).

## Data

- Games, results, roof, total_line, under_odds: nflverse games.csv, regular season and playoffs, 2010 through Week 14 of 2026.
- Outdoor or open-roof US stadiums only. International games are left out (no station mapping).
- Observed weather: Iowa Environmental Mesonet ASOS hourly reports at the nearest airport station
  (temperature, sustained wind, hourly precipitation, present-weather codes), averaged or summed over kickoff to kickoff+3h15m.
- Forecasts: IEM archive of GFS MOS, latest run issued at least 6 hours before kickoff. Rain chance = the highest 6-hour
  precipitation probability (P06) of any window overlapping the game. Wind and temperature = forecast values at the hours
  inside the game window.
- Player games: nflverse weekly player stats 2018 through Week 14 of 2026, full PPR.

## Definitions (taken from the article, not tuned)

- Forecast rain: P06 >= 50%, no snow forecast (precipitation type snow, or snow chance >= 50%) and forecast temperature > 34°F.
- Observed light rain: 0 < total < 6 mm; heavy rain >= 6 mm. Snow: SN in present weather, or precipitation at <= 34°F.
- Wind bands (sustained, mph): 10-14, 15-19, 20+. Cold: <= 20°F. Dome: nflverse roof dome or closed.

## Tests

W1 Rain-forecast Under rule. Bet the Under in every forecast-rain game at the listed under odds (-110 when missing).
  Pass: win rate above 52.38% with one-sided p < .05, and positive ROI. Reported for 2010-17 and 2018-26 separately as well.
W2 Residual after the market. Mean of (actual total - total_line) in forecast-rain, forecast wind 20+, and forecast <= 20°F
  games, with a 95% game bootstrap interval. A condition passes when the interval excludes zero. This residual, not the
  article's raw effect, is what may change GOING's team totals, because the line already holds part of the effect.
W3 Player multipliers from forecasts. Each player-game's stat divided by that player's mean in his other games that season
  (at least 4 other games; QB 8+ PPR, others 5+ PPR averages). Grouped by forecast condition (rain, wind 15-19, wind 20+,
  <= 20°F) and dome, against outdoor games with none of those conditions. Stats: PPR points, passing yards, rushing yards,
  receiving yards, receptions, touchdowns, by position QB/RB/WR/TE. 95% interval from 2,000 bootstrap resamples of games.
  A cell is used in GOING only if its interval excludes zero AND the effect has the same sign in 2018-22 and 2023-26.
  Cells that fail are shown on the page as "not used".
W4 Snow check: the article says snow does not cut scoring and snow Unders lose. Reported, not acted on.

## What changes in GOING if a test passes

- W2 passing condition: GOING's implied team totals (TD model, parlay screen) move by half the residual for each side.
- W3 passing cells: player projections in GOING LONG props, TD board and parlays are multiplied by the cell effect.
  Conditions do not stack: the single largest applicable effect is used (the article warns against adding them).
- W1 passing: the rain-forecast Under is shown on the GOING LONG Weather page as a tracked angle. It is not a GOING pick
  until the forward test has 40 graded games.

## Forward test (independent)

From Week 15 of 2026, every outdoor game's forecast at the time of publishing is frozen. Graded weekly:
rain-forecast Unders (record and ROI at the price shown), and the weather-adjusted projections against the unadjusted ones
on player stats (mean absolute error).
