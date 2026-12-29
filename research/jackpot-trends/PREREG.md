# What makes a +2000 NBA ticket hit more often, besides its price? Rules

Written 2026-12-29 before any result was read. Question from the user: trends for Fanatics NBA Jackpot nights, Wednesdays and Fridays above all, tied to spreads, totals, injuries, back-to-backs and the like.

A fair +2000 ticket wins 1 time in 21 whatever is in it. A trend only helps if legs with it win more often **than their price says**. So every trend has to pass two different questions.

## Test 1: does it happen? Nine seasons, no prop prices
- Regular seasons 2018-19 to now, box scores and closing spreads and totals. Players with 8 or more earlier games this season and 20+ minutes a game over their last ten.
- Stats: points, rebounds, assists, threes. For each, three lines set from the player's own average before the game: near the average, and about 0.6 standard deviations above and below it.
- Expected chance: logistic fit of the result on the distance from average to line and the size of the average, per stat, on 2018-24 only.
- Effect: Overs won minus expected, per 100, errors clustered by game. Found on 2018-19 to 2023-24, checked on 2024-25 to now.
- Holds up: same sign in both periods, and past 2.4 standard errors in both... after Benjamini-Hochberg at 5% within the older period.

## Test 2: does the price already include it? This season
- Every graded Kalshi and DraftKings leg GOING stored, Nov 13 to Dec 27, price needing 15% to 80%, at its last price before the tip. Overs and Unders apart.
- Baseline: a logistic fit of result on the price, per provider and side. Effect: won minus baseline, per 100, clustered by game.
- Reported for Nov 13 to Dec 5 and Dec 6 to 27 apart. Beats the price: same sign in both halves and past 2.4 standard errors over all nights.

## Trends tested (the same list in both)
Weekday (Wednesday, Friday, each other day). Games on the slate (5 or fewer, 9 or more). Spread size (under 3.5, 3.5 to 7, 7.5 to 9.5, 10 or more), favorite or underdog by 7.5 or more. Total 5 or more above or below the average of the last two weeks. Close and high-total together. Own back-to-back, opponent's back-to-back, both, third game in four nights, three or more days of rest. Home, away. Regular teammates out (one, two or more, a star, new today), the opponent's regulars out, the opponent's center out. The player back from an absence. Minutes rising or falling over the last three games.

## Test 3: whole tickets
- Random tickets from the same legs: three to seven legs, one per game, different players, combined price +2000 to +2600, all legs with the trend. Wins against wins at the baseline chances, errors by night. Same for all legs without any filter, on Wednesdays and Fridays and on other nights.
- Voids: a voided leg disqualifies the entry. Share of posted legs voided, by the same trends.

Anything found this way is one of many looks. Only trends that pass Tests 1 and 2 may be recommended as better than price, and those still need a forward test.
