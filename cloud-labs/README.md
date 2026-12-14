# Running GOING without the owner's PC

| Job | Before | After | Cost |
|---|---|---|---|
| Site refresh every 15 minutes | Windows task `GOING site refresh` (hourly backstop) plus GitHub's unreliable cron | Cloudflare Worker `workers/freshness-watch`, every 5 minutes | Free (1 of 5 free cron triggers, about 290 short runs a day) |
| NBA and NFL ensemble labs, publish to `model-feeds` | `publishers/publish_models.bat` on the PC | Private repo `daboli69/going-labs`, workflow `publish-models.yml`, started by the same Worker at 13:07 and 21:07 UTC | Free within GitHub's monthly Actions minutes for private repositories |

Setup: run `cloud-labs/setup-going-cloud.ps1` once on the PC (it needs a Cloudflare sign-in and two GitHub tokens it
asks for). Template contents of the private repo are in `cloud-labs/template/`.

Still to do after setup:
- Each lab needs a `going-daily.sh` with the command that refreshes its forecasts (data download, refit, predict).
  Until then the cloud run republishes the lab's saved forecasts only. Give a Claude session access to
  `daboli69/going-labs` and it can write these from the lab code.
- GOING YARD's home-run board runs on its own schedule elsewhere (deploy.yml copies what it last published). If that
  is also on the PC, it needs the same move.
