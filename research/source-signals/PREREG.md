# Outside sources as market signals: pre-registration

Edited 2026-12-22: source names were replaced with descriptions. No rule, measure or date changed.

Written 2026-12-15, before any post was captured or graded. Sources are judged by information the market did not
have yet, measured at Kalshi, never by their own records. Machinery reused from research/market-first (S2).

## Capture (raw material)

- A post enters through a permitted channel only: a link I (the owner) add to the intake sheet, or X's official API
  if a key is provided. No scraping, nothing behind a login.
- Publish time t0 comes from the post's ID (X IDs encode creation time in milliseconds), independent of when it was
  captured. The text comes from X's official embed endpoint (publish.x.com/oembed); typed fields in the sheet fill
  in picks shown only in images, and are marked as typed.
- Stored on the lab server unchanged with SHA-256 and capture time; a ledger of (post ID, author, t0, hash, capture
  time) is committed to GitHub daily, which dates every capture. Posts are re-checked for 7 days; a post that
  disappears is marked deleted and kept.

## Unit and inclusion

A pick is one side of one player prop in a post (a post with several picks is one cluster). It is graded when it
maps exactly to a Kalshi strike: same player and stat, a half-point line (Over = Yes at that strike, Under = No),
or "to hit a home run" = KXMLBHR 1+ Yes; t0 is at least 10 minutes before the game's start; and the strike has a
usable quote (bid > 0, ask < 1, spread <= 0.06) at t0 - 1 minute. Whole-number lines are not graded (Kalshi has no
push). Starts: NBA from the official injury reports, NFL from nflverse's schedule, MLB from Kalshi's event ticker.

## Measures (per pick, prices as in research/market-first: last 1-minute candle at or before the time)

- Signed mid move M(h) toward the pick's side from t0 - 5 minutes to t0 + 1, 5, 15, 60 minutes (capped at start - 2
  minutes) and to the close (start - 2 minutes).
- Follower CLV at delay d in {1, 5, 15} minutes: close mid of the pick's side minus (ask of that side at t0 + d plus
  Kalshi's taker fee 0.07 P (1 - P)). The pick's own CLV at t0 is reported too but never used to classify.
- Fade CLV at d: the same for the opposite side.
- Calibration (where the post states a probability, or a projection that implies one): log loss and calibration
  slope against the Kalshi no-vig mid at t0 - 1 minute, on settled picks. A projection becomes a probability through
  the negative binomial dispersion already fitted for that stat (NBA C1-D, NFL C1-NFL); a home-run projection of
  expected home runs L becomes 1 - exp(-L).
- Placebo: the same contract at random times between start - 6 hours and start - 20 minutes, at least 60 minutes from
  any captured post on that market; 200 draws per source.

## Statistics

- Per-post averages (picks within a post averaged) are the unit. Always-valid 95% confidence sequences on mean CLV
  (predictable plug-in empirical-Bernstein, Waudby-Smith and Ramdas 2023, on CLV mapped to [0, 1]), so results can be
  read every week without inflating error. Anytime-valid p-values from the same sequences; Benjamini-Hochberg at 10%
  across every source and every split reported.
- Empirical Bayes: each source's mean CLV by market and stat is shrunk toward the source's overall mean (normal-normal,
  method-of-moments variance), and source means toward zero.
- Stacking: logistic model of the outcome on the logit of Kalshi's mid at t0 plus each source's signed pick, fitted on
  the earlier half of posts by time and judged only on the later half by log loss against the market alone and by the
  CLV of taking its side at the ask 5 minutes after t0 when it differs from the mid by 2 cents or more. Run only when
  at least two sources have 100 graded picks each.

## Classification (per source; primary delay 5 minutes)

| Label | Rule |
|---|---|
| Worth following | Follower CLV confidence sequence above 0 at 5 minutes (BH-adjusted). Report the longest delay of 1, 5, 15 with the sequence still above 0. |
| Worth fading | Fade CLV confidence sequence above 0 at 5 minutes (BH-adjusted). |
| Informed (descriptive) | Mean move to the close above 0 (sequence excludes 0) and the close move at least half the 15-minute move. |
| Influential (descriptive) | Mean 15-minute move above 0 (sequence excludes 0) but the close move under half of it: the move reverts. |
| Useful only as a filter | No source-level result, but a split (side, price band, market) with follower or fade CLV sequence excluding 0 after BH, confirmed on picks after the split was registered in research/sources/patterns.json. |
| Noise | At least 200 graded posts and none of the above. |
| Not decidable yet | Otherwise; report the posts still needed for the 5-minute sequence's half-width to fall below 1 cent at the observed spread of CLV. |

Real money is not considered for any source before 30 forward slates of paper orders (follower orders logged when a
post is captured within 10 minutes of publication) agree with the classification.

## Amendment 1 (2026-12-15, before any post was captured or graded)

A simulation check of the statistics code showed the predictable plug-in empirical-Bernstein sequence is valid but
far too wide here: its width is driven by CLV's possible range (-1 to 1), not its real spread (about 5 cents), giving
roughly +/- 5 cents at 300 posts where a fixed-sample interval gives about +/- 0.6. The confidence sequences are now
the asymptotic confidence sequences of Waudby-Smith, Arnold, Wu, Howard and Ramdas (2021, Robbins-normal mixture with
the running variance, tuned for 500 posts), with no bounds reported before 50 posts. Simulated with a look every 10
posts up to 1,000, the chance of ever wrongly excluding zero was 2.2% (normal), 1.8% (heavy-tailed) and 4.2%
(strongly skewed), all within 5%; with a 30-post start the skewed case reached 7.4%, so 50 was chosen. Nothing else
changed.

## Amendment 2 (2026-12-16, before any post was captured or graded)

Reading the five accounts' own sites showed most of their plays are not in the original player-prop scope: NHL player
props, NHL moneylines and college basketball spreads (one source), NHL anytime goals and NBA threes (two others). Scope is widened to every Kalshi market that matches a pick exactly:
- NHL player points, goals and assists ladders (KXNHLPTS, KXNHLGOAL, KXNHLAST), half-point lines as before;
  "anytime goal" = KXNHLGOAL 1+ Yes.
- Full-game moneylines (KXNBAGAME, KXNHLGAME, KXNFLGAME, KXNCAAMBGAME): the team's "wins" contract, Yes.
- Half-point spreads (KXNBASPREAD, KXNHLSPREAD, KXNFLSPREAD, KXNCAAMBSPREAD), whose contracts read "Team wins by over
  S": a favorite at -S is Yes on its own contract; an underdog at +S is No on the opponent's contract at S.
Not graded, because Kalshi has no exact match: regulation-only moneylines, period or half lines, whole-number lines,
totals, pick'em-app picks, parlays. Starts: NHL from the NHL's schedule API, men's college basketball from the
sportsdataverse ESPN schedule release. A source's own "good to" price, where it posts one, is recorded, and a
follower at delay d is counted only if the price then is no worse than it (reported beside the unconditional CLV,
which remains the classifying measure). Every other rule is unchanged.

## Amendment 3 (2026-12-16, before any post was captured or graded)

A second public-page audit of the sources' sites found one source's NFL anytime-touchdown probabilities, and
Kalshi's touchdown ladder (KXNFLTD) has a 1+ strike. NFL "anytime TD" = KXNFLTD 1+ Yes, graded like the other
1+ markets. Nothing else changed.

## Amendment 4 (2026-12-16, before any pick was graded)

Grading runs daily instead of weekly. The confidence sequences of amendment 1 are valid at every look, so more
frequent checks do not raise the false-alarm rate. Publicly (GOING's site and the source-ledger branch) sources are
named "Source A", "Source B", and so on; the mapping stays on the server. The site shows summary statistics by
source and by market (scorecards.py), never a pick. Labels, measures and every other rule are unchanged.

Also on 2026-12-16, before any NFL or NHL pick was graded: a player prop is matched to the player's first game on or
after the post's day (up to 7 days ahead for the NFL's weekly slate, 1 day for other sports). If that game had already
started at the post, the pick is excluded as "captured after the start", never moved to a later game.
