# NBA Live

`up/live.html` shows NBA games in progress: score, players against their pregame lines, and live Fanatics, DraftKings and Kalshi prices.

1. `.github/workflows/nba-live.yml` runs `scripts/nba-live.mjs` once a minute while a game is on. One odds request covers every game. Box
   scores come from ESPN. It keeps the last 350 of the day's odds requests for the alerts.
2. It sends one file to the Worker in `workers/live-prices` at `https://live.goingplaybook.com/nba`. The Worker keeps only the latest file.
3. The page reads that file every 30 seconds while it is open, and warns when the file is more than three minutes old.

The homepage shows a red LIVE banner while ESPN's scoreboard has an NBA game in progress (`site/live-now.mjs`). It does not need
the Worker.

## One-time setup

1. Cloudflare: My Profile, API Tokens, Create Token, the "Edit Cloudflare Workers" template. Account: yours. Zone: goingplaybook.com.
2. GitHub: the repository's Settings, Secrets and variables, Actions, New repository secret. Name `CLOUDFLARE_API_TOKEN`, value the token.
3. GitHub: Actions, Live Worker, Run workflow.

The key that lets GOING write to the Worker is made from that token (`scripts/live-key.mjs`). After changing the token, run Live Worker again.
Without the secret both workflows stop quietly and the page says live prices are not connected.

## Limits

- Cloudflare's free plan: 100,000 requests a day. One page open for five hours makes about 600.
- Prices are usually 1 to 2 minutes old; one older than three minutes is dropped, and two prices seen more than 90 seconds apart are not compared. A live price can change in seconds.
- The odds provider allows showing prices on a site, not passing on its feed, so the file holds only what the page shows.
- No play is called a play here. The rules under test are in `research/live-halftime` (branch `claude/live-halftime-study`).
- Fanatics and DraftKings prices link to a filled-in slip: `docs/bet-slips.md`.
