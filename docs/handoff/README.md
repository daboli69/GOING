# Agent handoff notes

This folder is the shared progress log for any agent working on GOING (Claude, ChatGPT/Codex or another). It is plain
markdown so it can be read through GitHub alone. Read `PROGRESS.md` from the bottom up before starting work.

- `PROGRESS.md`: dated checkpoints, newest last, in the template from the owner's handoff brief.
- `2026-12-14-ticket-ranking.md`: section 3 of the brief (does the price-window preference distort NBA tickets?).

Rules carried over from the owner's brief:

- `main` on GitHub is the current code. Local folders on the owner's PC can be behind it.
- Every change a visitor can see needs an entry in `site/updates.mjs` (see `AGENTS.md`).
- Never commit secrets, private lab data, user tickets or browser profiles. Don't open sealed holdouts. Leave the NBA
  winner trial (`docs/nba-winner-shadow.md`) alone.
