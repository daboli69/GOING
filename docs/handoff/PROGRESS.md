# Progress log

Newest checkpoint last. Template fields follow the owner's brief.

## 2026-12-14T14:21Z | Claude (cloud session)

- Repository daboli69/GOING, main `f84c4e3`. The five PC-only commits were absent; work used main.
- Scope: read-only sections 2 and 3 of the brief.
- Done: diagnostic and replay; see `2026-12-14-ticket-ranking.md`. No holdouts opened.

## 2026-12-14 | Claude (cloud session)

- Scope authorized by the owner: fix the mixed-ticket comparison, push live.
- Change: `516b82e` (`site/parlay-core.mjs`, `site/nba-parlay-engine.mjs`, `test/nba-main-lines.test.mjs`), merged
  to main with these handoff notes.
- Tests: `npm test` 378 pass, 0 fail. Replay of 26 recorded menus: 0 tickets changed.
- Release note, pending because `site/releases.mjs` is only on the PC. Add on merge with the next version:
  "Suggested Parlays (GOING UP): when a ticket mixes Overs and Unders, GOING now compares candidate tickets by legs in
  the -190 to -700 range first, then by the estimated chance all legs hit. Before, a scoring shortcut could keep a
  slightly less likely ticket. Past tickets and tracker results are unchanged."
- Rollback: `git revert 516b82e`.
- Next: P0 grading and feed integrity items that do not overlap the PC-only commits.
