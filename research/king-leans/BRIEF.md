# Shared brief: which top NBA players will beat their projection tonight?
Goal: leans that help choose a player for "King of the Court" (the player with the most points + rebounds + assists, PRA, of the whole night). Only players projected at 25+ PRA matter, the ten highest most of all.

Data in /tmp/claude-0/s/827694363349/scratchpad/lean/find/ (seasons 2019-2024, season = year it ends):
- candidates.csv: one row per player who played and has 5+ games that season. team_spread: closing spread from his team's side (negative = favored); total: closing total; proj: our projected PRA from earlier games (rate x minutes, half last five and half season, small opponent adjustment); chance: our chance that he leads the night, already with our known trends (a missing teammate, led lately, last game far above average, minutes rising); place: rank of proj that night; pra/pts/reb/ast/led: what he did (results).
- games.csv: closing spread (home side) and total, final scores. overtimes is a result, not a pregame fact.
- players.csv: ESPN box-score lines (strings; minutes may be empty; did_not_play TRUE/FALSE; game_date_time is the tip time with its offset).
Later seasons exist and are held back on purpose. Do NOT look for them, and do not use any other folder in the scratchpad, any website, or the GOING repository's research. Judge yourself walk-forward inside these six seasons (fit on earlier seasons, test on the next).

Main measure: result minus projection (pra - proj) for rows with proj >= 25. Second: does he lead more often than `chance` says. Being good is not a lean: always compare with proj and chance. Players on the same night are related, so cluster errors by date.

Hand in, in your own folder:
1. predict.py, run as `python3 predict.py DATA_DIR OUT.csv`. Reads the same three files (then also with 2025, 2026 and part of 2027) and writes season-independent rows for every candidate with proj >= 25: date,athlete_id,game_id,edge,lead,why
   - edge: expected PRA above (+) or below (-) proj from YOUR angles only. lead: log multiplier on his chance to lead (0 = no change). why: short plain label of the biggest reason ('' if none).
   - For date D use ONLY games with date < D, plus D's schedule, tip time, spread, total, proj, chance, place, and WHO plays that day (minutes > 0; never that day's minutes or stats). starter that day is allowed.
   - Weights come from seasons <= 2024 only (hard-coded or fitted in the script on those). Running state may keep updating. At most ~2 minutes on 1 core; only numpy, pandas, scipy, scikit-learn.
   - Leak test: scrambling all results on and after a date D must not change output for dates <= D (candidates.csv columns proj/chance/place/total/team_spread stay as they are; pra,pts,reb,ast,led and box stats are results). Run it on a few dates.
2. leans.csv: your short list of single leans you believe in (at most 8), one row each: lean, plain-word rule, n, extra PRA older half (2019-21), extra PRA newer half (2022-24), t by date over all, and the same for top ten players.
3. NOTES.md under 60 lines, plain words: every angle tried with a count of ALL variants, what held up in each season, what popular ideas did NOT matter, what you froze and why, and what you expect on unseen games.
Correct for the number of ideas you tried (false discovery rate) and shrink your edges: small honest leans are the goal, and "this angle does nothing" is a useful answer.
Use 1 CPU core (OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1), commands under about two minutes. Don't commit, push, publish or message anyone; don't start other agents. Write only in your folder.
Final reply under 250 words: leans that held up with sizes, popular ideas that failed, number of variants, leak test, and expectation on unseen games.
