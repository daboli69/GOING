# Does the price-window preference distort NBA Suggested Parlays?

Date: 2026-12-14. Code: main at `f84c4e3`, fix in `516b82e`. Scope: GOING UP Suggested Parlays, DraftKings main lines.

## Verdict

The window preference is a stated policy, not a bug, and it never changed a recorded ticket. A separate, smaller
defect in the mixed-side ticket search was real and is fixed. Neither result says anything about hit rates.

## Findings

| # | Finding | Code | Type | Effect on recorded tickets |
|---|---|---|---|---|
| 1 | Legs from -190 to -700 get +1 rank, so any leg beyond -700 ranks below every leg in that range (-710 at 87.1% below -190 at 64.4%). | `site/nba-parlay-engine.mjs`: `nbaTicketWindow`, `inTicketWindow`, `nbaTicketRank` | Intended policy, disclosed in the page's "How we rank legs" panel | None. In 31 recorded days no eligible DraftKings main leg was priced beyond -700 (7 seen, all rejected). Below the range the bonus agrees with the estimate order. |
| 2 | The mixed-side search multiplied ranks (estimate plus bonus), which are not chances, so it could keep a lower all-hit ticket among equally windowed ones. | `site/parlay-core.mjs`: `buildMixedTicket` | Implementation defect, fixed in `516b82e` | None. The mixed search ran on 3 recorded menus and matched the stated rule each time. |
| 3 | Rank is compared before score, so the "Tie-break weights" only act between legs at identical prices. | `site/parlay-core.mjs`: `buildTicket` | Works as labeled | Equal-price ties chose a different leg on 3 of 26 days, at the same estimate. |
| 4 | The ticket's displayed chance is the product of price estimates, labeled "From leg prices, less a small margin". | `site/parlay-ui.mjs` (`ticketMath`), `site/nba-parlays.mjs` (`chanceNote`) | Presentation accurate | n/a |

## Smallest reproducer

Two-leg ticket, both sides required, all legs inside the window: o1 Over -420 (game g1), u1 Under -270 (g1), o2 Over
-270 (g2), u2 Under -190 (g2). Before the fix the search kept o1 + u2 (51.49% estimated all-hit) over u1 + o2 (51.80%).
The regression test is "Both compares mixed tickets by window legs first, then estimated all-hit chance" in
`test/nba-main-lines.test.mjs`.

## Fix

Mixed tickets now compare by legs in the window first, then by the product of leg estimates (`nbaTicketValue`,
passed as `rules.ticketValue`). Leg order and the window policy are unchanged. NFL keeps its own rank, which is already
a chance.

## Replay and its limits

`research/handoff/replay-nba-tickets.mjs` rebuilds the default ticket from each day's latest recorded menu (tracker
branch `parlay-legs-*.json`, DraftKings main lines with decision Selected or Eligible) and compares it with the
highest estimated all-hit ticket under the same constraints. Results: 26 days, the all-hit estimate was equal on all
26, and the fix changes none of them.

These menus are not true decision snapshots. Each tracker row keeps only its latest and first decision and a price
path, so the rebuilt ticket matched the recorded Selected legs on only 2 of 26 days. A real-ticket replay needs:
the full menu with each leg's eligibility at the decision time, the user's settings, locks, blocks and swaps (stored
only in the browser), and the ticket build time.
