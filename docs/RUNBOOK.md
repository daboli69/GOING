# Runbook

What runs, how to tell it is healthy, and what to do when it is not. Times are Eastern unless marked UTC.

## What runs

| Job | Where | When |
| --- | --- | --- |
| Refresh and deploy (`deploy.yml`) | GitHub Actions | every 15 minutes, on every push to `main`, or by hand |
| Freshness timer (`workers/freshness-watch`) | Cloudflare | checks every 5 minutes and starts a refresh when the site is stale; starts the labs at 13:07 and 21:07 UTC |
| GOING keeper (`keeper.yml`) | GitHub Actions | the same check, as a backup |
| Check published GOING (`watch-delivery.yml`) | GitHub Actions | every 15 minutes and after each deploy; opens an issue when the public site is stale |
| NBA main lines (`nba-main-lines.yml`) | GitHub Actions | every 15 minutes, also started by the deploy |
| NBA lab | `daboli69/going-labs`, `publish-models.yml` | started by the Cloudflare timer, with a daily backup run at 16:37 UTC |
| NFL lab, news and market studies | lab server, `/opt/going`, schedule in `server/crontab` of going-labs | see that file |

A full refresh, with season archives, happens on the first run after 7 am and the first after 17:00 UTC. Other runs refresh
prices, injuries, lineups and scores only. The site counts a feed as stale after 25 minutes. A recovery run waits 14 minutes
after the last attempt and stops after three failures.

## Is it healthy?

- The live snapshot: https://goingplaybook.com/data/live/manifest.json. `updated` should be under 25 minutes old. `missing` lists sources that failed.
- Every feed: https://goingplaybook.com/data/health.json. Problems also open a GitHub issue named "GOING feed health", which closes itself.
- Recent runs:

```bash
gh run list --repo daboli69/GOING --workflow deploy.yml --limit 10
```

## The site is stale

1. Look at the last run. If it failed, open its log and find the failed step.
2. If nothing has run for 30 minutes, start one:

```bash
gh workflow run deploy.yml --repo daboli69/GOING -f mode=live
```

3. If runs start only when you start them, check the Cloudflare Worker: `ENABLED` must be true and its `GITHUB_TOKEN` must not have expired. Then check that the keeper is running.

## A change broke the site

Revert it on `main`. The push deploys by itself in about six minutes.

```bash
git revert -m 1 <merge commit>
git push origin main
```

Pull requests run the test suite first. A push to `main` runs it again before anything is published.

## A forecast is missing

Pages say which day or week has no forecast, and feed health opens an alert within 12 hours of a game.

- NBA: open the last `publish-models.yml` run in going-labs. Start it again by hand if it failed.
- NFL: on the lab server, read `/opt/going/logs/publish.log` and `/opt/going/logs/nfl-tick.log`.

Don't run `publishers/publish_models.bat` from a PC. An older lab folder there could overwrite newer forecasts.

## The pick record looks wrong

The working copy is on the draft release `tracker-working`, which keeps the last three. The `tracker` branch has the published
record. `scripts/tracker-store.sh` restores the newest copy that opens cleanly, and refuses to save if the restore failed. To go
back further, restore an older commit of the `tracker` branch and delete the newer assets from the draft release.

## A season changes

`site/season.mjs` holds the dates: NFL September 1, NHL September 15, NBA October 1. On the first day the build publishes an
empty season file, so pages open with no games. Before each date:

- Check the NHL and NBA opening nights against the file. The NHL opened on September 29 in 2026.
- `test/season.test.mjs` covers the change of year.
- `scripts/archive-guard.mjs` refuses a new archive that lost teams or games, which is what happens when the NHL empties its standings in April.

## Deploying the parts GitHub cannot

- Cloudflare Worker, from `workers/freshness-watch`. `ENABLED` is false in the file, so pass it:

```bash
npx wrangler deploy --var ENABLED:true
```

- Lab server: files under `server/` in going-labs are not copied automatically. The GOING checkout at `/opt/going/GOING` updates every 10 minutes.

## Secrets

| Name | Where | Used for |
| --- | --- | --- |
| `PROPLINE_API_KEY` | GOING repository secret | NBA and NFL sportsbook prices, Book Lag alerts and their record, Price Finder |
| `BALLDONTLIE_API_KEY` | GOING repository secret | only opens the NBA winner trial's encrypted records; the subscription is over, but keep the secret until the trial has reported |
| `SERVER_HOST`, `SERVER_SSH_KEY`, `SERVER_HOST_KEY` | GOING and going-labs secrets | reaching the lab server |
| `GOING_PUSH_TOKEN` | going-labs secret | publishing to `model-feeds` |
| `GITHUB_TOKEN` | Cloudflare Worker secret | starting workflows |

Set them in the repository settings or with `wrangler secret put`. Never put a value in a file, an issue or a chat.
