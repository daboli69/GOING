# Fanatics NBA Jackpot v2: results (run 2026-12-18)

Pre-registration: PREREG.md. Scripts: analysis.py (B, C, D), replay2.py (follow-up replay), weights.py (production
weights), lib.py (copied from the construction study). Data: 84,422 graded Kalshi legs (Overs and Unders), Nov 13 to
Dec 17; 77,264 with frozen pregame projections (to Dec 15).

## 1. Rules

Neither Fanatics' promo article nor the third-party terms say whether a same-game parlay qualifies, and both give Oct 16
to Nov 30 as the window. The user then confirmed in the Fanatics app (Dec 18) that same-game parlays count. By the rule in
PREREG.md D, same-game combinations are used only where they beat their prices; none does (section 5), so tickets take one
leg per game and fall back to same-game legs only when no cross-game ticket reaches +2000.

## 2. Post-mortem

- Dec 16: entries were not frozen. From the review: 7 of 25 legs hit, 0 of 5 entries; 15 of 25 legs were rebound Overs
  on a night rebound Overs hit 80% of their prices league-wide, and two blowouts cut minutes. Fixed Dec 17 (night effects).
- Dec 17: the page failed to render on slates with a schedule spot (a missing import). Fixed Dec 18, with a static check.
- Neither night can be scored leg by leg against the published entries. From Dec 18 the entries are frozen (part 6).

## 3. Walk-forward replay (five entries a night, Fanatics prices modeled from its measured margin)

| Selection | Nights | Legs hit / stated chance | Legs hit / book chance | Entries won (expected) | P(this few or fewer) | Nights with a hit (expected) |
|---|---|---|---|---|---|---|
| Book chance only | 28 | 0.995 | 0.995 | 6 of 140 (5.20) | 0.73 | 5 (4.83) |
| The page's blend (until today) | 26 | **0.894** | 0.959 | 5 of 130 (5.96) | 0.45 | 4 (5.43) |

On the 9 December nights with every input (replay2.json):

| Selection | Legs hit / stated (95% range) | Legs hit / book chance | Book chance at least one hits |
|---|---|---|---|
| Book only | 0.878 (0.70 to 1.03) | 0.878 | 17.2% |
| Page blend | **0.764 (0.53 to 0.97)** | 0.821 | 16.7% |
| Price + passing signals | 0.853 (0.74 to 0.99) | 0.907 | 16.7% |

Reading: the misses were mostly variance. The record is where the book's chances put it: about 1 night in 6 with a
winning entry, not the 1 in 4 the page showed. The page's own chance was overstated. When a model picks the legs it
likes best from thousands, it also picks up its own errors (the winner's curse), so its picks hit less often than it
said: 0.894 over all nights, 0.764 in December. The book's chance on the same picks held up. PAGE against BOOK on
realized hits: −0.05 (95% range −0.29 to +0.16), no difference that can be measured.

## 4. Signals against the price (fit Nov 13-30, scored Dec 1-15, 32,714 legs)

| Signal | Weight Nov / Dec | Log loss change [95%] | Result |
|---|---|---|---|
| GOING projection vs book | +0.14 / +0.21 | −0.00059 [−0.0011, −0.0002] | used |
| Blowout risk (closing spread) | +0.05 / +0.11 | −0.00035 [−0.0006, −0.0001] | used: Overs in lopsided games beat their prices |
| Blowout risk, starters | +0.05 / +0.12 | −0.00029 | same signal, not added twice |
| Game total vs season median | −0.02 / −0.07 | −0.00028 [−0.0004, −0.0001] | used: Overs in high totals fall short |
| Second night of a back-to-back | +0.06 / +0.08 | −0.00016 [−0.0004, −0.0000] | used: books mark these down a little too far |
| Stud | +0.00 / +0.06 | −0.00011 | passed the rule; dropped (November weight zero, sign flipped in the combined fit) |
| Recent hit rate (last 10) | +0.00 / +0.47 | −0.00012 | passed the rule; dropped (November weight zero, sign flipped in the combined fit) |
| Projected minutes | −0.00 / +0.02 | −0.00011 [−0.0002, 0.0000] | not used |
| Minutes spread (last 10) | +0.20 / +0.20 | −0.00021 [−0.0005, +0.0001] | not used |
| 3+ days of rest | −0.04 / +0.04 | +0.00009 | not used |
| Opponent and matchup | — | tested Dec 16, 10 signals, none confirmed | not used |

Every effect is small: the price already holds almost all of it. Production weights (weights.json, all nights):
price 1.023, blowout 0.065 per 10 points of spread, back-to-back 0.032, total −0.029 per 10 points, projection 0.184.

## 5. Same-game legs

Both-hit rate over the product of the two legs' book chances, different players in the same game:

| Pair | Ratio [95%] |
|---|---|
| Teammates, same stat, Over + Over | 0.953 [0.914, 0.991] |
| Teammates, same stat, Over + Under | 0.987 [0.976, 0.997] |
| Teammates, same stat, Under + Under | 0.936 [0.897, 0.975] |
| Opponents, same stat, Over + Over | 0.981 [0.942, 1.020] |
| Opponents, same stat, Over + Under | 0.967 [0.957, 0.979] |
| Any of these with a spread over 10 | 0.90 to 1.01, none above 1 |

No same-game combination hits together more often than its prices imply, in any spread bucket. A joint simulation was not
built: these joint rates come straight from the box scores, which is what a simulation would try to reproduce. Same-game
legs would not help even if the promo allows them.

## 6. What changed (live 2026-12-18)

- One leg per game, same-game legs only as a fallback (`jackpotRules.sameGame`, `sameGameEligible`).
- Leg ranking: price plus the four signals above (site/nba-jackpot-players.mjs `legChance`), replacing the blend.
- Stated chances: the book's chance, with GOING's estimate beside it. The entry plan's "chance at least one hits" uses
  the book's chances with league-wide night effects.
- Every deploy freezes the published entries and the book-only entries from the same legs (scripts/nba-jackpot-freeze.mjs,
  tracker jackpot-entries-DATE.json), grades them, and tracks each leg's closing value (tracker jackpot-forward.json,
  shown on the page). Verdict after 30 nights, by the rule in PREREG.md F.
