# Book Lag alerts (Discord and phone)

`.github/workflows/book-lag-alerts.yml` compares Fanatics and DraftKings NBA props with Kalshi every two minutes, from 9 AM Eastern until an hour before the last tip, and messages you when a new play appears. It runs apart from the site deploy, which used to add about 15 minutes to every alert.

## Set it up
1. Discord, in a server you own: channel settings, Integrations, Webhooks, New Webhook, Copy Webhook URL.
2. GitHub: https://github.com/daboli69/GOING/settings/secrets/actions/new. Name `DISCORD_WEBHOOK_URL`, value the URL you copied.
3. Test: https://github.com/daboli69/GOING/actions/workflows/book-lag-alerts.yml, Run workflow, leave "Send one test message" ticked. The message should land within a minute.

Optional phone push: install the ntfy app, subscribe to a topic name nobody would guess, and save that name as a second secret, `NTFY_TOPIC`.

The webhook URL works like a password: anyone who has it can post to the channel. Do not paste it into a chat or a file. If it leaks, delete the webhook in Discord and make a new one.

## What is sent
Each new play once: book and price, player and line, Kalshi's fair chance, the gap in points, the season data check when the site has one, and tip time. A play is sent again only if it was gone for 45 minutes. If five checks in a row fail, or keep missing a stat, you get one warning, and one note when they are back.

A play must pass every check in `site/quote-core.mjs`, be 2 to 10 points below Kalshi, and tip in 60 minutes or more (the rule Book Lag was tested with).

## Limits
* The odds provider appears to refresh Fanatics about every 6 minutes (inferred from update times). With the two-minute check, expect alerts about 5 minutes after a price appears, 9 at worst.
* A gap that closes faster than that is missed.
* GitHub can be slow to start a run. Each run lasts up to 170 minutes, and every finished deploy queues the next one.

`scripts/notify-book-lag.mjs` is the earlier version that ran inside the deploy. Nothing runs it now.

For a read-only book comparison select the audit input. It takes precedence over test and compares each upcoming game with separate vendor reads through the final cursor. Counts cover offer identities. Live prices may change between calls. No notifications or cache writes occur in audit mode.
