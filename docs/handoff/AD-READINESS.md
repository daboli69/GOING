# Advertising readiness: infrastructure

Branch `claude/infra-reliability` (from main `fdb60a0`). Production untouched; nothing here is deployed.
Evidence collected 2026-12-14, 18:00 to 18:45 UTC. Note: the brief named `codex/astra-integration` (`75fab1a3`),
`scripts/launch-check.mjs`, `site/launch-health.mjs`, `delivery/wake.mjs`, `delivery/wrangler.toml` and
`site/releases.mjs`. None exist on any of the 105 remote branches, so they could not be reviewed; this branch adds a
separate scheduler in `workers/freshness-watch/`. If the Codex `delivery/` Worker is pushed later, keep one of the two
(they would use 2 of the 5 free cron triggers and could double-dispatch; the shared run checks prevent overlap but
not a second cadence).

## Verdict

NOT READY. The data pipeline cannot stay fresh without the owner's PC until the Cloudflare scheduler is deployed with
a token, and that has not been observed working in production yet.

## How refreshes actually happen (measured)

From the last 300 "Refresh and deploy" runs (2026-12-01 to 2026-12-14):

| Trigger | Runs |
|---|---|
| Owner's PC (`publishers/refresh_site.py`, hourly Windows task) and manual | 198 |
| Pushes to main | 47 |
| GitHub watchdog recovery | 29 |
| GitHub cron (every 15 minutes in deploy.yml) | 25 |

GitHub's cron for this repository fires every several hours, not every 15 minutes: the delivery check's own schedule
ran 6 times in 4 days (median gap 938 minutes) and the NBA main-lines job's schedule had a median gap of 533 minutes.
The delivery check runs mostly after deployments (`workflow_run`), so it is not independent either.

Between successful deployments: median 30 minutes, 130 of 295 gaps over 35 minutes, 91 over an hour, longest 6 hours.
Run duration: median 3.4 minutes, 90th percentile 5.0, maximum 14.5.

Reproduced at 18:24 UTC: the public manifest was from 15:51 (153 minutes old). All 11 NBA games had DraftKings main
props (35 to 49 each), but every quote was 154 minutes old, past the 2-hour limit, so Suggested Parlays showed an empty
Full List with "No main lines pass the current filters".

## Issue ledger

| ID | Severity | Sections | Root cause | Reproduction | Correction | Test | Status |
|---|---|---|---|---|---|---|---|
| INF-1 | Critical | Every live section | GitHub cron does not fire reliably for this repo; freshness depends on the owner's PC | Run history above; manifest 153 min old at 18:24 | `workers/freshness-watch` Cloudflare cron every 5 min reads the public manifest and dispatches `deploy.yml` (dry run until enabled) | `test/freshness-watch.test.mjs` | Implemented, needs owner credentials to deploy |
| INF-2 | High | Status, watchdog | Manifest had one `updated` time, set on every run even when sources failed and old files were kept | Code review of `scripts/live.mjs` | `manifest.feeds`: each file's real retrieval time and status (fresh, partial, kept, missing); failed sources keep their old time | `test/freshness-policy.test.mjs` | Fixed on branch |
| INF-3 | High | NBA props | A total DraftKings failure was recorded like a partial one | Local run: all four markets failed, file marked partial with a new time | `priceStatus`: kept when no new quote arrived | same | Fixed on branch |
| INF-4 | High | GOING UP Suggested Parlays | Expired quotes shown as a filter result | Production and local preview, 18:30 | Feed message in the Full List; age-specific notice when only freshness cuts remain | `test/freshness-policy.test.mjs`, browser check | Fixed on branch |
| INF-5 | Medium | Watchdog | 35-minute threshold, 45-minute cooldown, no per-feed view, would retry forever if delivery itself failed | Code review | Shared policy: 25-minute target, 14-minute cooldown, per-feed staleness, escalation after three successful recoveries that change nothing | `test/refresh-prevention.test.mjs` | Fixed on branch |
| INF-6 | Medium | GOING GOAL lineups | NHL.com fills its projected-lineups article during the afternoon | 15:51: 0 teams; 18:29 local run: 6 of 10 teams | None needed; reported as source timing | | Explained |
| INF-7 | Medium | Release notes, new pages | Codex work never pushed to GitHub | Files absent on all remote branches | Owner must push `codex/astra-integration` | | Blocked on owner |
| INF-8 | Low | NBA prices in this sandbox | DraftKings blocks the cloud sandbox (works from GitHub runners) | Local run | None; not circumvented | | Not a production issue |

Coverage report (public files, 18:30 UTC): NBA 11 scheduled, 11 with DraftKings main props, 0 quoted within 25
minutes (all 154 to 159 minutes old). NFL: 1 game left this week (Monday night), 85 quotes, 159 minutes old. Command:
`node scripts/coverage-report.mjs` (or `--local site/data/live`).

## Architecture after this branch

```
 Cloudflare cron */5 (workers/freshness-watch)        Owner PC hourly task (optional backstop)
        |  reads public data/live/manifest.json              |
        |  reads GitHub run list                             |
        v  dispatches deploy.yml (mode live) when due        v
 GitHub Actions "Refresh and deploy" (concurrency group pages, one at a time)
   live.mjs -> site/data/live/*.json + manifest.feeds (per-feed retrieval time, kept on failure)
   build -> verify-build (rejects timestamp regressions) -> GitHub Pages
        |
        v  workflow_run
 GitHub "Check published GOING" (scripts/watch-delivery.mjs)
   reads the PUBLIC manifest, lists stale feeds, opens/updates one issue, requests one recovery,
   escalates after three successful recoveries that change nothing
```

Loop and cost limits: no dispatch while any run is queued or running; none within 12 minutes of any run; at most
hourly when three successful runs did not change the public data. Free-plan use: about 288 Worker runs a day,
3 subrequests each, well under 10 ms CPU; GitHub Actions minutes are free for this public repository.

## Failure-injection coverage (automated)

HTTP 429 and 500 from GitHub, site returning 500, invalid JSON, timeouts, dispatch refused (403), missing manifest,
invalid and future-dated timestamps (2-minute skew allowed), source failed with and without an earlier copy, partial
and total price failures, midnight Eastern rollover and both DST directions, overlapping runs, back-to-back
dispatches, repeated recoveries that succeed without changing the public data, failed recoveries. Not simulated
here: a real Pages outage, a real Cloudflare outage, and multi-day behavior; those need live observation.

## Browser verification (production, read-only)

Chromium at 390x844 and 1440x900, fresh context, 8 pages (home, GOING UP, NBA Suggested Parlays, Fanatics NBA
Jackpot, GOING LONG, NFL Suggested Parlays, Pick Tracker, Parlay Leg Tracker): no script errors, no failed requests,
no horizontal overflow; page loads 3 to 10 seconds. Saving, blocking, ladders and reload flows were not exercised in
this pass.

## Remaining external requirements (one list)

1. A Cloudflare account (Free plan is enough) where the Worker can be deployed.
2. A GitHub fine-grained personal access token limited to `daboli69/GOING` with Actions: read and write, stored only
   as the Worker secret `GITHUB_TOKEN`.
3. Push the Codex branch `codex/astra-integration` so `site/releases.mjs` and the launch checks can be merged.

## Deployment and rollback

1. Merge `claude/infra-reliability` into main (it deploys the per-feed manifest, the watchdog policy and the parlay
   messages; the Worker code is not deployed by Pages).
2. `cd workers/freshness-watch && npx wrangler deploy`, then `npx wrangler secret put GITHUB_TOKEN`.
3. Open the Worker's URL: it returns its decision as JSON without dispatching. Confirm `action` and `stale` look right.
4. Set `ENABLED = "true"` in `wrangler.toml` and `npx wrangler deploy` again.
5. Rollback: set `ENABLED = "false"` and redeploy (or `npx wrangler delete`); revert the merge commit for the site
   changes. The owner's PC task keeps working throughout.

## Monitoring before advertising

At least 7 consecutive days with the Worker enabled, including a weekend NFL slate, with: public manifest age under 25
minutes at least 95% of the time between 14:00 and 04:00 UTC, no gap over 60 minutes, NBA main props quoted within 25
minutes for every upcoming game once DraftKings posts them, and no open "GOING refresh delivery" issue older than one
hour. `node scripts/coverage-report.mjs` run hourly gives the evidence.
