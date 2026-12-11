# Pre-registration: Kalshi NHL game markets and first goal

Written 2026-12-11 before any outcome was downloaded. At this point I have downloaded only: Kalshi market metadata for
KXNHLGAME, KXNHLSPREAD, KXNHLTOTAL, KXNHL1PTOTAL, KXNHLFIRSTGOAL (with the result, expiration_value and settlement
fields deleted at download time), the NHL public schedule (game id, start time, teams; scores not stored), GOING's
tracker files (nhl-ensemble.json, picks rows), and, in the background, 1-minute Kalshi candles (prices only) for
KXNHLGAME, KXNHLTOTAL and KXNHLFIRSTGOAL ending at each game's scheduled start. Outcomes (Kalshi results, NHL box
scores, goalie starters, first-goal scorers) are not touched until this file is saved.

Scope note: KXNHLSPREAD, KXNHL1PTOTAL and KXNHL1PBTTS get no price tests. KXNHL1PBTTS has no markets in the window; the
other two are listed in the data summary only (the three questions asked do not need them).

## Definitions

- Window: games with Kalshi markets finalized 2026-10-07 to 2026-12-11, start times from the NHL schedule.
- Fee per contract = ceil(0.07 * P * (1 - P) * 100) / 100. Entry is the 1-minute candle yes_ask (last candle ending at or
  before the entry time + 60s with a two-sided quote). No resting orders.
- Close = last two-sided quote at or before start - 60s. Closing probability = proportional de-vig of that quote:
  ask_yes / (ask_yes + ask_no), where ask_no = 1 - bid_yes.
- Net CLV (points) = 100 * (close probability - (entry ask + fee)) for the side bought.
- Interval: bootstrap resampling whole games (2,000 draws, fixed seed), 95% percentile. p-value = share of draws with mean
  <= 0 (one-sided, for "net CLV > 0"). Passing needs net CLV > 0 with the 95% interval above 0 AND the result check
  (log loss or ROI) not contradicting.
- Dev/test split (any selection step): dev = games on or before 2026-11-14, test = games on or after 2026-11-16 (one
  full day gap). Nothing is fitted on test.
- Back-to-back (B2B) team: team that played a regular-season game the previous calendar date (US Eastern date of start),
  from the NHL schedule.

## Hypotheses and exact tests

### A. GOING ensemble winner side (question a)

Data: tracker nhl-ensemble.json (31 games, 2026-12-09 to 12-12; only the first capture "first" and last capture are saved;
earlier games have no ensemble record, so the history is short).
- A1 (primary). For each game with a Kalshi KXNHLGAME market and ensemble probability != 0.5, bet the side the ensemble
  favors (home if ensemble > 0.5). Entry = ask in the candle at the "first.at" capture time. Metric: net CLV vs the close.
  Pass bar: the interval is above 0 and log loss of the ensemble <= the log loss of the de-vigged Kalshi close.
- A2 (secondary). Same entry, only games where the ensemble side's probability exceeds the Kalshi mid at capture by 3 or
  more points. Same metric.
- A3 (check). Log loss of ensemble probability vs Kalshi de-vigged close and vs the book price stored in the file, on
  settled games.
Power: with SD of net CLV about 3 points, 20 settled games detect only a 2.7 point effect at 80% power at alpha 0.05 and
about 3.5 points at the family-corrected alpha; realistic edges are below 1 point, so A is almost surely underpowered
and will be reported as "cannot detect", not as a negative.

### B. Goalie confirmation (question b)

No public source timestamps starting-goalie confirmations, so confirmation time cannot be observed directly. Two
designs use only public data:

- B1 (event study, descriptive). Starting goalie per team per game from the NHL box score (the goalie who played first;
  after outcomes are allowed). A backup start = the starter is not the team's goalie with the most starts earlier in the
  window (counting boxscore starts from 2026-10-07; the first 5 team-games are excluded). For games where exactly one
  team starts a backup: signed move = (team win prob at close) - (team win prob at T-8h, using the first available
  two-sided quote at or after T-8h) for the backup team, minus the same for the opposing team's market (they sum to
  zero; report the backup team's move). Report mean, interval, and the share of the move completed by T-3h and T-1h.
  Also the same for KXNHLTOTAL: move in the Over price at the line nearest 50% at T-8h, in games with at least one
  backup start versus none. No pass bar; p-value for "mean move = 0" recorded for BH.
- B2 (ex-ante rule). Games where exactly one team is a B2B team (the other rested, 1+ day). Bet: buy the moneyline of the
  rested team. Entry choice among {T-6h, T-3h, T-1h} chosen on dev (highest dev net CLV, ties to the later entry), then
  evaluated on test only. Metric: net CLV vs the close; second check ROI and the fraction of B2B teams that started a
  backup. Pass bar as above on the test half.
- B3 (ex-ante rule, totals). Same games as B2; buy Over at the line whose mid is nearest 50% at the entry time, same entry
  choice from dev. Same metric and bar.
- B4 (frequency check, no rule). How often the B2B team starts a backup versus the rested team.
Power: each B rule has roughly 15 to 25% of games (about 100 games total, about 45 in test). At SD 3 points that is a
minimum detectable net CLV of about 1.8 points on test at 80% power; below that the result is "cannot detect".

### C. First goal (question c)

KXNHLFIRSTGOAL: one YES market per player per game.
- C1 (overround, descriptive). Per game at T-60min (and at close): sum of yes asks and sum of yes mids across all listed
  players; mean excess over 1. Settlement result (who scored first) is used to say whether the winner was listed. A game
  with a no-goal outcome would need a separate market; if none exists the sum should be near 1 plus vig.
- C2 (information test). GOING's goal rates: the pre-game "proj" (raw model probability of an anytime goal) in the
  tracker's Anytime Goals picks rows (2026-11-12 onward; the picks set is the players GOING captured, not all skaters).
  Per game, take the players present in both the picks and the first-goal market. Model share_i = proj_i / sum(proj over
  common players); market share_i = mid_i at T-60min / sum(mid over common players). Candidate blend: logit(q_i) =
  logit(market share) + b*(logit(model share) - logit(market share)), renormalized across common players per game.
  Fit b on dev (picks dates 11-12 to 11-26, first-goal outcomes), gap, test = picks dates on or after 11-28 (gap of one
  day). Metric (first): conditional log loss on the first scorer among games where the scorer is a common player,
  blend minus market share (negative means the model adds information); game-bootstrap interval.
- C3 (bet rule, net CLV first). On test: buy YES for a common player when model-adjusted probability (blend using the dev
  b, multiplied by the total mid mass of the common set) exceeds ask + fee + 2 points, entry at T-60min, ask at that
  candle. Metric: net CLV vs the close ask-mid-devigged price at close (proportional de-vig against 1 - yes bid), then ROI.
  Pass bar as above.
Power: first-goal prices average about 6 to 8 cents with a fee of 1 cent (about 14% of price), so a bettor needs a gross
edge above roughly 2.5 to 3 points. Each game contributes a few bets (clustered); with about 100 test games and a per-bet
CLV SD of about 1.5 points, the minimum detectable net CLV is about 0.8 to 1 point.

## Baseline (no pass/fail): net CLV of buying everything

D1. Net CLV of buying the favorite and the underdog moneyline at T-60min (and the Over at the near-50% line) vs the close,
all games. Shows the cost wedge (spread + fee) that any rule has to beat.

## Test log and multiple testing

Preregistered tests: A1, A2, B1 (two outputs), B2, B3, C2, C3, D1. Any variant I run beyond these (other entry times,
other lines, other thresholds) is labeled non-preregistered and reported with its p-value. All p-values are saved to
results.json for the Benjamini-Hochberg correction.

## Costs and data hygiene

Taker fee formula above, buy at ask, no rebates. Scripts in research/edge/swarm/nhl-games/scripts, raw downloads in
the scratch directory only. Python run with -I.
