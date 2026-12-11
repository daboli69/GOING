# Structural mispricing in Kalshi sports: pre-registration

Written 2026-12-11 before any outcome (result, settlement, score) was downloaded or looked at. Market metadata
(tickers, strikes, titles, close times, volume) and quote candles were the only inputs used to design this. Nothing in
this study needs an outcome at all: a structural lock is profitable whatever happens, so outcomes are never fetched.
The `result` field of markets is dropped at download time.

Window: Kalshi markets closing 2026-11-12 to 2026-12-11 (pre-game and live quotes, see phase rule). Sports: NBA, NHL,
NFL, men's college basketball (CBB). Public Kalshi API only. No git, no site changes.

## Costs

Kalshi taker fee per contract per leg = ceil(0.07 * P * (1-P) * 100) / 100, with P the price paid on that leg (a NO leg
costs 1 - yes_bid and its fee is the same formula). Per-contract ceiling is conservative (real fees round per order).
Buys at the ask, sells at the bid (a "sell" is buying NO at 1 - bid). No maker rebates, no fee holidays assumed.

## Data and quote definition

One-minute candlesticks (`/markets/candlesticks`, yes_bid close and yes_ask close at the minute end). A quote pair
counts only if bid and ask both exist, 0.01 <= bid < ask <= 0.99 for legs that are traded. Two legs are "synchronous"
only if both have a candle with the same end_period_ts. No forward fill for the primary test. A forward-filled variant
(other leg up to 3 minutes old) is reported only as a sensitivity and never used for the pass bar.

Phase rule: the start of play is detected per event from the main game-winner market (or the highest-volume market of
the event when no winner market exists): first minute at least 90 minutes into the fetched window where the mid moves
>= 3 points from the median of the previous 60 minutes AND 5-minute volume >= 3000 contracts; fallback is
close time minus a sport duration (NBA 140 min, NHL 160, NFL 200, CBB 125). Pre-game = minutes up to 5 minutes before
that point. Primary tests use pre-game minutes only. Live minutes are reported separately as descriptive (live quotes
move fast and one-minute candles are too coarse to call a live lock stale-free).

## Structures and detection rules (all fixed now)

L. Ladders. Same event, same subject (player, or team side), same ladder type, threshold k_L < k_H, "at least / over"
   markets. YES_H implies YES_L. Lock: buy YES_L at ask_L and buy NO_H at 1 - bid_H, payoff >= 1 always.
   Profit = bid_H - ask_L - fee(ask_L) - fee(bid_H), tested for every pair k_L < k_H (not only adjacent).
   Series: NBA PTS, REB, AST, 3PT (player props); NHL PTS; NFL RECYDS, RSHYDS, PASSYDS (player ladders);
   game lines SPREAD, TOTAL, TEAMTOTAL, 1HSPREAD, 1HTOTAL for NBA; SPREAD, TOTAL, TEAMTOTAL for NHL;
   SPREAD, TOTAL, TEAMTOTAL, 1HSPREAD, 1HTOTAL for NFL; SPREAD, TOTAL, TEAMTOTAL, 1HSPREAD, 1HTOTAL for CBB.
   The game-winner market of team A is the bottom rung (strike 0.5) of A's spread ladder in NBA, NHL, CBB (no ties;
   NHL winner includes OT/shootout). It is included as rung 0.5 for those sports. Not for NFL (ties).
   Two sides of one game: "A wins by over x" and "B wins by over y" (x, y >= 0.5 incl. winner rungs) are mutually
   exclusive; buying NO on both locks payoff >= 1 when bid_A + bid_B - 1 - fee - fee > 0 (profit = bid_A + bid_B - 1 - fees).
C. Complement pairs. NBA, NHL, CBB winner pair (A, B): exactly one wins. Buy YES on both locks payoff exactly 1:
   profit = 1 - ask_A - ask_B - fees. Buy NO on both locks payoff exactly 1: profit = bid_A + bid_B - 1 - fees.
   NFL winner pair is excluded from YES-YES (tie risk) and tested only NO-NO (exclusion holds even with a tie).
M. Mutually exclusive sets. First-goal (KXNHLFIRSTGOAL, includes "No Goalscorer"), first-TD (KXNFLFIRSTTD),
   3-way half winner (KXNBA1H, KXNCAAMB1H, KXNFL1H with Tie). NO on every outcome: payoff N - 1 when sets are exclusive
   (at most one wins), profit = sum(bid_i) - 1 - sum(fee(bid_i)); valid whether or not the list is exhaustive.
   YES on every outcome: profit = 1 - sum(ask_i) - fees; only a lock if the list is exhaustive, so it is a "candidate"
   for first-goal and first-TD (exhaustiveness unverified without outcomes) and a true lock for the 3-way half winner.
   All legs must be synchronous; missing legs invalidate the minute (no assumption about unquoted players).

## Opportunity, episode and game metrics

Opportunity: (structure, minute) with net profit per contract > 0 after both fees. Episode: consecutive minutes
(gap <= 2 min) of the same leg pair. Game-level metric: best net profit over opportunities in the game, floored at 0
(a game with no lock scores 0). "Verified" opportunity: trade check below passes.

Trade check (stale test, applied to every opportunity with net profit >= 1.0 point, plus a random 200 of smaller ones):
pull trades for the legs. Executable depth for a lock = min over legs of contracts traded in the same minute at a price
that would fill the quote (for a leg bought at ask a: trades with yes_price <= a... conservatively trades by takers
selling at or below a? no: any trade at yes_price <= a for a YES buy, and at yes_price >= bid for a NO buy), a
conservative proxy for resting size. Depth is 0 if either leg has no such trade in the minute. Verified = depth >= 10.

## Pass bar (all must hold, per test family)

(1) Locked net profit >= 1.0 point per contract after both fees, (2) verified executable depth >= 10 contracts,
(3) on >= 20 distinct games, (4) pre-game synchronous minutes, (5) game-clustered bootstrap 95% interval of
mean per-game verified net profit above zero. Smaller sums are reported as "interesting" only. Because the locks
are outcome-free there is no result check; a pass is judged by arithmetic plus the verification above.

## Tests registered (each gets a p-value for the Benjamini-Hochberg step)

T1 ladders NBA player props; T2 NHL PTS ladder; T3 NFL player ladders; T4 NBA game-line ladders and cross-side;
T5 NHL game-line ladders and cross-side; T6 NFL game-line ladders and cross-side; T7 CBB game-line ladders and
cross-side; T8 complement winner pairs (all sports pooled); T9 first-goal / first-TD sets; T10 3-way half-winner sets.
p-value = share of 10,000 game-clustered bootstrap resamples where mean per-game verified net profit <= 0
(p = 1 when nothing is verified). Walk-forward: no parameter is fitted; for stability the sample is split into
before 2026-11-27 and from 2026-11-29 (gap of one day), reported descriptively.

## Power

A lock has no sampling noise, so the question is frequency. With n games and a true frequency q of verified locks,
the chance of seeing zero in n games is (1-q)^n. For n = 195 (NBA) a lock that exists in 2% of games is missed with
probability 2%; with 58 NFL games, q = 5% is missed 5% of the time. Detectable: any structure with q >= 2% in NBA/NHL/CBB
and q >= 5% in NFL. Rarer events cannot be ruled out but would not be worth building on. Minimum a bot would need:
>= 1 point after fees at >= 10 contracts, i.e. >= 10 cents per occurrence, so a q of 2% would earn a few dollars a game.

## Multiple tests, abandoned runs

Every run of the final scripts, including variants that find nothing and any that were abandoned, is listed in the
REPORT. The detection rules above are not changed after outcomes (there are none) or after seeing the first counts;
anything added later (extra structures, thresholds) is labelled exploratory and preregistered: false in results.json.

## Amendments made before any lock count was computed (candle structure inspected on 5 sample tickers only)

A1. Candles are emitted only in minutes where the quote or trades change, and the first candle of a request carries the
    prevailing state. So a missing minute means "unchanged", and a leg's quote at minute m is its last candle at or
    before m (state carry-forward). The primary test therefore uses state carry-forward for every leg, and requires the
    opportunity to be CREATED by an update: at least one leg has a candle in that minute. Opportunities where neither leg
    updated are the continuation of an earlier episode and are not counted twice (episodes are counted once).
    The "synchronous only" variant (both legs have a candle in that exact minute) is reported as a stricter sensitivity.
A2. Depth check wording: for a YES leg bought at ask a, depth = contracts in trades in the same minute with
    taker_side = yes and yes_price <= a. For a NO leg bought as a sale of YES at bid b, depth = contracts in trades
    in the same minute with taker_side = no and yes_price >= b. Lock depth = min over legs. Quote age in minutes
    (minutes since the last update of the older leg) is reported too.
A3. Fetch window per game: sport windows ending at the latest close among the game's fetched markets rounded up to
    5 min: NBA/NHL 6 h, NFL 7 h, CBB 5 h, so about 3.5 h of pre-game quotes for NBA/NHL.
