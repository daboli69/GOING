# Source Tracker

GOING grades outside picks (handicappers, model accounts, anyone) on three things:

- **Closing line value (CLV):** the closing price on both sides with the margin removed, then the expected profit
  per unit at the price the source posted. A source that beats the close is showing skill within a few hundred
  picks; a win-loss record takes seasons to say the same thing.
- **Results:** record, units and return per unit, with intervals that resample whole dates.
- **Calibration:** when a source states a probability, how often those picks actually hit, and its Brier score
  against the one implied by the price.

NBA player props (Points, Rebounds, Assists, Threes) are graded automatically from the GOING UP leg tracker: the
stat from ESPN finals and DraftKings' last pregame price on the same line as the close. Everything else uses the
result and closing prices you type into the sheet.

## Setup (once, about two minutes)

1. Create a Google Sheet and import `research/sources/source-picks-template.csv` (File > Import > Upload). Delete
   the two example rows.
2. File > Share > Publish to web. Choose the sheet tab and **Comma-separated values (.csv)**, then Publish. Copy the
   link: it starts with `https://docs.google.com/spreadsheets/d/e/` and ends with `output=csv`.
3. In PowerShell on any computer with the GitHub CLI signed in:

   ```powershell
   gh variable set SOURCE_SHEET_CSV -R daboli69/GOING --body "PASTE-THE-LINK"
   ```

The next site refresh grades the sheet and the Source Tracker page (`sources.html`) shows the report. Publishing a
sheet makes it readable by anyone with the link, and the report is on the public site, so only track picks that are
already public.

## Columns

| Column | Required | Example | Notes |
|---|---|---|---|
| date | yes | 2026-12-16 | Game date (Eastern), YYYY-MM-DD |
| posted | no | 2026-12-16 14:05 | When the source posted it; useful for the news-timing study |
| source | yes | ExamplePicks | The account name; a leading @ is dropped |
| sport | yes | NBA | NBA, NFL, NHL, MLB, CBB, ... |
| market | yes | Rebounds | NBA props: Points, Rebounds, Assists or Threes. Others: Spread, Total, Moneyline, ... |
| event | no | SA @ CLE | |
| player | props | Jarrett Allen | Name as ESPN spells it |
| side | yes | Over | Over, Under, or the team |
| line | props, spreads, totals | 7.5 | |
| price | yes | -110 | American odds the source posted |
| book | no | DraftKings | |
| probability | no | 57% | The source's stated chance, if any |
| units | no | 1 | Stake in units, default 1 |
| result | non-NBA | W | W, L or P. NBA props fill this themselves |
| close_price, close_opp_price | non-NBA | -125, +105 | Closing price on this side and the other side; both are needed |
| notes | no | | |
| post_url | no | https://x.com/ExamplePicks/status/1866... | The post itself. GOING then takes the publish time from the link (exact to the millisecond), saves the original text, measures how Kalshi's price moved around it, and records the post even if it is later deleted. Fill the pick columns too when the pick is only in an image. |
| projection | no | 8.2 | A source's projected stat, if it gives one; GOING turns it into the fair price it implies at the line. |

## Patterns: register first, judge later

With several sources and many sports, markets and sides, some split will always look great by chance. A pattern
only counts once it is written down before the picks that judge it:

1. Add an entry to `research/sources/patterns.json`, for example
   `{"id": "EX-reb-unders", "registered": "2026-12-20", "source": "ExamplePicks", "filter": {"sport": "NBA", "market": "Rebounds", "side": "Under"}, "claim": "follow"}`.
   Use `"claim": "fade"` for a source you expect to be reliably wrong.
2. Only picks dated after `registered` count. The page shows the evidence before (for context) and after.
3. It is confirmed when 100 or more later picks have a close and the CLV interval sits entirely on the claimed side
   of zero (above for follow, below for fade). The commit history dates each registration.

Picks are entered by hand or from a source's own published lists. GOING does not scrape X, which its terms forbid.

## Sources as market signals

Rows with a `post_url` also feed the source-signals study (rules in `research/source-signals/PREREG.md`, code in going-labs): every post
is measured against Kalshi's minute-by-minute prices from 5 minutes before it through the close, at the delays a
follower would face (1, 5 and 15 minutes), and each source is labeled worth following, worth fading, useful only as a
filter, noise, or not decidable yet. The report is `REPORT.md` on the `source-ledger` branch, updated daily, with anonymized scorecards on the Source Tracker page, next to the dated ledger of every captured post. Paste the
link as soon as you see the post: the publish time comes from the link, but a post deleted before its link is saved
cannot be recovered, and only posts captured within 10 minutes get a paper follower order.
