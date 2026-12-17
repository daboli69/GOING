# Building Fanatics NBA Jackpot entries for the best chance to win

Study date: 2026-12-16. Question: for an entry of 3 or more NBA player props at +2000 or longer, which way of
building the ticket gives the highest real chance to win? Builder legs, more legs, a longshot, same-game legs, or
something else?

## The constraint that decides everything

At +2000 or longer, a ticket's chance is capped by its price. A fair +2000 ticket wins 1 time in 21 however it is
built. A real ticket's chance is

    (1 / combined odds) × product over legs of (fair chance / chance implied by the price) × correlation factor

so only three things can raise it: legs Fanatics prices longer than fair, positive correlation Fanatics doesn't
charge for, and less waste (fewer legs, combined odds close to +2000). Each section below measures one of these.

## 1. What Fanatics charges by price band

Raw material: Fanatics' full NBA prop board (6,587 offers) and Kalshi's NBA prop ladders, captured at the same
minute on 2026-12-16 (12:11 UTC) through the odds API and Kalshi's public API. Fair chance = Kalshi's midpoint,
using only strikes with a spread of 4¢ or less (1,352 Fanatics offers matched). The midpoint was checked against
results on GOING's graded legs (`midcal.py`): it matched outcomes within noise in every band.

| Fanatics price | Offers | Fair ÷ implied | Win chance lost per unit of ticket price |
|---|---|---|---|
| −1000 or shorter | 112 | 0.946 | 0.96 |
| −999 to −500 | 102 | 0.933 | 0.50 |
| −499 to −300 | 94 | 0.932 | 0.32 |
| −299 to −150 | 164 | 0.932 | 0.18 |
| −149 to +149 | 243 | 0.933 | 0.10 |
| +150 to +249 | 148 | 0.911 | **0.087** |
| +250 to +399 | 145 | 0.866 | 0.10 |
| +400 to +999 | 238 | 0.779 | 0.13 |
| +1000 or longer | 106 | 0.632 | 0.16 |

Interval half-widths on the ratios are 0.003 to 0.03. Every other sportsbook on the same board shows the same
shape (`fanatics-vs-kalshi-2026-12-16.json`).

The last column is the one that matters. A +2000 ticket needs 3.04 units of log price. A builder leg at −1000
gives up about 5% of its chance, the same as a +200 leg, but adds only a tenth of the price, so a ticket needs
many of them. Per unit of price, builders cost 3 to 10 times more win chance than legs from +150 to +250.

**Builder legs lower the chance to win.** The most efficient legs are priced from about −150 to +400, best from
+150 to +250.

GOING's graded legs (108,443 from Nov 13 to Dec 16) agree on the books with outcomes. DraftKings' alternate Overs
hit 4% to 6% less often than their price implied in every band, builders included. Kalshi's asks were close to fair
from −1000 to +149, and longshots fell short (+1000 or longer: 0.82).

## 2. Correlation

Raw material: the same graded legs, every pair of Kalshi Overs (−1000 to +400) in the same game, one strike per
player and stat (`cohit.py`). The figure below is how often both legs hit, divided by the product of their prices.
Intervals resample whole games.

| Pair | Pairs | Both hit ÷ prices |
|---|---|---|
| Opponents, any stats | 131,634 | 0.97 to 0.98 (intervals include 1) |
| Teammates, different stats | 85,494 | 0.979 [0.939, 1.021] |
| Teammates, same stat | 28,685 | 0.947 [0.912, 0.988] |
| Same player, different stats | 14,534 | 1.138 [1.086, 1.185] |

The only positive correlation is within one player (his points and threes: 1.48). Fanatics will not parlay two
props from the same player. Different players in the same game hit together no more often than independent prices
imply, and teammates on the same stat do worse. Same-game entries gain nothing, and if Fanatics reprices
same-game tickets they cost more. **Use cross-game legs, and avoid two teammates on the same stat.**

## 3. Construction rules compared on the same nights

Each rule builds its best ticket every night: cross-game legs, one leg per player, 3+ legs, +2000 or longer. The
search is exact (`backtest.py`: a dynamic program over games, with combined odds rounded down so +2000 is never
overstated).

**Fanatics' real board, 2026-12-16** (fair chance from Kalshi at the same minute):

| Rule | Chance | Legs |
|---|---|---|
| Best ticket (any prices) | 5.04% at +2042 | 3, priced +110 to +240 |
| Exactly 3 legs | 5.04% | 3 |
| Exactly 4 legs | 4.96% | 4 |
| One longshot (+400 to +1500) | 5.03% | 3 |
| 5 or more legs | 4.87% | 5 |
| Builder-heavy (all but one leg −300 or shorter) | 4.36% | 5 |

**22 past nights, Nov 17 to Dec 15** (Kalshi legs priced as Fanatics priced comparable legs on 12-16, outcomes real):

| Rule | Chance | vs best | Won (expected) |
|---|---|---|---|
| Best ticket = exactly 3 legs | 3.71% | 1.000 | 1 of 22 (0.82) |
| Exactly 4 legs | 3.64% | 0.978 | 1 (0.80) |
| 5 or more legs | 3.46% | 0.931 | 0 (0.76) |
| One longshot | 3.42% | 0.920 | 0 (0.75) |
| Builder-heavy | 2.91% | 0.784 | 1 (0.64) |

The modeled prices depend only on each leg's fair chance, so this backtest tests the measured curve rather than
leg-by-leg pricing. That is why the best ticket comes out the same every night. A version on real DraftKings prices
could build every rule on only 2 nights: the tracked DraftKings legs are almost all favorites.

**Realized wins cannot separate the rules.** Telling a 3.7% ticket from a 2.9% one at 95% confidence and 80% power
takes about 7,800 ticket-nights per rule. That is decades of one ticket a night. The comparison has to rest on the
leg-level measurements above, which use tens of thousands of legs.

## 4. Legs Fanatics underprices

On the 12-16 board, the best real ticket had a 5.04% chance at +2042, above the 4.67% a fair +2042 ticket has.
Its three legs were each priced slightly longer at Fanatics than Kalshi's midpoint. This is the only lever that can
beat 1 in 21, but one morning snapshot cannot show it is real rather than a Kalshi quote Fanatics had not followed
yet. Fanatics' pregame prices were never archived: the odds API keeps a finished game's props for about a day, and
then only their in-game prices. GOING now archives Fanatics' NBA board on every deploy
(`scripts/archive-fanatics-nba.mjs`, tracker `fanatics-nba-props-YYYY-MM-DD.json`). Forward test B below decides
whether those edges are real.

## 5. Matchups and form

Question: do players with good matchups hit more often than their price says? Ten signals, defined before looking,
each favorable against unfavorable, on 42,237 graded Kalshi Overs (`matchup.py`). Measure: hits ÷ fair chance.
Discovery Nov 13-30, confirmation Dec 1-16, Benjamini-Hochberg at 10%.

| Signal (favorable vs unfavorable) | Nov difference | Dec difference [95%] |
|---|---|---|
| Opponent's defense vs his position | +0.013 | −0.013 [−0.077, +0.058] |
| Opponent's defense vs his player type | +0.002 | +0.019 [−0.049, +0.094] |
| Reads favor the Over | +0.004 | +0.002 [−0.043, +0.049] |
| Two or more teammates out | −0.004 | −0.031 [−0.106, +0.047] |
| Recent minutes rising | −0.067 | −0.002 [−0.087, +0.095] |
| Season average above the line | −0.019 | +0.010 [−0.123, +0.148] |
| Last-10 hit rate above the price | −0.016 | +0.058 [+0.014, +0.101] |
| Fastest pace | −0.001 | −0.048 [−0.101, +0.002] |
| Highest game total | +0.004 | −0.041 [−0.087, −0.003] |
| Close game | −0.014 | −0.041 [−0.096, +0.046] |

None confirmed: no signal was positive in both halves with an interval above zero. Last-10 form reversed sign
between halves. The sharper prices already include matchups. That is also how the page uses them: a good matchup
Fanatics hasn't priced in shows up as Kalshi or DraftKings pricing the leg shorter than Fanatics, which raises the
leg's chance on the page.

So matchups break near-ties instead of overriding price. Among tickets within 2% of the best chance, the page picks
the one whose legs have the most favorable reads (defense vs position, defense vs type, reads, season average vs
line), shows each leg's reads, and says when it chose a ticket for its matchups and what that cost.

## What changed on the page

1. Jackpot leg chances now use each book's measured price curve (`bookChance` in `site/market-chance.mjs`),
   replacing one flat margin. The old margin assumed a −1000 leg gives up 0.5% of its chance and a +1000 leg 4.5%;
   at Fanatics the measured figures are 5.4% and 37%. Builder legs had looked almost free, so tickets were padded
   with them. On 12-16 the page's top ticket went from four legs, one a −400 builder, to three plus-money legs.
2. The ticket search was already set to maximize chance at +2000, cross-game when no shared history exists, one leg
   per player, landing near +2000. With honest leg chances it now picks the efficient legs on its own.

## What could not be measured

- **How Fanatics prices a same-game ticket.** Only its betslip shows this, and GOING does not log in. A 10-minute
  manual check: put the same three legs in the betslip once as a same-game parlay and once mixed with other games,
  and note the combined odds. Correlation offers nothing to gain here (section 2), so this matters only if same-game
  tickets are allowed and priced generously.
- **Whether Fanatics' apparent edges hold up**, until the archive has a few weeks of data (test B).
- **How many entrants share the pool**, which sets an entry's FanCash value but not its chance to win.

## Forward tests (fixed 2026-12-16, before any archived data)

See `PREREG.md`.

## 6. December 16 review: league-wide night effects

On the first live promo night the page's entries leaned on rebound Overs (15 of 25 legs) and 7 of 25 legs hit. League-wide,
rebound Overs hit 80% of what their prices implied that night (787 graded legs), against 97% on a typical night. Points
(95%), assists (93%) and threes (103%) were normal. Several misses also came from blowouts cutting minutes (131-96,
109-86).

Night-to-night swings in how often Overs hit versus their prices, beyond chance (Nov 13 - Dec 16): rebounds about ±5.1
points per leg, points ±2.6, threes ±2.4, assists ±1.2. Rebound legs in different games therefore move together.

Within a ticket this helps slightly (three rebound Overs hit together a little more often than the product of their
chances); across entries it hurts (rebound-heavy entries miss together). The two nearly cancel: a rebound-stacked set's
chance that at least one entry hits is within a few percent of the independent figure, but its results are streakier.
The entry plan now simulates these night effects, picks each next entry to raise the chance at least one hits the
most, considers candidates without the stat the set already leans on, and shows the stat mix.
