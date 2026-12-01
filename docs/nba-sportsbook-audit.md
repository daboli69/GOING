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
