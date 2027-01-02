# Build spec: Tonight's Picks

Status: written January 2, 2027. PR 1 and PR 2 are live. PR 3 is built and waits for review; the sections below describe both as built. Code references are to `main` at `52f0d609`.

## What this is for

A visitor should open GOING, see at most three bets worth considering, know why each one is there and the lowest price to take, place it, and save it. Today the homepage's first screen has no bet, and Tonight can say "Nothing open right now" while +EV Bets has dozens.

It has six parts. They ship as five pull requests, each useful alone and each easy to undo.

| PR | Parts | Visible? |
|---|---|---|
| 1 | NHL lineup count, "Why this leg?" placement | Yes, small |
| 2 | The rule that picks up to three bets, and its log | No |
| 3 | Pick cards on Tonight and the homepage, with the record | Yes, the main change |
| 4 | Warning on parlay legs GOING leans strongly against | Yes |
| 5 | Saving a parlay as one bet | Yes |

## Limits

- No new odds requests. Everything comes from prices GOING already holds on its Worker.
- No change to prediction models, the +EV rule (`RULES` and `agree` in `scripts/plus-ev.mjs`), Book Lag, alerts, or any running forward test.
- No change to existing records. New data goes in new files or new fields.
- Page addresses, menus and the visual style stay as they are.
- Out of scope: accounts, payments, the menu redesign, one win chance across the NBA pages, and the shorter phone Tracker.

## Part 1: The selection rule (PR 2)

New file `site/tonight-picks.mjs`. Pure functions only: no page, no storage, no `S.f`. This follows the rule in `AGENTS.md` that picks never depend on a page.

### Who can be picked

A bet qualifies when all of these hold:

1. It is in the current +EV list with `agree: true`, which is what the site calls Strong.
2. It is already tracked: its `ref` is in `tracked`, not `refused`, with the same line. So it was Strong in two checks in a row, and its result will be settled. The book may change, because the result does not depend on it.
3. It is NBA or NFL. College bets have a separate record and cannot be priced live by `ask()`.
4. Its game is today in Eastern Time and has not started.
5. The player is not `questionable`.

### Which three

```js
// The sharp market that likes the bet least, in wins per 100 above what the price needs.
export const gap=r=>Math.min(...Object.values(r.by))-implied(r.american);
export function topPicks(feeds,{now,held=[],most=3}){ /* returns rows with ref, feed order independent */ }
```

- A bet already on the list keeps its place while it still qualifies. This stops the list from reshuffling every minute.
- Free places go to the qualifying bet with the largest `gap`. Ties go to the earlier start, then `ref`.
- One bet per game and one per player.
- Fewer than three is normal. Never fill a place with a bet that does not qualify.

`gap` is used instead of EV because EV per dollar favors long shots. In the saved record of 191 Strong bets, 33 were longer than +250. This order has not been tested, so the page must not claim that these three are better than other Strong bets.

### Where it runs

It runs in `evSender` in `scripts/plus-ev.mjs`, after `tracked` is updated. It must run once in the loop and not in each browser, or what visitors saw and what was recorded would differ.

- Keep the latest `rows` and `updated` for NBA and NFL in the closure. Leave a sport out when its list is more than 15 minutes old, as the page does.
- Add one field to the NBA and NFL files sent to the Worker:

```json
"top": {
  "at": "2027-01-02T23:10:00.000Z",
  "now": ["goingev-..."],
  "log": [{"ref":"goingev-...","sport":"nba","at":"...","book":"Fanatics","line":24.5,"american":-110,"limit":-122}]
}
```

- `now` is the current list, for both sports together. `log` gains one entry the first time a `ref` enters the list and is never edited. Keep entries three days: the record copies them with every refresh, and pages need only today's.
- Both files carry the same combined list. Readers use the one with the newer `top.at`.
- After a restart, read both files back first. If one cannot be read, send the +EV list as usual with the last `top` its own file had, and try again at the next check.
- If a list does not go out, take back what it added to the log, because nobody saw it.
- Wrap the call so that an error logs a warning and sends the file with the last `top`. It must never stop the +EV list, tracking or alerts.

The Worker stores these files as sent, so it needs no deployment. The loop is a long-running job: new code starts with its next run.

### The record

- `scripts/alert-record.mjs` copies `top.log` into a new file, `tracker/top-picks.json`. It merges by `ref` and keeps the first entry. A damaged file is left as it is with a warning, and the rest of the record goes on. `tracker-store.sh` already saves every JSON file in that folder.
- Results come from `tracker/ev-record.json` by `ref`. Units use the price in the log, which can differ from the tracked price.
- `evRecord` gains one field, `top: tally(...)`. All existing numbers must stay identical.
- The record starts on the day PR 3 goes live. `topSince` in `site/tonight-picks.mjs` holds that moment. It is `null` for now, so every entry is a trial and nothing counts.
- Write the rule and the start date to `research/sharp-books/TOP-PICKS.md` before the first counted pick. It is exploratory: every pick is also in the Strong test, so it is not independent evidence. A changed rule starts a new record.

## Part 2: Pick cards (PR 3)

### Where

- **Tonight:** first section, above "Your bets". `loadTonight` also loads the +EV feeds. If they fail, the other sections still load.
- **Homepage title:** one line says how many picks are open and jumps to them, because the game panel fills a phone's first screen.
- **Homepage:** directly under the title and its buttons, above "Build My Parlay". Same cards, same data.
- "Picks still open" on Tonight becomes "Book Lag picks still open". Its empty message is otherwise correct and stays.

The card code goes in a new file, `site/tonight-picks-view.mjs`, used by both pages. It draws the bets named in `top.now`, in that order, with the details from `rows`. It never chooses or sorts bets itself. Load only the NBA and NFL feeds and `ev-record.json`. Refresh every three minutes on Tonight and with the existing five-minute check on the homepage. The homepage must draw without waiting for the feeds, with space held so that nothing jumps.

### One card

```
Jalen Example Over 24.5 points
NBA · NYK @ BOS · 7:30 PM ET

[Fanatics -110] [+]     [DraftKings -118]
Worth taking down to -122.

Kalshi 58%, Novig 57% and Pinnacle 57% all put this above the 52% that -110 needs.
```

(The names and numbers are examples.)

**Price to stop at.** The lowest price at which the bet would still be Strong:

```js
const p=Math.min(...Object.values(r.by))-.02;      // RULES.agreeGap
const limit=p<.5?Math.ceil(100*(1-p)/p):-Math.floor(100*p/(1-p));
```

This is stricter than the Fair Odds column on +EV Bets. At fair odds a bet returns nothing on average, so that is not a price to recommend. Rounding always goes toward the better price for the bettor. Export `.02` from one place, so the page and the rule cannot drift apart.

**Reason.** One sentence, built from `by` and `american`. Name only the markets that are in `by`. With two markets, say "both". Use whole percentages, unless rounding would make a market look equal to the price; then use one decimal.

**Both prices.** `drawBet` in `site/bet-slip.mjs` already shows the other book, but only when it pays at least 1 more win per 100. Add two options to `bet()`:

- `both: true` always shows the other book when it has the same line.
- `limit` adds "below -122" in muted text to a price that is too low.

Every other page keeps its current output. Both prices come in the one answer the page already asks the Worker for. If the other book has no such line, say what its line is, or that the bet is not up there.

### Above and below the cards

- Heading: **Tonight's Picks**. Badge: **Promising, Not Proven**, in the existing evidence style.
- Status: "Checked at 6:42 PM ET".
- Below the cards: "Record of these picks since [date]: 4-3, +0.6 units." Then: "All Strong bets since December 29: 77-79, +4.5 units." Both are filled from the data. Before the first result: "No results yet."
- While a record has fewer than 20 games: "Too few to judge."
- Link: "See all +EV bets and the full record".

### States

| State | What shows |
|---|---|
| 1 to 3 picks | Those cards only. No empty places. |
| None open, games still ahead | "No pick right now. A pick appears when at least two sharp markets beat a book's price." Then today's earlier picks. |
| All games started | "Tonight's games have started." Then today's picks. |
| No games today | "No NBA or NFL games today." |
| One sport's list is over 15 minutes old | Picks from the other sport, plus "No fresh NBA prices since 6:41 PM ET." |
| Both lists are old, or the Worker fails | "Prices could not be checked." No cards and no claim that nothing is open. |
| Book price moved below the limit | The card stays until the next check, marked "Price moved. Not worth taking now." |
| Started | The existing "Started" chip. The pick moves to the earlier list. |

**Earlier today** lists the day's entries from `top.log`: the bet, the price when picked, the price now if the Worker has one, and one status:

- **Still good**: qualifies at the last check, but another bet has the place.
- **No Longer Qualifies**: missing from the last list, or there without `agree`.
- **Started**, **Hit**, **Miss**, **Push**.

Do not write "withdrawn" or "gone" for a missing bet. A failed capture is never a withdrawn line. If a sport's list is old, the status is "Not checked since 6:41 PM ET".

### Inside a card

"Why it qualified, and the numbers" opens to the conditions the bet met, each market's chance and lead, the fair odds, and when the price was read. For NBA props it also loads GOING's own projection and prop lean, including when the lean disagrees. That part is labeled as background: it plays no part in the pick.

## Part 3: Parlay legs GOING leans against (PR 4)

Warn first. Do not change which legs are picked.

**Build My Parlay** (`site/home-parlay.mjs`)

- `nudge` also returns `against`: true when `Math.abs(x.lean)===2` and the lean points to the other side.
- `legPool` stores `against` on the leg. Do not add it to `signs`: the color rule there matches the word "Lean" and would draw the warning in green.
- The leg shows a red badge, "GOING Leans the Other Way". The existing "Swap Leg" button is the fix.

**Suggested Parlays** (`site/nba-parlay-maker.mjs`)

- Each leg already carries `lean` and a note. Add a count above the ticket: "2 of 4 legs go against a strong GOING lean. Swap them or keep them." Show it only when the count is above zero.

**Help text, both:** "GOING's lean already moves each leg's chance by up to 3 in 100. It is not proven against Fanatics prices."

Only NBA props have leans, so NFL and game-line legs show nothing.

**Swapping by itself is a later decision.** First replay past tickets from `research/stat-leans` data: build each with and without strongly opposed legs, at the same payout target, and compare predicted with actual hit rates. Turn it on only if tickets without those legs hit more often by more than luck explains, with each night counted once.

## Part 4: Save a parlay as one bet (PR 5)

Today the homepage parlay cannot be saved, and a slip with several legs becomes separate single bets.

**Buttons**

- Homepage parlay: "Save Parlay", beside Copy Ticket.
- Slip with two or more bets: "Save as One Parlay" (primary) and "Save as Separate Bets".
- Slip with one bet: "Save to My Plays", replacing "I placed these: save to My Plays".

**What is stored**, in the same `plays` list in this browser:

```js
{kind:'parlay', id:'parlay:'+legKeys.sort().join('~'), sport:'parlay', market:'Parlay', title:'4-leg parlay',
 date, game:null, side:'', line:null, odds:412, provider:'Fanatics', legs:[playOf(...), ...]}
```

- `date` is the latest leg's date. `odds` is the combined price shown when saved, or null when legs share a game, because the book prices those itself.
- `playKey` works unchanged, because the legs are in `id`. Backup and restore also work unchanged.

**Grading** (`graded` in `site/app.mjs`)

- Branch on `kind` before `seasonFor`, which does not know the sport "parlay".
- Where My Plays chooses season files to load, add the sports and dates of the legs.
- Any leg lost: Lost. All legs won: Won. Pushed legs are ignored, and all pushed is Push.
- Otherwise Pending. If the only legs left cannot be graded, such as college, show Tracked.
- When a leg pushed, show "A leg pushed, so your book pays less than +412".

**My Plays** shows one row, "4-leg parlay", that opens to the legs with a result for each. Tonight's "Your bets" includes a parlay when any leg plays today.

Storage stays in the browser. Say so beside the button: "Saved in this browser only."

## Part 5: Two small fixes (PR 1)

**NHL lineups.** The homepage showed "13 of 10 teams" because the count includes teams that do not play today. In the manifest line of `scripts/live.mjs`, count only teams on today's slate:

```js
new Set((slates.nhl[today]||[]).flatMap(g=>[g.a,g.h]).filter(t=>lineups[t])).size
```

Keep `null` when the slate shown is not today's. Do not change the saved lineups file.

**"Why this leg?"** In `site/nba.mjs`, move `legEvidenceButton` from the Evidence column to the player's cell and remove that column. It currently sits about 440 pixels off the right edge at 1440 wide. Keep the button off rows without a line, as now. The Assists table keeps its own layout.

## Tests

Add to the existing suite (`npm test`). Required cases:

- **Rule:** each of the five conditions fails alone; one per game and per player; a held bet keeps its place against a larger `gap`; ties are stable; feed order does not matter; fewer than three stays fewer.
- **Price limit:** favorites, underdogs and the change at 50%. The limit still meets the 2 per 100 rule, and one step worse does not.
- **Loop:** an error in `topPicks` still sends rows and `tracked`; a restart keeps the log; an entry is never edited; the number of provider calls is unchanged.
- **Frozen test:** for a fixed input, `rows`, `tracked` and every existing field of `evRecord` are identical before and after.
- **Record:** first entry wins on merge; a damaged file is not overwritten; trial entries are not counted; units use the logged price.
- **Page:** every row of the states table, for both pages. No pick text appears when both lists are old.
- **Slip:** `bet()` without the new options gives exactly the output it gives now.
- **Parlay warning:** only strong leans on the other side; the same legs are picked as before.
- **Saved parlay:** every grading outcome, a push, mixed sports, backup and restore, and the same parlay saved twice.
- **Lineups:** a team outside the slate is not counted.

Check both pages by hand at 1440 and on a phone-sized screen, in light and dark.

## Done means

1. On a phone, the first pick or the plain "no pick right now" line is visible on Tonight without scrolling, and on the homepage within one short scroll.
2. Each card answers what to bet, where, at what lowest price, and why, without opening anything.
3. Every counted pick in `tracker/top-picks.json` was on the list visitors saw, and every pick visitors saw is in the file.
4. Provider requests per day do not rise.
5. The Strong record is unchanged by the release.
6. Five people who have not seen the page can each name one bet and its lowest acceptable price within 30 seconds. This needs real people; nothing in the code can show it.

## Release order and undo

1. PR 1 at any time.
2. PR 2, then watch it for at least one full evening. Compare the log with the saved lists. Nothing counts yet.
3. PR 3 sets the start date (`topSince`). Undo by reverting it: the log continues unseen, and the gap in what visitors saw is noted in `TOP-PICKS.md`.
4. PR 4 and PR 5 in either order. After undoing PR 5, a saved parlay must still show as a plain row, which is why it keeps a title, date, sport and market. Test this against the code before PR 5.

Each visible PR adds its item to `site/updates.mjs` in the same commit. Suggested text for PR 3: `['New','Tonight now opens with up to three picks: the bet, the price at both books, the lowest price worth taking and the reason. Their record is shown beside them from day one. Promising, not proven.','tonight.html']`. PR 2 is internal and adds none. Log all five in `docs/handoff/PROGRESS.md`.

## Risks

- **Few picks late.** Most Strong bets were found between noon and 8 PM ET, half of them 5.5 hours or more before the start. Late visitors will often see "No pick right now". That is honest, and "Earlier today" carries the page.
- **People will read three picks as the best three.** The badge, the separate record and the wording exist for this.
- **Worker use.** Each homepage view adds two reads. The free plan allows 100,000 requests a day. Check the count a week after PR 3.
- **Small record.** At three or so picks a day it takes months to say anything. Do not use this record in marketing before it meets the same bar as the Strong test: t of 3 with at least 20 games.

## Decisions for the owner

The spec uses the first answer in each row unless you say otherwise.

| Question | Default | Alternative |
|---|---|---|
| How many picks at once? | 3 | 5, with a longer page and a faster-growing record |
| Homepage position | Above Build My Parlay | Below it |
| Long shots | Allowed if they qualify | Leave out prices longer than +250, an untested filter |
| Legs GOING leans strongly against | Warn only | Swap by itself after the replay test |
