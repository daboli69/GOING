# Book Lag alerts (Discord and phone)

New Book Lag plays are posted automatically. The deploy rebuilds Book Lag every cycle (about every 15 minutes), then `scripts/notify-book-lag.mjs` announces any play that is new.

## Set it up (about two minutes)
1. In Discord: your channel, Edit Channel, Integrations, Webhooks, New Webhook, Copy Webhook URL.
2. In GitHub: repository daboli69/GOING, Settings, Secrets and variables, Actions, New repository secret. Name `DISCORD_WEBHOOK_URL`, value the URL you copied.
3. Optional phone push: install the ntfy app, subscribe to a hard-to-guess topic name, and add a second secret `NTFY_TOPIC` with that name.
4. The next deploy sends alerts. To test now, run the "Refresh and deploy" workflow by hand.

Treat the webhook URL like a password: anyone who has it can post to the channel. If it leaks, delete the webhook in Discord and make a new one.

## What gets sent
A message per cycle listing up to 10 new plays, biggest gap first: book, player, line and side, the book's price, Kalshi's fair chance, how many points below it the price is, the data check verdict and the tip time. It asks you to confirm the price on your slip.

A play is announced when it first appears on the book's current board. It is not repeated while it stays open. If it leaves and comes back more than 45 minutes later, it is announced again.

## What is held back
* Gaps over 10 points (almost always a stale row or news).
* Games starting in under 25 minutes.
* Anything the book no longer shows, and anything the quote book dropped (stale, injured, price far from the market).

## Limits
* Latency is the deploy cycle, usually 10 to 20 minutes, so a short-lived lag can be gone before the alert lands. For faster alerts the capture and notifier would have to run on the lab server every few minutes.
* The message is a prompt to look, not a bet slip. Prices move; check the line and price in the book first.
