# NBA Live

`up/live.html` shows NBA games in progress: score, players against their pregame lines, and live Fanatics, DraftKings and Kalshi prices.

1. `.github/workflows/nba-live.yml` runs `scripts/nba-live.mjs` while a game is on. Scores and box scores (ESPN) are read
   every 10 seconds and prices every 20; one odds request covers every game. When the day's requests would run short, prices go back to
   once a minute (`pricesEvery`). It counts what the alerts need until the reset, and never uses the last 350.
2. It sends one file to the Worker in `workers/live-prices` at `https://live.goingplaybook.com/nba`. The Worker keeps only the latest file.
3. The page keeps a socket open at `/nba/live` and loads the file the moment a new one is there. Without the socket it asks every 30
   seconds. It warns when the file is more than three minutes old.

The homepage shows a red LIVE banner while ESPN's scoreboard has an NBA game in progress (`site/live-now.mjs`). It does not need
the Worker.

The page also reads ESPN itself (`site/nba-live-game.mjs`), just after ESPN's ten-second copy runs out (`espnReader` follows `max-age`). Scores, the opened game and the file are read side by side: the scoreboard, and the box score and plays of the opened game.
`freshen` puts the newer of the two on each game and closes a line the player has already passed. The gold targets and their log still come only from the file.
`race` in the file is the night's points + rebounds + assists, live and finished games (`praRace`).

Measured on Dec 28: every pass went out (1,427 of them, none with missing data), 10 seconds apart from 9:31 PM ET. Before that a run started with the
older code was still sending once a minute: a run keeps its code for up to 340 minutes, so merge changes before the first tip. ESPN showed a play
5 to 25 seconds after it happened.

## One-time setup

1. Cloudflare: My Profile, API Tokens, Create Token, the "Edit Cloudflare Workers" template. Account: yours. Zone: goingplaybook.com.
2. GitHub: the repository's Settings, Secrets and variables, Actions, New repository secret. Name `CLOUDFLARE_API_TOKEN`, value the token.
3. GitHub: Actions, Live Worker, Run workflow.

The key that lets GOING write to the Worker is made from that token (`scripts/live-key.mjs`). After changing the token, run Live Worker again.
Without the secret both workflows stop quietly and the page says live prices are not connected.

## Where the delay comes from (four checks, Dec 29)

- ESPN enters a play about 6 to 12 seconds after it happens and keeps each answer for 10 seconds. The page's own share was about 3.5 seconds; in a phone simulation, play to screen went from 7.0 to 6.3 seconds on average, 5 of them ESPN's copy, and from 11.9 to 6.7 when one in ten requests hangs.
  Reading more often than the copy changes gains nothing. The job's log shows how old ESPN's plays were when first seen (`delayNote`).
- Prices: the read every 20 seconds adds about 10 on average. PropLine's streaming plan would remove that; its docs say Fanatics and DraftKings push their changes to it.
- Not used: NBA.com's live files (its terms forbid use with gambling), ESPN's push service, and a Cloudflare loop reading ESPN. ESPN's terms (Disney) do not
  allow automated reading or commercial use, so no new ESPN connection was added.

## Limits

- Cloudflare's free plan: 100,000 requests a day. During games an open page loads the file every ten seconds, about 2,200 times in six hours, so about 45 pages open all night reach the limit.
- The odds provider sees each book about once a minute, so a price is usually 30 to 60 seconds old. GOING adds about 10 seconds. One older than three minutes is dropped, and two prices seen more than 90 seconds apart are not compared. A live price can change in seconds.
- The odds provider allows showing prices on a site, not passing on its feed, so the file holds only what the page shows.
- A price counts as better than Kalshi only after the book and Kalshi were both checked again and it still was (`held`).
- Gold cards are targets under test: rule, past games and pass bar in `research/live-targets/PREREG.md`. The log is `/targets` on the Worker.
- Nothing here is called a proven play. The rules under test are in `research/live-halftime` (branch `claude/live-halftime-study`).
- Fanatics and DraftKings prices link to a filled-in slip: `docs/bet-slips.md`.
