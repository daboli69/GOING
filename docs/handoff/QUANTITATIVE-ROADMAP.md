# Quantitative roadmap

Status as of the branch `claude/quant-foundation`. Categories follow the assignment: READY FOR APPROVAL, SHADOW
ONLY, RESEARCH ONLY, REJECTED, BLOCKED.

## READY FOR APPROVAL (implemented on the branch, tested)

1. NBA leg estimate uses paired no-vig when both sides are quoted (row E). Changes one recorded ticket in 26.
2. NBA opportunity projections C1-D: state builder, browser module, refresh hook (rows A, C). Displays as an
   independent projection beside the market, never as an edge.
3. Pregame decision archive for NBA Suggested Parlays (fixes the 2-of-26 replay gap going forward).
4. Tracker provenance correction for the 96 inactive voids (check time before grade, with a correction trail).
5. GOING Ladders: unknown settlement time gives an 'unconfirmed' goal instead of a missed one.

## SHADOW ONLY (needs prospective evidence from 2026-12-15)

1. C1-D blended with the market for NBA exact lines (row B failed retrospectively; re-test forward).
2. Market calibration slope above 1 on DraftKings main lines (row I).
3. Slower minutes update for C1 (row H).

## RESEARCH ONLY

1. Opponent adjustment (row D): real but small; adjusted no better than raw.
2. Longer-window shooting persistence (about 8 to 10% of 10-game luck persists).

## REJECTED

1. Using C1 alone to pick NBA bets against DraftKings (row B).
2. NFL "chance" (shrunk season hit rate) as a probability or ranking input (row F): it is worse than the Kalshi
   no-vig price by 0.019 log loss. Proposed change, not implemented here because the PC-only commit `e7a9e72` (NFL
   screening) may already touch the same code: rank NFL legs by the no-vig market chance when both sides are quoted,
   keep the hit rate as a displayed reference. Implement after merging the PC commits.

## BLOCKED

1. What's New entries: `site/releases.mjs` exists only in the owner's PC commits (`318fed6`, `3a3d7c1`). Pending
   notes are in PROGRESS.md.
2. Automatic official-inactive grading: PC commit `e7a9e72`.
3. Historical injury and lineup timestamps for a joint teammate model: not in the public box scores; the decision
   archive and live injury snapshots must accumulate first.

## Next tasks, in order

1. Merge the PC commits with main and this branch; resolve overlaps in `site/nba-parlay-engine.mjs` and
   `scripts/track-nba-parlays.mjs`; add the pending What's New entries.
2. Apply the NFL ranking change (REJECTED item 2) on the merged code, with a replay like research/handoff.
3. NFL opportunity model: nflverse play-by-play, snaps and rosters (already downloaded by refresh) for targets,
   routes proxy (snaps), carries and QB context; same pre-registration and holdout design as NBA.
4. Joint teammate availability for NBA: use the box scores' did_not_play rows to build absence scenarios, count each
   game once, test against C1 on 2027 games from 12-15.
5. Ticket joint probabilities: validate the existing Same-Game Pricer copula against co-occurrence in the 2023-2026
   box scores before any change.
