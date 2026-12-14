# Agent handoff notes

This folder is the shared progress log for any agent working on GOING (Claude, ChatGPT/Codex or another). It is plain
markdown so it can be read through GitHub alone. Read `PROGRESS.md` from the bottom up before starting work.

- `PROGRESS.md`: dated checkpoints, newest last, in the template from the owner's handoff brief.
- `2026-12-14-ticket-ranking.md`: section 3 of the brief (does the price-window preference distort NBA tickets?).

Rules carried over from the owner's brief:

- The owner's PC may hold local commits that are not on GitHub. On 2026-12-14 these were `e7a9e72`, `a6f62fe`,
  `8e945fd`, `318fed6` and `3a3d7c1` on `codex/going-research-performance`. They add `site/releases.mjs` (the
  "What's new in GOING" bell), methodology and status pages, inactive grading and push handling. Agents working from
  GitHub alone cannot see them. Check before assuming main is current, and don't rebuild them from descriptions.
- Every product release needs a What's new entry in `site/releases.mjs`. While that file exists only on the PC, list
  the pending entry in `PROGRESS.md` so whoever merges can add it.
- Never commit secrets, private lab data, user tickets or browser profiles. Don't open sealed holdouts. Leave the NBA
  winner trial (`docs/nba-winner-shadow.md`) alone.
