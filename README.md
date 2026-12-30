# GOING

The site behind goingplaybook.com: sports forecasts and prop research, each graded in public against the betting price.

| Section | Sport | What is in it |
| --- | --- | --- |
| GOING UP | Basketball (NBA) | Ensemble forecasts, matchup tools, prop research, shot charts, King of the Court |
| GOING LONG | Football (NFL) | Ensemble forecasts, game previews, trends, TD data, opening drives, props, King of the Endzone |
| GOING GOAL | Hockey (NHL) | Game previews, line matchups, props, crease, icebreaker and hat-trick promos |
| GOING CBB | Men’s college basketball | Slate standouts, matchup keys, team stats and player leaderboards |
| GOING CWB | Women’s college basketball | Slate standouts, matchup keys, team stats and player leaderboards |
| GOING FBS | College football (FBS) | Game previews, playoff bracket, team stats, EPA and success rates, moneyline, spread and game totals |
| GOING FIGHTS | Mixed martial arts (UFC) | Fight cards, Tale of the Tape, fighter stats, moneylines and round totals |
| GOING YARD | Baseball (MLB) | The Going Yard home run model: HR Board, Top Plays, Top Picks, Daily Card, Signal Convergence, Game Scan, pitchers and bullpens, Team vs Pitch Mix, Split Overlaps, target teams, weather and parks, hits and H+R+RBI, King of the Bases, strikeouts, game totals, Edge Finder, Price Research, Alt Line Finder, parlays and jackpots, Parlay Builder, Parlay Scanner, Ladder Challenge, Model Record, HR Calendar, HR Patterns, My Bets, CLV, Guide |

`site/config.mjs` lists every page. `site/season.mjs` holds the season dates.

## How it works

GitHub Actions gathers public data every 15 minutes, builds a static site and publishes it to GitHub Pages. There is no
application server. Nothing the refresh collects is committed to `main`.

| Data | Where it comes from | Where it is kept |
| --- | --- | --- |
| Slates, injuries, prices, lineups | `scripts/live.mjs` in the deploy | Pages, with a copy in the Actions cache |
| Season archives (nflverse, hoopR, NHL) | `scripts/refresh.mjs`, twice a day | Actions cache |
| NBA and NFL forecasts | the private going-labs repository: NBA in its GitHub workflow, NFL on the lab server | `model-feeds` branch |
| Pick record and grades | `scripts/track.mjs` | `tracker` branch, with a working copy on the draft release `tracker-working` |
| Outside sources as signals | Rules in `research/source-signals/PREREG.md`; code in the private going-labs repository, run on the lab server | `source-ledger` branch |
| NBA main lines | `.github/workflows/nba-main-lines.yml` | `nba-live-lines` branch |
| Prop board capture | going-labs `server/market-first/capture_props.py`, every 5 minutes on the lab server | `prop-archive` branch (health and closing prices; raw boards stay on the server) |

Operating it, and what to do when something stops: [docs/RUNBOOK.md](docs/RUNBOOK.md).

## Models and tests

- [NBA](docs/models/nba.md), [NFL](docs/models/nfl.md), [NHL](docs/models/nhl.md), [college](docs/models/college.md), [UFC](docs/models/ufc.md), [MLB](docs/models/yard.md)
- [Fanatics jackpot tickets](docs/models/jackpots.md), [Market Watch](docs/models/market-watch.md), [Pick Tracker](docs/models/tracker.md)
- [December 2026 model audit](docs/model-audit-2026-12.md), [NBA winner shadow trial](docs/nba-winner-shadow.md), [outside sources](docs/source-tracker.md)

These pages say how each tool was built and tested when it was written. For the current record, read the Pick Tracker.

## Working on it

Node.js 22 or newer. Python 3 for the season archives.

```bash
npm install
npm run live
npm start
```

`npm start` serves `site/` at http://localhost:4387 (set `PORT` to change it). `npm run refresh` rebuilds the season
archives. `npm run preview` builds `dist/` the way Pages does. `npm test` runs the tests, which every pull request must pass.

Every change a visitor can see also needs an entry in `site/updates.mjs`. See [AGENTS.md](AGENTS.md).

- `site/`: the app, plain ES modules with no build step in development. `app.mjs` routes and handles clicks. `views.mjs` is
  the table of what each page loads and which function draws it. `nfl.mjs`, `nba.mjs` and `nhl.mjs` are the dashboards.
  Their pick rules are in `nfl-picks.mjs`, `nba-picks.mjs` and `nhl-picks.mjs`, which the tracker also uses
  ([how picks are made and recorded](docs/pick-generation.md)).
- `scripts/`: data refresh, tracker, health check and build.
- `workers/freshness-watch`: the Cloudflare timer that starts a refresh when the site goes stale.
- `publishers/`: exports the lab forecasts to `model-feeds`. The lab server runs it. Don't run it from a PC with older lab folders.
- `docs/handoff/PROGRESS.md`: dated log of what changed and why.

## In the browser

- **Live scores.** While a page is open and visible, games that are under way or about to start get their score and status from ESPN's public scoreboard once a minute (`site/live-scores.mjs`). This covers the NBA, NHL, NFL and college slates. The published snapshot fills in everything else.
- **Offline.** `site/sw.js` saves each page, its code and its data as you open them. Offline, those pages still open with the data last seen on that device. The build stamps the worker with the code version, so a deploy replaces the saved code.
- **Loading.** Each section's code loads only when one of its pages opens, and every page preloads its own section. Team logos and NFL and NBA player photos are requested at the size shown. The fonts are self-hosted (`site/fonts`, SIL Open Font License).
- **Backups.** My Plays has Back up and Restore. A backup file holds everything GOING saved in that browser. Restoring adds the file's plays to the ones already there and fills in settings only where the browser has none.

Research only. Forecasts and prices are not betting advice, and the public price quotes are not sportsbook consensus.
