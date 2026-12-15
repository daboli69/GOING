# News timing at minute scale: pre-registration

Written 2026-12-15, before any reaction quantity below was computed. It extends Experiment B of the NFL lab's
market-news study (labs/nfl-ensemble-lab/docs/MARKET_NEWS_PREREGISTRATION.md, commit 396af66a), which could only
measure reactions on an hourly grid. Two new captures make minutes measurable:

- ESPN's NFL injury feed, saved whenever it changes, checked every 5 minutes in NFL game windows and every 30
  minutes otherwise (server/nfl-espn in going-labs, since 2026-12-15).
- Kalshi order books for NFL spread and total ladders, every 5 minutes on Sundays from 6 am Eastern
  (the lab's dense capture, `data/raw/archive/dense_books`).

## Question

When ESPN first shows a key player as out, how much of the market's eventual move is still left by the time a
5-minute fetch could act on it? If the market moves before or within minutes of ESPN, ESPN-speed news is not an
edge and the work should go elsewhere.

## Events

- Key players: each team's QB1, RB1 and WR1 by offensive snaps in its earlier 2026 games (nflverse snap counts).
- Event: a key player's status becomes Out, Doubtful or Injured Reserve in an ESPN snapshot, having been in none of
  those in the previous snapshot. Event time t0 = that snapshot's retrieval time (file name). Detection gap = t0
  minus the previous snapshot's time; only events with a gap of 35 minutes or less are used.
- The team's next game must kick off within 8 hours of t0 and that game's spread contracts must have order books from
  t0 - 30 minutes to t0 + 60 minutes (at most one missing 5-minute pass in that span).

## Measures

- Price: the Kalshi spread contract of either team in the game whose Yes mid, (best Yes bid + (1 - best No bid)) / 2,
  is nearest 50% at t0 - 5 minutes; the same contract is followed through the window, taken as of the pass at or
  before each time (within 10 minutes). If the contract belongs to the injured player's team, its fall is the
  expected direction; if it belongs to the opponent, its rise is.
- Signed move M(h): the contract's change from t0 - 5 minutes to t0 + h, signed so the expected direction is positive; h in
  {0, 5, 10, 15, 30, 60} minutes. Final move F = M(60).
- Already priced share = M(0) / F; remaining after a 5-minute fetch R5 = (F - M(5)) / F; also R15. Shares are
  computed for events with F >= 1 cent; all events count for the cent-valued measures.

## Pass rule (fixed now)

An exploitable window exists only if, over at least 20 events, the median R5 is at least 0.5 and the mean of
F - M(5) (cents left after 5 minutes) is at least 2 cents (above Kalshi's fee and half spread) with a bootstrap
interval over events (2,000 draws) above 0. Placebo: the same statistics at random times inside the same pregame
windows with no event (200 draws); the event result must exceed the placebo's 95th percentile.

Until 20 events exist the job reports only counts and coverage, never reaction numbers, so the result cannot be
watched into significance. Analysis: going-labs `server/studies/news_timing.py`, weekly on the lab server.

## Not covered

Player props: the dense capture records game markets only, so teammates' prop repricing cannot be timed at minute
scale yet. The NBA has no minute-scale injury or price capture.

## Amendment 1 (2026-12-15, before any event's reaction was computed)

The first plumbing run (counts only) found no winner markets in the dense capture: it records spread and total ladders
(`KXNFLSPREAD`, `KXNFLTOTAL`). The price measure above was changed from the winner contract to the spread contract
nearest 50%, with the sign rule stated. Nothing else changed. The placebo uses the same contract choice.
