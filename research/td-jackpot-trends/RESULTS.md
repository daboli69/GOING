# Fanatics TD Jackpot trends: results

2026-12-29. Rules: `PREREG.md`. Code: `t1.py` to `t3.py`; `sit.py` counts the players who sat. The price history itself is not in this repository.

**Short answer:** bet on Sunday, after the inactive lists. Early prices were not better, and about one early ticket in four had a player who ended up sitting. The exception is a backup running back when the starter might miss the game. No matchup trend beats its price.

## Test 1: when to bet
63 games, November 27 to December 26, 2026. Players who played, Fanatics price +350 or shorter (the kind of leg a Jackpot ticket uses). Value is what the price pays times the fair chance at kickoff, from Kalshi.

| Before kickoff | Value at that price | Same players at 90 minutes | Difference (t) | Player sits | Any of 3 sits | +1000 ticket hits |
|---|---|---|---|---|---|---|
| 5 days | 89.5 | 92.0 | -2.5 (-1.7) | 9.1% | 25% | 4.9% |
| 4 days | 90.9 | 92.3 | -1.4 (-1.2) | 7.4% | 21% | 5.4% |
| 3 days | 91.3 | 92.4 | -1.1 (-1.3) | 6.5% | 18% | 5.7% |
| 2 days | 91.1 | 92.3 | -1.2 (-2.3) | 5.2% | 15% | 5.9% |
| 1 day | 91.5 | 92.4 | -0.9 (-2.1) | 2.9% | 9% | 6.4% |
| 6 hours | 92.9 | 92.3 | +0.6 (+1.9) | 3.0% | 9% | 6.7% |
| 3 hours | 92.4 | 92.2 | +0.2 (+0.8) | 2.5% | 7% | 6.7% |
| 90 minutes | 91.9 | 91.9 | 0 | 2.1% | 6% | 6.6% |
| 30 minutes | 92.2 | 92.4 | -0.2 (-0.9) | 1.0% | 3% | 6.9% |

DraftKings agrees and is clearer: -1.3 to -3.9 from one to five days out (t -2.1 to -4.2). Across all prices, one day before was worst at both books (Fanatics -2.4, t -4.6; DraftKings -2.6, t -6.0). At Fanatics, for these shorter prices, the gap by itself does not reach 2.4 standard errors. The claim is therefore "not better", with most of the cost coming from players who sit.

Actual touchdowns point the same way but are noisy: bets one to five days out returned 0.4 to 2.4 less per 100 than the same bets at 90 minutes, except at four days (+0.2).

Sitting is counted only for players whose price still moved after that moment. Some books' prices stay frozen in the feed after a player is ruled out. Counting those too gives 7% to 10% at every checkpoint, which overstates the risk late in the week. The hit column uses the value formula in the rules and assumes the three legs are independent.

### The exception: a backup running back
Hindsight first. When a priced running back ended up sitting (16 games), his backfield mates' Fanatics prices were worth 138 three days out, 117 two days out, 105 one day out and 92 at 90 minutes. For receivers and tight ends it was 97, 92, 89 and 90.

Without hindsight, taking every back whose priced teammate was listed Questionable on the final report: 16 players in 7 games, worth 143 two days out, 110 one day out and 86 at 90 minutes. The gain came entirely from games where the starter sat (136 to 331 two days out). When he played, the early price was worth 50 to 127, usually under 80. This is far too few games to be a rule. It is an idea to track, not a finding.

## Test 2: which spots score more
21,304 player-games, 2018 to 2026 (Week 16). Difference in touchdown chance against the player's own record, in extra scorers per 100. The newer period is compared with its own average, because scoring rose.

| Spot | 2018-23 (t) | 2024-26 (t) |
|---|---|---|
| Team expected to score 26+ | +4.8 (6.9) | +7.0 (5.7) |
| Favorite by 7+ | +6.2 (7.4) | +5.4 (4.0) |
| Running back, favorite by 7+ | +7.3 (4.6) | +6.8 (2.5) |
| Favorite by 3+ | +3.2 (5.9) | +3.9 (5.1) |
| Team expected to score 24 to 26 | +2.9 (3.5) | +2.5 (2.5) |
| Game total 47+ | +1.6 (3.1) | +2.3 (2.4) |
| Underdog by 3+ | -2.8 (-5.5) | -3.4 (-4.5) |
| Underdog by 7+ | -4.2 (-5.1) | -4.2 (-3.3) |
| Team expected to score 20 or less | -4.5 (-7.4) | -4.6 (-5.6) |
| Running back, underdog by 7+ | -5.0 (-3.1) | -8.7 (-3.9) |

Did not hold up: home, dome, wind, cold, short week, extra rest, division game, day of the week, kickoff window, December, scored last game, touches rising or falling, defense against his position. A weak touchdown defense and a missing second back were positive in both periods but missed the bar in the newer one.

## Test 3: does the price already include it?
Yes, as far as this season can show. Last pregame prices: Fanatics 768 and DraftKings 760 player-games (63 games), Kalshi 1,100 (93 games).

- Team expected to score 26+: Fanatics +6.0 (t 1.7), Kalshi +5.2 (t 2.0). The best lead, and under the bar.
- Favorite by 7+: +2.0 (t 0.4). Running backs who are big favorites: +9.3 (t 1.0) on 27 legs.
- Home, short spread, high total, weak defense, teammate out: all within 3 per 100 at Fanatics, none near the bar.
- Sunday 4 PM games: +8.1 (t 2.8) at Fanatics, but only 13 games, and the nine-season test shows no such effect in 2018-23. With about 40 spots tested, one like this is expected by luck.

## What changed on the site
A "When to Bet" box on the TD Jackpot page. Ticket choice is unchanged: no matchup trend passed both tests, and the running forward test keeps its rules.

## Limits
One month of price history. How Fanatics treats a leg whose player sits was not verified for this contest; in the NBA version a voided leg disqualifies the entry.
