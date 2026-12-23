# Fanatics NBA Jackpot v3: price age, odds cushion, grading (Dec 23, 2026)

`replay.mjs`: Fanatics' real prices (tracker archive), Kalshi and DraftKings prices and results for seven nights, Dec 16 to 22, 55 games, 27,842 legs. Prices are read an hour before the night's first tip. Five tickets a night, one leg per game, no shared player. Not pre-registered: this was exploratory, on one week.

## What changed the page
**Old prices sink tickets.** Built from older Fanatics prices, then repriced at the current ones:

| Fanatics price used | Aim | Tickets under +2000 | Median real odds | Stated chance per ticket |
|---|---|---|---|---|
| current | +2000 | 1 of 35 | +2017 | 6.2% |
| 1 hour old | +2000 | 24 of 35 | +1933 | 6.3% |
| 90 minutes old | +2000 | 29 of 35 | +1837 | 6.7% |
| 4 hours old | +2000 | 30 of 35 | +1554 | 7.1% |
| 1 hour old | +2100 | 14 of 35 | +2042 | 5.9% |
| **1 hour old** | **+2200** | **8 of 35** | +2122 | 5.6% |
| 1 hour old | +2300 | 4 of 35 | +2191 | 5.4% |

So the page aims for +2200 (falling back to +2000) and drops Fanatics prices older than 90 minutes (it was 6 hours). 90 and not less, because the provider's updates are often 30 to 60 minutes apart.

**Grading.** 15 of 76 published legs (Dec 18 to 22) were lines only Fanatics posts. No tracked row matched them, so their nights could never finish. They are now graded from the player's actual stat: 61 of 61 checkable legs agree with the box score. A player who sat makes the entry lose, as the promo rules say.

## What did not hold up
* **Requiring an outside price.** Legs hit 0.95 of their stated chance with it and 0.96 without. The page prefers such legs anyway, because they can also be scored against a closing price, but it is not an accuracy gain.
* **Kalshi's midpoint instead of the current price curves:** log loss gain 0.07e-3 (t 0.2). Not used.
* **Legs Fanatics seems to underprice.** They looked strong until lines Fanatics had probably taken down were removed; then 18 legs were left. Not used.
* **Price-only tickets.** By book chance they always look better, because that is what they are chosen on. On results, 19 entries each: 0 won for both. The forward test compares them; the page's selection is unchanged.

The stated chances here (about 6%) are above the 4.8% a fair +2000 ticket has, because the search picks the legs that look cheapest. Expect less.

## Addendum to research/jackpot-v2/PREREG.md, part F
The selection rule changed on Dec 23, so the forward test restarts on Dec 24. No night had been completed. The verdict rule is unchanged: 30 nights, closing value and hits against stated chances. Legs with no outside price have no closing value and are left out of that average.
