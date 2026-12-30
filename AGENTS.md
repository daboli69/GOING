# Working on GOING

## Site Updates (required for every user-facing change)

GOING shows what changed to its visitors: the Site Updates page (`updates.html`), the "What's new" panel on the
homepage, and a pop-up that each visitor sees once per new version. All three read `site/updates.mjs`.

With every change a visitor can see (a new page, a new model or signal, a fix to something that was broken), add an
item to `UPDATES` in `site/updates.mjs` in the same commit:

- Today's version already at the top (`version: 'YYYY.MM.DD'`): add your item to its `items`.
- Otherwise add a new version at the top with today's date and a short title.
- Item: `[section, what changed in plain words, page path or null]`, for example
  `['GOING LONG', 'New Weather section ...', 'long/weather.html']`. The path must be a real route
  (`test/updates.test.mjs` checks it).
- Leave out internal work (infrastructure, research scripts, data capture) and never name outside pick sources.

The handoff log for maintainers stays in `docs/handoff/PROGRESS.md`.

## Picks and tracking

Tracking must never depend on rendered HTML or on how a page behaves: no markup, attributes, filters, sorting, paging or row
limits. Pick rules live in `site/*-picks.mjs` and `site/pick-core.mjs`; pages draw what they return and `scripts/track.mjs`
records it. A failed capture is never a withdrawn line. How to add a market or a sport: `docs/pick-generation.md`.
