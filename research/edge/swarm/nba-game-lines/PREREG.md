# Pre-registration: NBA game lines on Kalshi

Written before any outcome (result, settlement, final score) was downloaded. Disclosure: while inspecting the shape
of the GOING picks file I saw the `result` field of one pick row (a single game, 2026-12-01 IND at CLE). It is not
used for any decision. ESPN scoreboard pulls kept only tip times; scores were discarded in the script.
Market metadata (strikes, titles, open/close times) and one-minute price candles were downloaded before this file;
metadata scripts drop the `result` field.

## Data and scope

- Kalshi settled markets closing 2026-10-21 to 2026-12-11. 354 games, found via KXNBAGAME. Series with settled markets:
  KXNBAGAME (708), KXNBASPREAD, KXNBATOTAL, KXNBATEAMTOTAL, KXNBA1HSPREAD, KXNBA1HTOTAL, KXNBA1QSPREAD, KXNBA1QTOTAL.
  KXNBA1HWINNER and KXNBA1QWINNER returned zero settled markets in the window, so they cannot be tested (reported as such).
- Tip time T: ESPN scoreboard start. One-minute candles (bid close, ask close, volume) from T-4h to T.
- Price at time t for a ticker: latest candle with end <= t having both bid and ask, at most 45 minutes old, else missing.
- Fee per contract: ceil(0.07*P*(1-P)*100)/100 at the entry price. Buy YES at the ask; buy NO at 1 - yes_bid.
- Closing probability of a side: mid of the last two-sided quote at or before T (max 60 min old, spread <= 10 cents),
  from that market's own ladder. Net CLV (points) = 100 * (close prob of side - entry price - fee). The mean-vs-zero
  test is one-sided (edge > 0). Bootstrap: 10,000 game-clustered resamples, seed 11. p = share of resampled means <= 0.
- Entry primary time: T-60 minutes (secondary T-180, T-30, each reported as its own test). Test A uses GOING's own capture time.

## Test A: GOING winner model (picks rows sport nba, kind model, market Winner, id combined)

Row has the lean side and its probability (always >= 0.5), capture time `at`. Map teams ESPN->Kalshi (GS GSW, NO NOP, NY NYK, SA SAS, UTAH UTA, WSH WAS).
- A1: buy the GOING lean side in KXNBAGAME at the ask at the capture time `at`; CLV vs close mid at T.
- A1b: same side, entry at T-60.
- A2: as A1 but only when GOING prob - Kalshi mid at entry >= 0.05.
- A3: fade: buy the opposite team when GOING prob - Kalshi mid on the lean side >= 0.05, entry at `at`.
- A4 (result check, no bet): log loss of GOING combined prob vs Kalshi close mid (home prob), paired by game, bootstrap CI of the difference.
- Games: those with a GOING row (about 182, 2026-11-12 onward). No fitting, so no split needed.

## Test B: internal consistency, bet in the thinner market toward the value implied by the anchor

Ladder implied median: for totals, P(T > k) at strikes k from mids; for margins, P(home margin > x) built from home
"wins by over k" (x = k) and away "wins by over k" (x = -k, P(M > -k) = 1 - P(away wins by over k)). Monotone-fix by
isotonic running min, linear-interpolate where P = 0.5. Require both bracketing strikes. Use only strikes with a
two-sided quote and spread <= 10 cents. Games where a ladder cannot bracket 0.5 are skipped and counted.

Walk-forward calibration: period median = a + b * game median fitted by OLS on games whose date <= D-2 (event date D,
so at least one full day gap), expanding window, minimum 40 training games; games before that are warm-up and not tested.
Gap d = observed period median - predicted. Bet when |d| >= threshold: on the single ticker in the period ladder whose
mid is closest to 0.5, in the direction that moves toward the prediction (d > 0 means the period ladder is too high:
bet on lower outcome). One bet per game per test.
- B1 1H total vs game total, threshold 1.5 points.
- B2 1Q total vs game total, 0.75.
- B3 1H margin vs game margin (spread ladder), 1.0.
- B4 1Q margin vs game margin, 0.6.
- B5a game total (bet there) toward the sum of the two team-total medians (fit a + b*sum, walk-forward as above, game median regressed on sum), 1.5.
- B5b team total (bet there) toward (G + M)/2 for home and (G - M)/2 for away, with G, M game total and margin medians; bet the team with larger |gap|, threshold 1.5. Fit a + b*predictor walk-forward per team side.
- B6 KXNBAGAME winner market toward P(home margin > 0) read off the full-game spread ladder (interpolated at x = 0), threshold 3 points of probability; bet the winner market, YES on the side the ladder favors.
Each of B1..B6 at T-60 is primary; the same rule at T-180 and T-30 are secondary tests (18 tests). Result check: realized
net P&L per contract = (outcome - price - fee); a pass requires realized mean > 0 too.

## Test C: staleness

For B1..B4 and B5b: among games with |d| >= threshold at T-60, regress the period-median move from T-60 to T-5 on d
(through the origin). Slope -1 means complete closure toward the anchor; the test is slope < 0 (one-sided), clustered bootstrap.
Also report the share of minutes in the last hour with a traded candle in each market type and median minutes since the last trade at T-60.
C tests are not bets and give no CLV; their p-values go into the BH set but are marked as staleness slopes. Closing-time
structure (when each market's trading ends relative to T and settlement) is described, not tested.

## Pass bar

A bet rule passes only if mean net CLV > 0, game-clustered 95% interval lower bound > 0, and the realized net P&L mean is > 0.
Every test run is reported, including variants and abandoned ones, with one-sided p-values.

## Power

Net CLV per bet standard deviation assumed 4 points (winner and spread markets), 3 points (totals). With about 180
games (test A) and about 300 (B), one test at alpha 0.05/25 (coordinator-style family correction, z = 3.09 + 0.84): minimum
detectable mean net CLV = 3.93 * sd / sqrt(n) = 1.2 points for A, 0.9 points for B, before any selection by threshold (which
cuts n by 50-90% and raises the minimum to 1.5-3 points). To reach the expected edge of 0.5 point at sd 4 one needs about
(3.93*4/0.5)^2 = 990 independent games. So this sample can only reject large mispricings.
