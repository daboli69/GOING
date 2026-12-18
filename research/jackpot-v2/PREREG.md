# Fanatics NBA Jackpot v2: pre-registration (written 2026-12-18, before any of these numbers were computed)

Goal: the highest chance that at least one of five entries hits. Each entry: 3+ NBA player-prop legs, +2000 or longer at
Fanatics' price, no player twice. Payout and jackpot share do not matter.

## Rules check (done before this file)

Neither Fanatics' promo article (Oct 21 2026) nor the third-party terms (updated Nov 9 2026) say whether a same-game
parlay qualifies, and both give Oct 16 to Nov 30 as the promo window. Same-game legs stay off published entries until
the user confirms in the app that a same-game parlay qualifies and at what price. They are still measured (part D).

## Data

- Graded legs from GOING's tracker (Kalshi Overs and Unders, DraftKings mains and alternates), Nov 13 to Dec 17 2026.
- Fair chance: the Kalshi price corrected by its measured calibration band (jackpot-construction, KCAL).
- Pregame projections built only from earlier games (C1-D with teammate, home, rest effects; minutes projection), through
  Dec 15. Replays that need the model run Nov 13 to Dec 15; book-only replays run to Dec 17.
- Game lines: ESPN closing spread and total (scripts/data/nba-trends-seed.json and the tracker update).
- Fanatics price for a leg: the measured Fanatics margin by fair-chance band (Dec 16 board), as in the construction study.

## A. Post-mortem of promo nights

The page's five entries were not frozen before Dec 18. Dec 16 is reviewed from the saved review (legs hit, stat mix,
night effect). Dec 17 the page did not render (missing import). Reported as is; no reconstruction is presented as the
published entries.

## B. Walk-forward replay, Nov 13 to Dec 15 (model) and to Dec 17 (book only)

Each night, five entries are built by the same search (exact best ticket under the Fanatics price model, cross-game, one
leg per player, 3+ legs, +2000 or longer; then the next best without those players; five times) under two chance models:
- BOOK: Kalshi fair chance only.
- PAGE: the page's blend, logit(chance) = 0.00915 + 0.86188 logit(fair) + 0.16045 logit(model).
Measures:
1. Chosen legs: hits / stated chance, and hits / Kalshi fair chance.
2. Winner's curse: chosen legs' hits / fair against all legs in the same fair-chance band (0.05 wide) that night.
3. Entries: observed wins against the Poisson-binomial distribution of the stated chances (probability of a result at
   least as low).
4. PAGE against BOOK: summed realized hits / summed fair chance of chosen legs, difference with a 95% interval resampling
   nights.
A miss is "variance" when (1) and (2) are within their 95% ranges and (3) is above 5%; a "model or selection error"
otherwise.

## C. Signals against the price (walk-forward: fit Nov 13 to Nov 30, score Dec 1 to Dec 15)

Each signal is added alone to logit(fair) in a logistic model. Kept only if out-of-sample log loss improves with a 95%
interval (resampling game-dates) entirely below zero and the coefficient has the same sign fit on either half. Then
Benjamini-Hochberg at 10% across the signals tested.
1. Minutes: projected minutes; minutes spread (standard deviation of his last 10 games' minutes, relative).
2. Blowout risk: absolute closing spread, for Overs and for Unders, and for starters (projected 28+ minutes).
3. Opponent and matchup: already tested on Dec 16 (10 signals, none confirmed); not re-fit.
4. Back-to-back and rest: second night of a back-to-back; 3+ days of rest.
5. Stud and usage: top two on his team by projected points + 1.5 x assists, or 24+ projected points.
6. Game-level trends: closing total against the season median; GOING UP Trends were not built for props and are not used.
7. GOING's projection against the book: logit(model) - logit(fair) (Test 4 found weight 0.16, gain 0.0005).
8. Recent hit rate: last-10 hit rate at this line minus fair chance.

## D. Same-game legs (measured, not published until eligibility is confirmed)

Pairs of different players in the same game, Kalshi legs: both-hit rate / product of fair chances, resampling games.
Groups: teammates same stat Over+Over, Over+Under; opponents same stat Over+Over; split by closing spread (under 6, 6 to
10, over 10). A same-game combination is usable only if its ratio's 95% interval is above 1 AND Fanatics' same-game price
is known not to charge for it. A joint simulation is not built when the measured joint rates are available: the box
scores already are the joint distribution, and a simulation would only approximate them.

## E. What changes in the selection

- If PAGE beats BOOK (B4 interval above 0): keep the blend. If not, and the blend's chosen legs show winner's curse (B2
  below 1 with interval), select by the book chance and show GOING's number beside it.
- Signals passing C enter the chance as fitted (logit offset). Signals failing C are shown only, never used to rank.
- Recent hit rates are removed from the leg cards' lead line if C8 fails; shown in the detail only.
- The five entries keep maximizing the chance at least one hits with league-wide night effects.

## F. Forward proof (from Dec 18)

- Every deploy freezes the page's five entries with a timestamp before the first tip (tracker jackpot-entries-DATE.json);
  the last pregame version counts.
- Each chosen leg's closing value: log(Kalshi or DraftKings closing fair chance / chance at freeze).
- Each night graded: entries won, legs hit, against stated chances and against the book-only entries built at the
  same minute.
- Verdict rule: after 30 promo nights, the change is "better" if mean closing value of chosen legs is above 0 with a
  95% interval above 0 AND chosen legs' hits / stated chance is at least 0.95; "worse" if the interval is below 0 or
  hits / stated chance is under 0.85; otherwise "same". Entry wins alone cannot decide this (30 nights at ~24% gives an
  interval of about +/-15 points).
