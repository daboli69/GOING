# NBA sportsbook feed validation

## Acceptance criteria

The audit compares Fanatics and DraftKings independently. Each book, provider market, period, and offer form needs two distinct Eastern slate dates, including a slate with at least eight scheduled NBA games. Each qualifying slate needs at least 30 independently observed offer sides for that cohort.

| Measure | Minimum per qualifying slate | Denominator |
| --- | ---: | --- |
| Exact offer identity coverage | 90% | Independently captured reference sides |
| Exact American price agreement | 95% | Unique, contemporaneously matched sides |
| Provider update within five minutes | 90% | Unique, contemporaneously matched sides |

Game, home and away teams, player and team, market, period, threshold and side must agree. The two pregame observations must fall within two minutes. The game join uses exact canonical home and away teams and a tip difference of at most five minutes. Unresolved identities and duplicate offers receive no match credit. A milestone retains its integer target and event side in the audit. A two-sided price alone provides no evidence that an offer is the main line.

DraftKings uses the direct US-IL quote board and its explicit main-line tags. A Fanatics reference must record its sportsbook board, jurisdiction, capture time, and quoted outcomes independently of BALLDONTLIE. The public Fanatics NBA page advertises its prop markets and sends visitors to its app for the actual offer board. Its marketing copy supplies no price denominator. Live quotes and opening quotes have separate observation times, and opening odds cannot stand in for a live reference.

Sources [BALLDONTLIE NBA API](https://nba.balldontlie.io/) and [Fanatics NBA odds](https://betfanatics.com/sportsbook/nba/odds).

## Reproduce

The **Audit NBA sportsbook coverage** Actions job reads the repository secret only in its backend step. It is read-only and stores normalized captures, the coverage table and a side-by-side quote audit as a time-limited Actions artifact. No credential or raw HTTP body is written. The collector defaults to the published trial limit. The `BDL_GOAT_PAID` Actions variable can opt into faster pacing on a paid account.

Recompute coverage offline from multiple capture artifacts with Node 22.

```sh
node scripts/audit-nba-balldontlie.mjs replay .cache/nba-book-replay /path/to/capture-1.json /path/to/capture-2.json
```

An independently sourced Fanatics reference file can be passed as an additional JSON array. Each side needs `book`, `market`, `period`, `kind`, `date`, `gameId` (ESPN), `player`, `team`, `observedAt`, `tip`, `line`, `lineKind`, `side`, `price` and `referenceSource`. Use `over_under` with `over`/`under`, or `milestone` with `yes`/`no`. Record `main` only when the book confirms it.

## December 1 quote results

The initial eight-game capture yielded 5,977 DraftKings sides and 160 Fanatics sides. The marketed thresholds and odds remain distinct in the downloadable `capture.json`. The independent DraftKings denominator covers the core full-game markets. Fanatics, steals, blocks, and the short-period props had no independent offer denominator in this capture.

| DraftKings market | Reference sides | Exact identity | Exact price among matches | Updated within five minutes |
| --- | ---: | ---: | ---: | ---: |
| Points main | 222 | 214 (96.4%) | 214/214 (100%) | 214/214 |
| Rebounds main | 208 | 204 (98.1%) | 204/204 (100%) | 204/204 |
| Assists main | 168 | 160 (95.2%) | 158/160 (98.8%) | 160/160 |
| Threes main | 176 | 172 (97.7%) | 170/172 (98.8%) | 172/172 |
| Points milestones | 929 | 910 (98.0%) | 852/910 (93.6%) | 910/910 |
| Rebounds milestones | 1,010 | 994 (98.4%) | 955/994 (96.1%) | 994/994 |
| Assists milestones | 683 | 674 (98.7%) | 609/674 (90.4%) | 674/674 |
| Threes milestones | 541 | 528 (97.6%) | 509/528 (96.4%) | 528/528 |

Subsequent captures of the same slate varied. At 5:51 p.m. Eastern rebounds main lines matched 180 of 184 sides, with 170 of 180 matching prices (94.4%). The December 2 slate listed 11 games. BALLDONTLIE returned zero player-prop rows for it in the paired capture. Zero book-market cohorts cleared the gate.

Run artifacts [first quote capture](https://github.com/daboli69/GOING/actions/runs/46761216217) and [paired quote and endpoint audit](https://github.com/daboli69/GOING/actions/runs/46764071276).

## NBA endpoint coverage and decision times

The NBA GOAT account returned HTTP 200 for all 142 sampled requests and populated 135. Seven player play-type variants returned no rows for the sampled player and season. An empty sample gives no coverage estimate. The `nba-endpoints.json` artifact includes the request parameters, time, number of records, pagination flag and observed field types, including nested fields.

| Data | Scope and history | Pregame use |
| --- | --- | --- |
| Games, teams and players | Provider documents NBA game history from 1946, with selected game fields arriving in later seasons | Scheduled tip and dated identities. Pair historical players to teams through the dated roster or box. |
| Game stats, box scores, quarter stats | Recent full-game and quarter samples populated | Completed prior games may supply form. Use official finals for outcomes, participation and DNP. |
| Tracking, shot defense, shooting splits, lineup stats and defender matchups | Provider documents variable coverage from 2018–19, generally hours to a day after completion | Prior completed games only. Respect publication lag when rebuilding pregame features. Potential assists, contested rebound chances and shot zones are candidate inputs. |
| Shot charts and play-by-play | Recent shot charts populated. Provider documents play-by-play from the 2025 season. Sample play-by-play includes period, game clock, wall clock and player participants. | Prior games for context. The target game's data can verify outcomes, quarter participation and substitutions. |
| Actual and projected lineups | Actual lineups from 2025–26, available after tip. Projected lineups provide status and `updated_at`. | Only a stored projected lineup whose update and observation preceded tip. Keep uncertain statuses provisional. |
| Player injuries and active players | Recent samples populated. The injury sample included status and return date, with no publication timestamp in those rows. | Use archived pregame observations. The current response cannot reconstruct historical injury knowledge. |
| Advanced stats, averages, standings and leaders | Advanced v1 and averages from 1996. Advanced v2 from 2015. | Lag historical games. Today's season aggregates leak future results when used for past games. Rebuild them from eligible games. |
| Live and opening game/player odds | Player-prop live capture is transient. Opening prop odds cover the latest completed and ongoing seasons where available. | Use quote observation times. An opening price cannot verify a later sportsbook offer. |
| Contracts and daily fantasy | Contracts, DFS slates, slate details and draftables returned data | Research inventory. DFS prices have different units and market rules. |

Source [BALLDONTLIE NBA API and field definitions](https://nba.balldontlie.io/).

## Ranked new markets

These are research priorities. Opening replay outcomes are box-score hits and misses. Book-specific voids require the applicable sportsbook rules and, when called for, evidence of why a player left. GOING keeps that settlement distinct from a statistical outcome.

| Rank | Market | Quote and settlement evidence | Next leakage-safe test | Verdict |
| ---: | --- | --- | --- | --- |
| 1 | Points + rebounds + assists | 16 Fanatics live sides. The 27.5 Ivica Zubac offer was reported at −105/−125. The six-game pilot joined 22 of 24 opening sides to an official final. | Compare an empirical joint PRA distribution to GOING's existing form approach. Test lagged potential assists, rebound chances and minutes from timestamped lineups. More paired offers are required. | Research candidate |
| 2 | Steals and blocks | DraftKings had both milestones and over/unders. The opening pilot joined 274 of 303 steals sides and 104 of 137 blocks sides using official box totals. | Fit a minutes-conditioned, shrunk count model with prior pace, opponent turnovers and rim volume. Hold out later slates and score sparse outcomes. | Research candidate |
| 3 | Double-doubles | Fanatics returned 72 live yes sides in the later capture. The opening pilot joined 57 of 64 sides using official points, rebounds, assists, steals and blocks. | Estimate joint category outcomes from the same historical game. Benchmark against a simple minutes-weighted historical rate. Require independent price and injury-rule checks. | Research candidate |
| 4 | First-quarter points, rebounds and assists | Later DraftKings capture returned 620, 190 and 95 milestone sides respectively. Official quarter data and substitutions are required for the period outcome and participation check. | Validate quarter totals against official play-by-play, then compare a starter and opening-minutes baseline on later slates. | Research candidate |
| 5 | First-three-minute props and triple-doubles | DraftKings returned first-three-minute markets and Fanatics returned ten triple-double yes sides. Event timing and rare-event sample size are the primary gaps. | Check the boundary clock and book participation rules for the timed props. Accumulate distinct games and positive outcomes for triple-doubles. | Needs more data |
| 6 | Points + rebounds, points + assists, rebounds + assists | Documented provider types, with no offers for these in the captured two-book sample. | Build contemporaneous price and official component archives. | Needs more data |

DraftKings milestones for the existing four props remain separate from verified standard lines. Their prices varied across observations, and none passed the two-slate gate. No probability model improvement was measured. A future model pilot should freeze exact quote sides, fit on earlier slates, and report paired Brier and log loss with slate-level uncertainty on untouched later games.

## Production gate and offline replay

The draft uses GOING’s existing capture, Pages and tracker pipeline. It publishes verified prices only for markets with an admission record and a fresh, exact, independently classified offer. The admission file starts empty. Selecting a book does not substitute a different book's quote. The existing GOING sources remain a separate choice. The API supplies leg quotes, so GOING labels combined odds and returns as estimates.

The bounded historical audit sampled six games on November 27 and 28. It matched games by teams and tip, joined opening offers to the dated player box and checked 744 NBA box-score values. All 744 agreed. Of 5,838 opening sides, 4,016 joined to a gradeable final. The rest included period markets without a verified period outcome, players without a confirmed appearance, and opens at or after tip. The offline run reproduced all 5,838 join decisions. Final-game facts supplied results only.

```sh
node scripts/audit-nba-balldontlie.mjs replay-opening .cache/nba-opening-check /path/to/opening-replay.json
```

Source [NBA official games and box scores](https://www.nba.com/games?date=2026-11-28) and [Fanatics basketball settlement rules](https://sportsbook.fanatics.com/legal/pa/house-rules/).
