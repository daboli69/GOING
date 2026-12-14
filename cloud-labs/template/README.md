# going-labs (private)

The NBA and NFL ensemble labs, run in GitHub Actions instead of on the owner's PC.

- `labs/nfl-ensemble-lab`, `labs/nba-ensemble`: copies of the local lab folders (without `.venv`).
- `.github/workflows/publish-models.yml`: builds each lab's environment, runs `going-daily.sh` in each lab if present,
  then runs GOING's `publishers/publish_models.py --push`, which commits to `daboli69/GOING` branch `model-feeds` and
  starts a site deploy. Unchanged forecasts publish nothing.
- Started twice a day by the GOING Cloudflare Worker (`workers/freshness-watch` in the GOING repo).

Secrets (Settings, Secrets and variables, Actions):
- `GOING_PUSH_TOKEN`: fine-grained token, repository `daboli69/GOING` only, permissions Contents read and write and
  Actions read and write.
- Any data-provider keys the labs need (for example `BALLDONTLIE_API_KEY`).

Keep this repository private: it holds the models and their data. Check that licensed data may be stored here.
