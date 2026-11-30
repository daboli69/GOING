# GOING UP teammate availability audit and shadow trial

## Reproduce the live ranking

The November 20, 2026 tracker retained 20 eligible DraftKings main-line legs from the same 5:48:29 p.m. ET evaluation, including eight on teams with two or more listed absences. The tracker overwrites each leg with its newest pregame observation. This is the simultaneous subset it still retains.

| Leg | No adjustment → current chance | Rank among 20 | Split that moved the estimate | Listed absences with no separate adjustment |
| --- | ---: | ---: | --- | --- |
| Tyrese Proctor over 1.5 threes | 56.00% → 59.00% | 17 → 8 | Evan Mobley out | Jaylon Tyson |
| Sam Merrill over 6.5 points | 60.00% → 58.65% | 8 → 9 | Jaylon Tyson out | Evan Mobley |
| Darryn Peterson under 4.5 assists | 65.38% → 67.57% | 3 → 3 | Lauri Markkanen out | Jaren Jackson Jr. |
| Cade Cunningham under 5.5 rebounds | 65.22% → 65.22% | 4 → 4 | None | Duncan Robinson, Jalen Duren |
| John Collins under 12.5 points | 58.33% → 58.33% | 11 → 12 | None | Duncan Robinson, Jalen Duren |

The ranking uses the Full List probability, sample-size, and score tie-breaks. Removing the adjustment also removes its contribution to the tie-break score. A leg can move when other legs change. [GOING's tracker index](https://goingplaybook.com/data/tracker/parlay-legs-index.json)

## Historical comparison

Both arms used the same 238 archived DraftKings main-line decisions across 53 games and 12 dated slates for November 17–29. Quotes precede observation, observation precedes tip, and the official hit or miss is graded after tip. Pushes, voids, and pending rows do not contribute to binary scores. The first seven dates precede the November 24 cutoff. The final five dates form the descriptive later comparison. Multi means the archive listed two or more rotation teammates out.

| Later group | Legs / games / slates | Brier, no adjustment → current | Log loss, no adjustment → current | Mean probability minus hit rate, no adjustment → current |
| --- | ---: | ---: | ---: | ---: |
| Full main-line pool | 93 / 23 / 5 | 0.2533 → 0.2518 | 0.7019 → 0.6987 | +6.20 → +5.81 pp |
| Multi-absence | 47 / 15 / 5 | 0.2420 → 0.2405 | 0.6784 → 0.6751 | +0.87 → +0.26 pp |

Paired 95% intervals resample whole dates 2,000 times. Current minus unadjusted Brier was −0.0015 [−0.0071, +0.0035] overall and −0.0015 [−0.0077, +0.0066] for multi-absence legs. Log-loss intervals were [−0.0159, +0.0076] and [−0.0168, +0.0141]. Absolute calibration-gap difference intervals were [−0.66, +0.68] and [−0.76, +1.26] percentage points. The Brier comparison reverses in the earlier window, where differences were +0.0020 and +0.0037. Five later dates give limited precision.

The tracker preserved a chosen split and a partial absence list per leg. It lacks the complete injury-report revision seen at each observation, expected active and provisional players for the fixture, and a synchronized snapshot of every qualifying quote. Official timestamped reports can establish some historical team availability. The exact GOING input revision and co-occurring quote pool are still missing, so the joint forecast cannot be verified historically. [Archived league report](https://official.nba.com/referee/injury/Injury-Report_2026-11-23_09_30AM.pdf)

## Candidate and validation protocol

The candidate uses the identifiable expected team rotation from a fresh, timestamped ESPN report and same-team appearance history. It preserves the distinction between reported status, expected status from recent play, provisional, and unknown. Prior ESPN minutes and explicit DNPs establish participation. The official NBA inactive list fills omissions only after matching the tip, teams, and final score. Reconciled substitutions supply minutes where available. Unlisted players without verification stay unknown. Overtime is normalized to a 48-minute game when the period count is available.

The candidate estimates minutes and production per minute from up to 18 prior finals in the player's current team stint. It prefers four or more exact games with the same known rotation states. Sparse groups use similarity weighted by playing time. Without five verified all-present reference games, it tries a sufficiently observed, less-depleted reference rotation with measurable contrast. Each game contributes once. Effective sample size drives shrinkage toward the single-teammate forecast, with extra shrinkage for comparable rotations. The net shift is capped at five percentage points from the unadjusted estimate. Weak comparisons preserve the current estimate. These observed associations can reflect schedule or role differences.

The three forecasts use identical frozen eligible main lines. Capture accepts games 15 minutes to six hours from tip, keeping the first accepted capture per game. The first ten prospective dates are for diagnostics. Tuning after reviewing them requires a new version and new holdout dates. Promotion requires at least 20 settled holdout slates, 12 with multi-absence legs, 30 multi-absence games, and 100 multi-absence legs. Against both controls, the upper end of the paired 95% interval must show a multi-absence Brier improvement and cap multi-absence log-loss harm at 0.005, absolute calibration-gap harm at 1.5 percentage points, and full-pool Brier harm at 0.002. The full comparison includes all legs where the candidate fell back to existing estimates.

## First prospective capture

On November 30, 2026 at **3:23:58 p.m. ET**, `joint-rotation-v2` froze **13 main-line legs across three games**. Twelve involved multiple known absences. The candidate found enough evidence for seven comparisons and moved six probabilities. Historical inputs covered 165 distinct finals. Usable substitutions were available for at least one team in 159 games. All 13 saved estimates reproduced exactly from the frozen inputs. The earlier same-day pipeline pilot uses a separate version and is outside this evaluation.

Javonte Green under 3.5 rebounds went from **65.97% current to 63.97% shadow**. Detroit listed Taurean Prince, Duncan Robinson, Cade Cunningham, Jalen Duren, and Ebuka Okorie out. The candidate found three exact games, used seven weighted comparable games (6.54 effective) and 11 less-depleted references, and moved his fitted minutes from 16.8 to 18.3 after shrinkage.

The snapshot is under `%LOCALAPPDATA%/GOING/research/nba-rotation-shadow/2026-11-30-20-23-58-325Z.json`. File SHA-256 is `2806b82fef9a4358796299efa31df38fa22dc763f84add125fe37a9b8a39404f`. The snapshot holds report and quote timestamps, source hashes, historical observations, and frozen forecasts. All 13 were pending at verification. [Public main lines](https://goingplaybook.com/data/live/nba-main-lines-2026-11-30.json) · [ESPN injury feed](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries)

## Run the research

    node scripts/nba-rotation-shadow.mjs audit <archived-leg-array.json> 2026-11-20T22:48:29.769Z
    node scripts/nba-rotation-shadow.mjs legacy <archived-leg-array.json>
    node scripts/nba-rotation-shadow.mjs capture
    node scripts/nba-rotation-shadow.mjs report

The tracker index points to the versioned files used to assemble the archived leg array. Windows uses a durable local research folder. Other environments default to the ignored `.cache/nba-rotation-shadow` directory. Set `NBA_ROTATION_SHADOW_DIR` to choose a different folder. Capture writes a new exclusive pregame record. Report reads and verifies the frozen legs against official finals. Additional scheduled collection and public integration await a rollout decision.
