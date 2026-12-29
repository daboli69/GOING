# Bet slip links

A visitor taps a price and the sportsbook opens with that bet filled in. Fanatics and DraftKings, NBA and NFL only.

## How it works

1. Every read of the odds provider asks for the books' own bet numbers (`includeBookIds`). It costs no extra request.
2. `scripts/bet-slips.mjs` turns a read into one small table per game and sends the games that changed to the
   `going-live-prices` Worker (`PUT /slips`, write key from `scripts/live-key.mjs`). It runs at each deploy, and inside the alert
   loop and NBA Live, so the numbers are as fresh as the last read. A failed send never stops the script that called it.
3. The page (`site/bet-slip.mjs`) asks the Worker for the bets on screen (`POST /bets`, 80 at most) and asks again every minute.
   `workers/live-prices/slips.mjs` finds each bet by player, line and side.
4. `site/bet-links.mjs` builds the link. GOING never opens or reads a sportsbook's site.

## Rules

- The full table is never published. The page can only ask about named bets (provider terms: no feed or mirror of its data).
- A bet at another line is never linked in its place. The page says "line is now X" or "not up now".
- Once a game has started, its bets show the page's own price and "Started", with no link: the book would open an in-game bet at another
  price. Only NBA Live (`live:true`) keeps its links.
- Old numbers give no link: three hours when the game is far off, one hour within six hours of the start, ten minutes once it has
  started. Each bet type has its own time, because the loops skip some (First basket, halves). A game is dropped eight hours after it starts.
- If the Worker stops answering, links go away after five minutes and the page's own prices come back.
- If the page's own price is from Fanatics or DraftKings, only that book is linked, with "was" when the price moved. Jackpot tickets
  always link Fanatics. For any other price, both books are linked.
- A parlay price is shown on the button only when every leg is from a different game.
- Teasers open as separate legs; the visitor picks "teaser" at the book.

## Adding a bet to a page

`bet({sport,player,market,side,line,tip,book,price})` for a price, `teamBet({...})` for a team line, `ticket(legs,{books})` for a parlay and
`gameBets(sport,away,home,{day,tip})` for a game's lines. `linePick(sport,away,home,{market,pick,tip})` is one side at
Fanatics' main line (Trends), shown before the game starts only. `slipTable(sport)` in `scripts/bet-slips.mjs` lists the bet types that have numbers.
