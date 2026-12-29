# Shared brief: who is about to set a new season high tonight?
Goal: help pick a player for "King of the Court" (most points + rebounds + assists, PRA, of the whole night). One winner in three set a new season high that night. Find what, before tip, says a player will beat his season-high PRA, beyond how close he already is. Nothing here is about betting lines or prices. Of special interest: LONG SHOTS, players with a Final % (`final`) of 0.2% to 4%, who then win the night.

Data in find/ under the shared folder (seasons 2019-2024; season = year it ends):
- candidates.csv: one row per player who played and has 5+ earlier games. Known before tip: team_spread (negative = favored), total, proj (projected PRA), place (rank of proj that night), games_tonight, final (chance to win the night, already uses projection, trends, teammates out, minutes trends, opponent, spread, total), gp (games played this season before tonight), high (season high before tonight), last_high (last season's high, may be empty), need (usual winning PRA for this slate size), short (high - need), base (baseline chance of a new high, from high-proj, gp and proj). Results: pra, pts, reb, ast, led (won the night), new_high (pra > high).
- games.csv: closing spread (home side), total, final scores; overtimes is a result, not a pregame fact.
- players.csv: box-score lines (strings; minutes may be empty; did_not_play TRUE/FALSE).
Work with rows where proj >= 20 and gp >= 10 (about 38,700 rows, 1,390 new highs). Later seasons exist and are held back on purpose: there is a folder called full/ next to find/, do NOT open it or anything else in the scratchpad, any website, or the GOING repository. Another two agents work on the same question with other methods; do not look at their folders in round 1.

Judge yourself walk-forward inside the six seasons (fit on earlier seasons, test on the next). Main measure: log loss for new_high with your boost added to logit(base), against base alone, errors clustered by date. Second: long shots with a high boost winning the night more often than `final` says.

Hand in, in your own folder:
1. predict.py, run as `python3 predict.py DATA_DIR OUT.csv` (DATA_DIR holds the same three files, later also with 2025-2027). One row for every candidate with proj >= 20 and gp >= 10: date,athlete_id,game_id,boost,lead,why
   - boost: amount to add to logit(base). lead: log multiplier on `final` (0 = no change). why: short plain label of the biggest reason for a plus boost, '' if none.
   - For date D use ONLY games with date < D, plus D's schedule, spread, total, the "known before tip" columns, and which REGULARS (24+ minutes a game this season) play or miss that day. Never use which bench players appeared or did not (that leaks the result: garbage time), nor that day's minutes, stats or starter flag of anyone.
   - Weights from seasons <= 2024 only, hard-coded or fitted in the script on those seasons. At most about 2 minutes on 1 core; numpy, pandas, scipy, scikit-learn only.
   - Leak test: scrambling all results on and after a date D (pra, pts, reb, ast, led, new_high and box stats) must not change your output for dates <= D. Run it on a few dates.
2. leans.csv: at most 6 single leans you believe in: lean, exact plain rule, n, new highs, expected by base, ratio older half (2019-21), ratio newer half (2022-24), t by date; and for long shots n, led, expected by final.
3. NOTES.md under 60 lines in plain words: every angle tried with a count of ALL variants, what held up in each season, what popular ideas did not matter, what you froze and why, expectation on unseen games.
4. oof.csv: your honest walk-forward output on 2020-2024 (each season scored with weights from earlier seasons only): date,athlete_id,game_id,boost,lead.
Correct for the number of ideas you tried and shrink your boosts. "This does nothing" is a useful answer.
Use 1 CPU core (OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1), commands under about two minutes. Don't commit, push, publish or message anyone; don't start other agents. Write only in your own folder.
Final reply under 250 words: what raises the chance of a new high and by how much, popular ideas that failed, long-shot finding, number of variants, leak test, expectation on unseen games. You will be asked to compare notes with the others afterwards.
