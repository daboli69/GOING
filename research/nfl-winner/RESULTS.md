# NFL winners: results (Dec 30, 2026)

**The rule was not met. The average of the three methods is not shown as GOING's main NFL pick.** Nothing on the site changed.

| Forecast | 807 held-back games (2024 to week 16 of 2026): winners / log loss | 105 games this season with a six-model forecast |
|---|---|---|
| Betting favorite | 68.3% / .600 | 68.6% / .584 |
| Average of three | 67.3% / .616 | 65.7% / .592 |
| Players alone | 67.3% / .615 | 69.5% / .601 |
| Market memory alone | 64.1% / .623 | 67.6% / .590 |
| Teams alone | 64.1% / .627 | 61.9% / .600 |
| Six models | not saved | 69.5% / .600 |

- Against the six models: log loss .008 lower (standard error .017, one-sided p .31), 3.8 fewer winners per 100 (4.1). Both parts of the first test fail.
- Against the favorite on all held-back games: 1.0 fewer winners per 100 (1.1), inside the limit of 2. Log loss is .016 worse (.0055).
- With the expected starter instead of the real one, the average gives 67.0% / .617.
- Leak test: scrambling results, lines and quarterback stats from a week on changed no forecast for that week (three weeks tried).

**Seen after the test, not part of the rule.** In 24 of 106 games the six-model feed assumed a different quarterback from the one who started. On those games the six models picked 17 of 24 and the average 15. 68 of 106 six-model forecasts never moved between their first and last saved version.

**Method notes.** `core.py` rating filter, `pm.py` players method, `frozen.py` the settings used, `judge.py` the held-back run, `judged.txt` its full output. Data: nflverse. The roster file for 2013 to 2015 was filled in after the games, so only the injury report is used in those years. The six-model forecast used is the last one saved before kickoff.
