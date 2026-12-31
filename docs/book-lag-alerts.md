# Book Lag alerts (Discord and phone)

`.github/workflows/book-lag-alerts.yml` compares Fanatics and DraftKings NBA and NFL props with Kalshi around the clock and messages you when a new play appears: every minute from 9 AM Eastern until an hour before the last start, every two minutes from 6 AM, and every five minutes overnight, when books post the next day's NBA lines. Messages between midnight and 6 AM arrive without a sound. A play on tomorrow's game gets its label from the player's season and the last recorded rank of that opponent. It runs apart from the site deploy, which used to add about 15 minutes to every alert.

## Set it up
The prices need the repository secret `PROPLINE_API_KEY` (PropLine dashboard, API keys).

1. Discord, in a server you own: channel settings, Integrations, Webhooks, New Webhook, Copy Webhook URL.
2. GitHub: https://github.com/daboli69/GOING/settings/secrets/actions/new. Name `DISCORD_WEBHOOK_URL`, value the URL you copied.
3. Test: https://github.com/daboli69/GOING/actions/workflows/book-lag-alerts.yml, Run workflow, leave the sample box ticked. A green NFL card and an orange NBA card should land within a minute, with one made-up play for each label.

Optional phone push: install the ntfy app, subscribe to a topic name nobody would guess, and save that name as a second secret, `NTFY_TOPIC`.

The webhook URL works like a password: anyone who has it can post to the channel. Do not paste it into a chat or a file. If it leaks, delete the webhook in Discord and make a new one.

## What is sent
Football comes as a green 🏈 card and basketball as an orange 🏀 card, never mixed. The line above the card is what a phone notification shows.

Each new play once: book and price, player and line, Kalshi's fair chance, the gap in points, how well the season data matches, and the start time. One alert covers one idea: a player, stat and side in one game. The best price leads, up to four other open lines are listed under it, and that idea is not sent again for that game. If the other side of the same prop also qualified, the card says so, because the market is moving. If ten checks in a row fail, or keep missing a stat, you get one warning, and one note when they are back.

Every play says which way the matchup leans, in color: 🟢 toward the play, 🔴 against it, ⚪ even. The matchup is what tonight's opponent allows to that position in that stat. The easiest third of teams for the play's side leans toward it, the hardest third against it. The season record at the line comes after it, in the same colors.

The label at the top combines the two, matchup first, and the best matches are listed first:

| | Season agrees | Season in between | Season disagrees |
|---|---|---|---|
| 🟢 Matchup toward | ⭐ PERFECT (✅ GOOD if recent games lag or the player is questionable) | ✅ GOOD | ➖ MIXED |
| ⚪ Matchup even | ➖ MIXED | ➖ MIXED | ⚠️ CONFLICT |
| 🔴 Matchup against | ➖ MIXED | ⚠️ CONFLICT | ⚠️ CONFLICT |

The season is compared with the chance the price needs to break even (+300 needs 25%, -150 needs 60%). It agrees when the line hit at least that often this season, and disagrees when it hit 10 points or more less often. Longshots are not marked down just for missing most nights. ❔ NO SEASON DATA means too few games or an untracked line; the matchup still shows when there is one.

In GOING's tests neither the season nor the matchup improved on the price (`research/parlay-v2/RESULTS.md`), so a perfect match is not a proven better bet. `scripts/alert-checks.mjs` builds the data in each deploy.

A play must pass every check in `site/quote-core.mjs`, be 2 to 10 points below Kalshi, have a price of 10% or more, have a gap at least as wide as Kalshi's own bid-ask spread, and tip in 60 minutes or more (the rule Book Lag was tested with). NFL games count from three days before kickoff, and an NFL play is sent once two checks in a row have seen it, because about a third are gone within a minute.

### Added bet types (December 28)
NBA points+rebounds+assists, steals, blocks, double-doubles and triple-doubles, NFL 2+ touchdowns and first touchdown, and both sports' moneylines, spreads, totals, team totals and early-game lines are compared the same way. They come in the same request, so they cost nothing extra. They are marked 🆕 NEW TYPE, STILL TESTING, need 3 extra wins per 100 bets instead of 2, and are sent once two checks in a row have seen them. They have no matchup rank. Points+rebounds+assists and double-doubles show the season record. Test and rules: `research/book-lag-more`.

## Fanatics NBA Jackpot (Wednesdays and Fridays)
Purple 🎰 cards from a sender named Fanatics Jackpot, made by `scripts/jackpot-alert.mjs`. They use the prices the loop already reads, so they cost no requests. Every ticket pays +2000 or longer, says when to bet it and opens at Fanatics.

- **Morning plan:** once, from 9 AM: tonight's games and when to bet.
- **BET NOW ticket:** at least a 5.5% chance to win (a usual one is near 4.5%). Players projected for 28+ minutes are tried first. Every price must be there two checks in a row. 🟢 marks a leg whose chance beats its price by 2 or more wins per 100. Many days have none. They can come until ten minutes before the later games.
- **BET BEFORE tickets:** all but one of the rest, about an hour before the first game, built like the page's Regulars view (players projected for 28+ minutes). One sound, then the tickets arrive silently.
- **Held ticket:** one waits for late injury news and comes 35 minutes before the last tip that still leaves five games (at most three hours after the first game). If the hour before was missed, all come then.

The loop is started by each finished deploy, and by the keeper when none is running (`startAlerts` in `scripts/keeper.mjs`).

At most five tickets a day, and no player is used twice. To give them their own channel, make a webhook there and save it as the secret `DISCORD_JACKPOT_WEBHOOK_URL`.

What was sent is kept in `.alerts/jackpot.json`; each deploy grades it into `tracker/jackpot-strong.json`, and the Jackpot page shows the record. Why 5.5%: end of `research/jackpot-v4/PREREG.md`.

## Checking the alerts
Each alert is saved with what it said (label, matchup, season, gap, price age) and the last Kalshi chance seen before the game. `scripts/alert-record.mjs` joins that to the result in `tracker/alert-record.json`, so after a few hundred alerts we can see whether the labels or the gap size mean anything. The most common reasons quotes were dropped are printed in the workflow log every half hour.

## Switches (repository variables)
* `NFL_ALERTS` = `off`: NBA plays only.
* `PROPLINE_RECORD_HANDLE`: also posts every alert to a public verified record at PropLine under that handle. Posted picks cannot be edited or deleted. Leave it unset to keep the record private.

## How the alerts did
Each alert that was delivered is registered with PropLine as a one-unit bet, which it settles from the official stats. `scripts/alert-record.mjs` copies the results to `tracker/alert-record.json`, and both Book Lag pages show the totals. Nobody's real stake is stored.

## Limits
* A gap that closes within a minute or two is missed.
* PropLine allows 5,000 requests a day, reset at 00:00 UTC. The alerts need about 1,900 and NBA Live about 1,100 on a full night. The site refreshes get the rest: each one reads a sport's prices once and shares the answer between its jobs (`PROPLINE_SHARED`, `readBoard`), and stops when what is left would only just cover the alerts and NBA Live until the reset (`needUntil` in `scripts/propline.mjs`). If the day still runs short, the alerts spread their checks out, to ten minutes apart at most, instead of stopping (`stretch`).
* GitHub can be slow to start a run. Each run lasts up to 170 minutes, and every finished deploy queues the next one.

`scripts/notify-book-lag.mjs` is the earlier version that ran inside the deploy. Nothing runs it now.

