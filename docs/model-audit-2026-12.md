# GOING model audit, December 2026

This audit set out to prove the models wrong: to find data leakage, overfitting and unrealistic assumptions, and to test every prediction against the betting market on the same games. It used the public pick record (tracker branch, picks graded Nov. 12 to Dec. 9, 2026), the published model feeds, ESPN's odds archive, nflverse closing lines, and the CBB research data.

> **Correction, December 30, 2026.** The after-fee figures below (−6.9%, −7.2% and the after-fee ranges) rounded Kalshi's fee up to a whole
> cent on every contract. Kalshi rounds once per order, so they overstate the loss. The figures are left as published. Current method,
> sources and both sets of numbers: [kalshi-fees.md](kalshi-fees.md). The verdict does not change.

## Verdict

No GOING model has shown that it beats the market, and several measurably lose to it.

- The pick record loses money: −2.2% on 26,288 priced picks before fees and −6.9% after Kalshi's trading fee.
- The NBA game model is worse than the closing moneyline and worse than a coin flip on log loss.
- The prop models are less accurate than the prices they are compared with.
- The one promising result, the CBB ensemble against opening lines, does not survive a timing test.

The models are honest in one important way: no past prediction was rewritten after the game.

## 1. Leakage

**Past predictions are not rewritten.** All 182 NBA game forecasts the tracker logged before tip-off match the published feed exactly (largest difference 0.00000). The NFL feed archives its forecast 30 minutes before kickoff and keeps every earlier stage. No pick in the tracker was logged at or after its start time (0 of 33,157).

**The CBB opening-line result is probably a timing artifact.** The research found the CBB ensemble covering opening spreads 55.4% of the time at 3+ point gaps. Three tests take that apart:

| Test | Opening spreads, 3+ point gap |
|---|---|
| As published | 55.4% of 2,161 (95% 53.3–57.4%) |
| My ratings two days old, Torvik kept | 55.3% of 2,160 |
| My ratings two days old, Torvik removed | 52.7% of 3,621 (95% 51.1–54.3%) |
| Games where the line later moved 1.5 points or less | 53.9%, 51.4%, 52.0% by season |

The edge depends on Torvik's line, and Torvik's archived prediction is the game-day number. College openers are often posted the day before tip-off, so Torvik's line can contain results and rating updates the opener did not have yet. That is lookahead, not skill. The edge also sits almost entirely in games whose line then moved a lot. Those are stale or mistaken openers that the market fixed within hours, often at limits too low to matter. Without Torvik's game-day number, the result is break-even at −110.

**Minor CBB leakage.** The rating settings (home court, recency and prior weights) were tuned on 2019-20 through 2024-25. That overlaps the 2024-25 holdout, so that season's numbers are slightly optimistic. The 2025-26 and 2026-27 holdouts are clean.

## 2. Overfitting and selection

**The parlay price band was chosen on the same data it claims to support.** Suggested Parlays fill tickets with legs priced −190 to −700, described on the page as "the range where pool legs have done best ... about break-even to slightly ahead". That band was set on Dec. 8 from legs already graded, and even there it lost:

| Legs priced −190 to −700 | Legs | Return before fee | After Kalshi fee |
|---|---|---|---|
| Before Dec. 8 (used to choose the band) | 14,001 | −1.5% (95% −2.4 to −0.5) | −3.3% |
| Dec. 8 on | 257 | −3.8% (95% −10.7 to 3.2) | −4.9% |

A six-leg ticket compounds the loss on every leg.

**Best-of-many selection.** The NBA Ensemble Forecasts page names a leader among six models ("3 tied for first at 61.6%") on the same 190 games used to rank them. With six models and that sample, the gap between first and the ensemble (61.6% against 60.5%) is noise. The CBB research also compared five thresholds, opening and closing lines, spreads and totals, four members and three seasons, then reported the best cell (3+ points at the open). The table above is what that cell looks like under stress.

**One profitable group out of 22 is what chance produces.** Before fees, only NBA Assists props show a return with a 95% range above zero (+4.4%, 1,765 picks). About 0.6 such groups are expected by luck among 22. After Kalshi's fee that group falls to +0.8% (95% −3.1 to 4.8), and no group is significantly positive.

## 3. Unrealistic assumptions

**Kalshi fees are ignored.** 24,042 graded picks are priced at Kalshi's ask, which is a price you can actually trade. But Kalshi charges takers about 0.07 × price × (1 − price) per contract, which is 3–4% of the stake on a typical leg. The record does not deduct it.

| Kalshi-priced picks | Return | 95% range |
|---|---|---|
| Before fees | −1.9% | |
| After taker fees | −6.9% | −8.7 to −5.1 |
| After fees, averaged by game (416 games) | −7.2% | −10.3 to −4.1 |

**Ranges that treat every pick as independent are too narrow.** Many picks share a game and a player. Averaging by game is the honest version, shown above.

**Size at the ask is not checked beyond being above zero.** A price backed by one contract counts the same as a deep market.

**Openers are assumed bettable at −110.** That applies to the CBB research. Opening limits are small, and the actual opening prices were not stored.

**The sample is one month.** Every graded figure here covers Nov. 12 to Dec. 9, 2026: 28 days.

## 4. Against the market, model by model

| Model | Games or picks | Model | Market | Verdict |
|---|---|---|---|---|
| NBA game winners (GOING UP ensemble) | 191 games | Accuracy 60.7%, log loss 0.702 | Accuracy 62.3%, log loss 0.642 | Worse than the market (gap +0.060, 95% +0.017 to +0.097) and worse than a coin flip (0.693) |
| NBA betting 3+ point model edges | 144 bets | −19.1% (95% −37.2 to −1.0) | | Loses |
| NFL game winners (GOING LONG) | 43 games with nflverse closing lines | Accuracy 67.4%, log loss 0.590 | Accuracy 65.1%, log loss 0.603 | Too few games to tell (95% range of the gap −0.082 to +0.052) |
| NHL game winners (GOING GOAL ensemble) | 464 games, research | Log loss 0.6628 | Kalshi 0.6515 | Worse; the page already shows the market's chance |
| CBB ensemble, closing lines | 3 holdout seasons | 50–51% ATS at 3+ point gaps | | Below the 52.4% break-even |
| NBA prop model (jackpot calibration) | 46,023 legs | Log loss 0.560 | Kalshi 0.514 | Worse; chances squeezed toward 50% (legs it called 25% hit 9%) |
| GOING GOAL shown chance, before forward tests | 6,411 legs | Log loss 0.564 | Kalshi ask 0.544 | Worse |
| Pick Tracker, all priced picks | 26,288 | −2.2% before fees, −6.9% after | | Loses |
| College baseline totals (cbb-total) | 609 | −9.2% (95% −16.8 to −1.6) | | Loses |

**Calibration.** The NBA game model is overconfident. Games it called 84% for the home team were won 71% of the time, and games it called 25% were won 40% of the time. Its tracked picks average a 69.6% stated chance and won 59.8%. The college baseline winner model has the opposite problem: it says 58% on picks that win 69–71% of the time.

**The home page's model records hide the comparison.** It shows NBA game winners at 60.5% and NFL at 68.2%. On the same NBA games, the betting favorite won 62.3%.

## 5. What holds up

- Predictions are logged before games and never revised, and losses are published.
- The NBA and NFL feeds already say they have not beaten the market, and the NFL lab marks its historical windows as examined, not untouched.
- The GOING GOAL, NHL ensemble and CBB ensemble forward tests were written down before the games they grade.
- The CBB ensemble is genuinely better than Torvik's line alone, which says it models basketball reasonably. Being better than one public model is not the same as being better than the market.

## 6. Recommended fixes

1. Deduct Kalshi taker fees in the Pick Tracker and every forward test, and show return by game as well as by pick.
2. Remove "about break-even to slightly ahead" from Suggested Parlays. The chosen band lost before and after it was chosen.
3. Show the betting favorite's accuracy and the market's log loss next to every model record, on the home page and the model pages.
4. Recalibrate the NBA game model (for example, Platt scaling fitted on past seasons only), or show the de-vigged market chance as NHL does.
5. Restate the CBB opening-line finding as not supported. It disappears without Torvik's game-day number and outside games with large line moves. The forward tests, graded at the line published with each forecast, stay as the real test.
6. Retire or relabel the college baseline spread and total picks (cbb-spread, cbb-total, fbs-spread), which lose and use an uncalibrated model.
7. Before deciding any forward test, require its sample size and count each extra variant tried (thresholds, markets, members) against the result.

## 7. Fixes made (December 11)

Each fix was tested before it shipped. Where a fix changes a forecast, it shipped only because it scored better on games it had not seen.

1. **Kalshi fees.** The Pick Tracker now pays the taker fee on every Kalshi-priced pick and shows a range that treats each game as one draw. On the tracker's default view of the live record, that turns −1.6% before fees into −5.7% after (95% range −7.9% to −3.5% by game). The GOAL betting test pays the fee too, and needs its 2-point gap over the ask plus the fee.
2. **Suggested Parlays.** The claim is gone. The page now says every price range lost money and gives the window's record: DraftKings legs priced −190 to −700 returned −3.6% (−6.3% to −0.9%, 2,505 legs) against −6.5% at other prices. Splitting the sample in half, no price band with more than a handful of legs made money in either half. Only two games have been graded since the window was chosen, too few for an out-of-sample result.
3. **Market comparison.** A new archive of ESPN closing moneylines covers all 190 graded NBA games. The NBA page and the home page show the betting favorite beside the model: 62.1% accuracy and log loss 0.643, against 60.5% and 0.706. The NFL record box and home page do the same from the feed's own market prices: both 67.4% on 43 games, log loss 0.601 for the market and 0.590 for the model, a gap within noise.
4. **Recalibration.** Platt scaling fitted only on earlier days cut NBA log loss from 0.674 to 0.669 over 120 walk-forward games. The closing line scored 0.636 on the same games. A stack of model and market gave the model a negative weight (−0.37), so blending would not help, and the page says the market has been the better forecast. College winner chances, rescaled by a slope fitted on the season's earlier finals, improved more: men's 0.624 to 0.596, women's 0.604 to 0.541 and FBS 0.639 to 0.623 over 1,087, 1,058 and 450 walk-forward games.
5. **CBB opening line.** The page and README now call the result unsupported and give the lagged, no-Torvik number (52.7% of 3,621).
6. **College baseline picks.** cbb-spread, cbb-total and fbs-spread are no longer captured. Their history stays. The CBB card labels its spread and total reads as untracked baselines.
7. **Multiple testing.** Compare results widens each group's range for the number of groups shown (Bonferroni). The five GOAL edge tests share one 95% error rate, so each uses a 99% range, and the two CBB betting tests split it the same way. These changes only make passing harder, and were made before either test had a decision-size sample.

Not fixed: ask depth. The tracker still assumes each pick filled at the captured price. Storing the quoted size with each pick is the next step.

## Method notes

- Returns use the recorded price for each pick. Kalshi fees use the published taker formula, rounded up to the cent per contract.
- Ranges are 95% normal ranges of the mean return per pick, or per game where stated. Log-loss ranges are paired bootstraps (4,000 draws).
- NBA closing moneylines are from ESPN's odds archive (first non-live provider). NFL moneylines are from nflverse `games.csv`. Market chances remove the vig proportionally.
- The CBB stress tests rerun the season-out stack with every feature computed from games at least two days old, with and without Torvik's line.
