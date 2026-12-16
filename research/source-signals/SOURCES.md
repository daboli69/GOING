# The five sources: what they publish, how they grade themselves, what GOING can test

Read once, by hand, on 2026-12-15 and 2026-12-16 from each source's own site and X profile. Sites change; this is a
dated snapshot, not a feed. Every site whose terms we could read forbids scraping or automated access, so GOING never
fetches these sites automatically: picks reach it only through the owner's sheet (post links and typed fields), and
the public report shows statistics, never their picks.

## @PropsMintHQ: PropsMint (propsmint.com)

- **What it is:** research and pick tool for DFS pick'em apps (PrizePicks, Underdog, Pick6), sportsbooks and
  prediction markets (Kalshi, Polymarket). The site links its X account.
- **How the numbers are made (its methodology page):** not a projection model. "PropsMint doesn't guess who wins."
  It de-vigs every book (power method by default), averages with weights (Pinnacle 10x, Circa 6x, BookMaker 5x,
  BetOnline and LowVig 3x, FanDuel 2x, DraftKings 1.5x), drops outliers, and flags softer prices, mostly pick'em app
  lines against their break-even. Quarter-Kelly stakes.
- **Its own record (/record):** logged before games, graded from box scores, since 2026-11-13. On the day read: 718
  graded picks, 390-328-1, +42.19 units, ROI +5.9%. Its own words: "this is within the normal range of luck". Its
  own closing-line figure: average move 1.5 points against it, and the line moved its way on only 23% of 551 picks.
  Calibration bands: picks it called 55-60% hit 50.9% (281 picks).
- **Terms:** no scraping or bots; personal, non-commercial use only. robots.txt allows pages, blocks /api/.
- **What GOING can test:** its picks that are also Kalshi markets (it lists Kalshi pages). By its own closing-line
  numbers it is not beating the close; GOING's test is whether its picks lead Kalshi's price. Most of its edge claims
  are pick'em-app prices, which Kalshi cannot price; those are recorded and not graded.

## @HomeRunPredict: SportsPredict (homerunpredict.com redirects to sportspredictapp.com)

- **What it is:** an app family (HomerunPredict MLB, TouchdownPredict NFL and college, BasketballPredict NBA,
  PuckPredict NHL) with AI player-prop projections, "trackers", game simulators and an AI chat ("Homer AI"). Free
  tools and a subscription.
- **What it publishes free:** the top 10 home-run probabilities each MLB day ("the model's estimated chance that the
  batter hits at least one home run") with a letter grade; NBA points predictions; NFL anytime-TD and NHL anytime-goal
  predictions.
- **Record:** none found on the pages read.
- **Terms:** the page loads in the browser; not readable without running it. robots.txt allows pages, blocks /api/.
- **What GOING can test:** stated probabilities are the cleanest input there is. Home-run probabilities against
  Kalshi's KXMLBHR 1+ market (from the 2027 MLB season), anytime goals against KXNHLGOAL 1+ now. Calibration (log
  loss against the market at post time) is the main test; CLV applies when a post names a side.

## @SushiBet: sushi bet (sushibet.co)

- **What it is:** projections for college basketball, the NHL and college football: "our number next to the market
  on every game"; one free official play a day; members $34.99 a month for every play, the NHL prop sheet and alerts.
- **How it grades:** a play is official once locked and posted, "graded at that number, even if the line moves
  later"; each play has a "good to" price, the worst it would still take. Stake size is its only confidence signal.
- **Its own record (/record), read 2026-12-15:** college basketball since Nov 8 +23.83u (130-102, ROI +9.5%; opening
  week's automatic system -15.68u); NHL +38.49u (138-109-2, ROI +9.9%, "beat the closing price: 52%"); NHL prop sheet
  since Oct 19 +40.84u (240-286, ROI +7.8%); college football +0.05u.
- **Terms:** "Share links and screenshots freely with credit; don't scrape the site or copy it wholesale"; members'
  plays may not be republished.
- **What GOING can test:** its posted plays mostly map to Kalshi: NHL moneylines and spreads, college basketball
  spreads (Kalshi KXNCAAMBSPREAD) and NHL player props. "Regulation" moneylines have no exact Kalshi market and are
  not graded. Its "good to" price is recorded, and the follower result within that limit is reported.

## @TheHome_RunKing: The Sports King (bio link hrk.colesalgopicks.com, now thesportsking.win)

- **What it is:** "every sport, every prop, one board": projections, a price comparison against books and PrizePicks,
  a parlay slip, 100 long-shot parlays a day, and a "Traders" page scoring big bettors against their entry price.
  Membership through Winible and Discord.
- **What it publishes free:** one play a day per sport with a probability, a break-even and a projection, for example
  NBA "Threes OVER 1.5 · +133 · our chance 48% (break-even 43%) · our projection 1.92".
- **Record:** a record page exists but is drawn in the browser; not read.
- **Terms:** no scraping, mirroring or republishing "at scale without our permission"; members' content may not be
  redistributed. robots.txt blocks its tracker and trader pages and its APIs.
- **What GOING can test:** free plays with stated chances and projections, in NBA, NHL and NFL props that Kalshi
  lists; calibration of "our chance" and CLV.

## @TheProjectDesk

- Not found. theprojectdesk.com is a Colorado home-contractor service, unrelated. No sports site under that name
  turned up in searches. Its posts can still be tracked from their links; its site needs the link from its X bio.

## What this changes in the study

PREREG.md amendment 2 widened grading to the markets these sources actually play (NHL props, moneylines, half-point
spreads). Two of the five publish explicit probabilities (SportsPredict, The Sports King), so calibration, not only
CLV, will carry weight for them. PropsMint's own published closing-line numbers already say it is not beating the
close; GOING's measurement will show whether that holds at Kalshi.
