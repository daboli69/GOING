# NFL weather: combining the published study with GOING's (written 2026-12-17, before the blend was computed)

## Why this replaces the pass/fail rule

The first version used only effects GOING could confirm on its own data. That treated a failure to replicate as if it
disproved the finding. A published study with a larger sample (2001-2026, radar rainfall, hand-charted data) is evidence
in its own right. From here on, each effect is an estimate that combines both studies, weighted by how precise each is.

## Steps

1. Like with like. GOING measures each effect on observed weather with the article's definitions (light rain under 6 mm,
   heavy 6 mm+, snow light/heavy at a half inch with 10:1 snow, wind 10-14/15-19/20+, dry games at 20°F or colder, indoors)
   and the article's baseline: the player's output against his own average in his other games that season.
2. Agreement check, per cell the article reports: z = (article - GOING) / sqrt(se_article^2 + se_GOING^2).
   |z| < 1.96 and GOING's own range excludes zero: confirmed. |z| < 1.96 otherwise: consistent, GOING's sample too small.
   |z| >= 1.96: conflict, to be investigated rather than resolved by picking a side.
3. Article uncertainty. The article gives game counts, not ranges. Its standard error per cell is GOING's standard error
   for the same cell scaled by sqrt(GOING games / article games), then multiplied by 1.5 because the author chose several
   cutoffs after seeing the data.
4. Forecast translation. Before kickoff only the forecast is known. Attenuation for each condition = GOING's
   forecast-based effect / GOING's observed effect, pooled over QB, WR and TE fantasy points, kept between 0.3 and 1.
   Article numbers from observed weather are multiplied by it. Its forecast-rain row is used as published.
5. Blend. Random effects (DerSimonian-Laird) on the two forecast-basis estimates. When they agree this is a precision-weighted
   mean; when they conflict the between-study variance widens the range and pulls toward the middle.
   The two studies share seasons, so the blended range is never narrower than the narrower of the two.
6. Use. GOING's projections apply the blended mean for every cell the article reports, capped at +/-35%. Cells the
   article does not report keep the GOING-only rule (pass the original test, else no effect). Conditions do not stack.
7. Totals. The article's Under rates convert to points against the total with the normal model
   points = -sd * z(under rate), where sd is the spread of (actual total - line) in GOING's data. Where the article gives
   points directly (cold: 5.9 actual vs 2.4 priced; snow: +3.1), those are used. Observed-weather figures are attenuated
   as in step 4. These blend with GOING's W2 results the same way, and the TD model takes the blended residual for the
   largest applicable condition, split between the two teams.

## Added after the first blend run (before the model numbers were generated)

- "Conflict" in the blend means |z| >= 1.96, as in step 2. The first run marked any between-study variance as a conflict.
- Fallback for passing-game stats. When the article reports only a position's fantasy points for a condition, the blended
  fantasy effect stands in for QB passing yards and WR/TE receiving yards and receptions under that condition. It is not
  used for RB rushing or for TDs, where fantasy points are a poor stand-in (in snow RB fantasy points rise 5% but rushing
  yards 13%).
- GOING-only cells from the original test stay where the blend has no estimate, measured against outdoor games with none
  of the conditions (up to about one point different from the own-average baseline).
