# NBA Live

`up/live.html` shows NBA games in progress: score, players against their pregame lines, and live Fanatics, DraftKings and Kalshi prices.

1. `.github/workflows/nba-live.yml` runs `scripts/nba-live.mjs` while a game is on. Scores and box scores (ESPN) are read
   every 10 seconds and prices every 20; one odds request covers every game. When the day's requests would run short, prices go back to
   once a minute (`pricesEvery`). It keeps the last 350 of the day's odds requests for the alerts.
2. It sends one file to the Worker in `workers/live-prices` at `https://live.goingplaybook.com/nba`. The Worker keeps only the latest file.
3. The page keeps a socket open at `/nba/live` and loads the file the moment a new one is there. Without the socket it asks every 30
   seconds. It warns when the file is more than three minutes old.

The homepage shows a red LIVE banner while ESPN's scoreboard has an NBA game in progress (`site/live-now.mjs`). It does not need
the Worker.

The page also reads ESPN itself every five seconds (`site/nba-live-game.mjs`): the scoreboard, and the box score and plays of the opened game.
`freshen` puts the newer of the two on each game and closes a line the player has already passed. The gold targets and their log still come only from the file.
`race` in the file is the night's points + rebounds + assists, live and finished games (`praRace`).

Measured on Dec 28: every pass went out (1,427 of them, none with missing data), 10 seconds apart from 9:31 PM ET. Before that a run started with the
older code was still sending once a minute: a run keeps its code for up to 165 minutes, so merge changes before the first tip. ESPN showed a play
5 to 25 seconds after it happened.

## One-time setup

1. Cloudflare: My Profile, API Tokens, Create Token, the "Edit Cloudflare Workers" template. Account: yours. Zone: goingplaybook.com.
2. GitHub: the repository's Settings, Secrets and variables, Actions, New repository secret. Name `CLOUDFLARE_API_TOKEN`, value the token.
3. GitHub: Actions, Live Worker, Run workflow.

The key that lets GOING write to the Worker is made from that token (`scripts/live-key.mjs`). After changing the token, run Live Worker again.
Without the secret both workflows stop quietly and the page says live prices are not connected.

## Limits

- Cloudflare's free plan: 100,000 requests a day. One page open for five hours makes about 600.
- The odds provider sees each book about once a minute, so a price is usually 30 to 60 seconds old. GOING adds about 10 seconds. One older than three minutes is dropped, and two prices seen more than 90 seconds apart are not compared. A live price can change in seconds.
- The odds provider allows showing prices on a site, not passing on its feed, so the file holds only what the page shows.
- A price counts as better than Kalshi only after the book and Kalshi were both checked again and it still was (`held`).
- Gold cards are targets under test: rule, past games and pass bar in `research/live-targets/PREREG.md`. The log is `/targets` on the Worker.
- Nothing here is called a proven play. The rules under test are in `research/live-halftime` (branch `claude/live-halftime-study`).
- Fanatics and DraftKings prices link to a filled-in slip: `docs/bet-slips.md`.
