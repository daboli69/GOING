# New season highs: three searches and one joint decision (written Dec 29, 2026, before any result)

**Question.** One slate winner in three set a new season high in points + rebounds + assists that night. Does anything known before tip say who is about to, beyond how far away his high is? And does it find long shots who win slates?

**Rows:** projected at 20+ PRA with 10+ games played that season. **Event:** PRA above his season high so far. **Baseline:** a chance from the distance between projection and high, games played and projection, fitted on 2018-19 to 2023-24.

**Three searches, built apart on those six seasons, with different methods:** **A** tonight's situation, one condition at a time; **B** the player's own range of outcomes (minutes, rate, spread, his history); **C** machine learning on everything, plus a look back
at long shots who won. Each hands in one frozen program: `boost` (log odds on a new high), `lead` (log multiplier on his chance to win the slate).
**Then together:** each reads the others' notes and older-season outputs and votes on one combined rule. The rule is frozen before the held-back nights are opened.

**Held back:** October 2024 to December 28, 2026, graded once. These nights were used for other King of the Court tests, so they are not fully fresh.
1. New highs: log loss with `boost` against the baseline, by night. Pass: t of 1.65 or more after Holm over A, B, C and the joint rule.
2. New highs in the strongest and weakest fifth of `boost` (cutoffs from the older seasons) against the number the baseline expects.
3. Winning the slate, joint rule: long shots (Final % of 0.2 to 4) in the strongest fifth against what Final % expects, and log loss of Final % with `lead`. Final % changes only if that t is 2 or more; it is already strong, so a no is likely.
4. Single leans: same direction and one-sided p < .05 after Holm over all handed in.

**Use:** if 1 passes, the page marks who has a raised chance of a new season high, with the reasons that passed 4. If 3 also passes, long shots with the mark are listed as the ones to look at. If nothing passes, the page says so.

**Joint decision (frozen before the held-back nights were opened).** All three voted for the same rule: `boost` = the plain mean of B and C, `lead` = 0 (no Final % change), a marker on players with `boost` of 0.5 or more. On 2020-24, walk-forward:
gain 171 log units (B 148, C 158, A 117, all three 164). Seven combinations were compared. Long shots with the marker won 23 nights against 15.2 expected, but 0 against 4.2 in 2022, so no weight on Final %.
