// GOING site updates: what changed or was added, newest first. Shown on the Site Updates page, as a "What's new" panel
// on the homepage, and once per new version as a pop-up. Add an entry with every user-facing change (newest at the top).
// Each item: [section, what changed, page path or null].
import {BASE} from './config.mjs';
import {esc,dialog,local,store} from './ui.mjs';

export const UPDATES=[
  {version:'2026.12.31',date:'2026-12-31',title:'College football +EV bets and a new forecast board',items:[
    ['New','+EV Bets now has college football: moneylines, spreads and totals at Fanatics and DraftKings against Kalshi, Novig and Pinnacle, checked every five minutes. Choose FBS above the list. Its Strong bets have a record of their own.','plus-ev.html'],
    ['Fix','+EV Bets: Strong bets that already had a result could still be listed as not graded yet. The record itself was right.','plus-ev.html'],
    ['GOING FBS','Ensemble Forecasts now looks like the NBA and NFL pages: how the GOING pick has done at the top, a row of games, one board with colored win chances, and the full forecast of the game you choose. The college section now opens there.','fbs/models.html'],
    ['GOING UP','NBA Live: Fanatics targets that Kalshi strongly agrees with now have a green mark and come first in the list. They are marked only before the fourth quarter and keep their own record from December 31. Still not proven.','up/live.html'],
    ['GOING UP','The Parlays pages load faster, above all the Fanatics NBA Jackpot and Suggested Parlays, and respond quicker when you change something. A list you open on those two pages now stays open when prices update.','up/suggested-parlays.html'],
  ]},
  {version:'2026.12.30',date:'2026-12-30',title:'NFL incentives and milestones, and a rebuilt NBA Jackpot page',items:[
    ['Fix','Pick Tracker: Kalshi’s fee was rounded up to a full cent on every contract, which made returns look worse than they were. It is now worked out on an order of 100 contracts, rounded up once, the way Kalshi charges it. Returns after fees read about one point better and are still a loss. No pick, price or result changed.','tracker.html'],
    ['Fix','The parlay leg records said their returns were before fees, but Kalshi’s fee was already taken out. They now say so and show the return before fees too.','up/parlay-tracker.html'],
    ['Fix','Prices you type now work with a comma (1,100) or a long minus sign (−110).','calculators.html'],
    ['Site','GOING GOAL and GOING LONG Best Plays now say their edges are before any Kalshi fee.','goal/best.html'],
    ['GOING UP','Ensemble Forecasts has a new GOING pick for every NBA game. It averages three methods (teams, available players and earlier betting lines), follows the injury report until tip, and says how it got there. On 289 games this season it picked more winners than the six older models and nearly as many as the betting favorite.','up/'],
    ['Fix','King of the Court: the record of which colors the winners had now fills in the next morning instead of a day later.','up/promo-tools.html'],
    ['New','Fanatics NBA Jackpot messages on Discord, on Wednesdays and Fridays: the plan in the morning, a ticket marked Bet Now when a slow price makes it likelier to win, and the rest of the five tickets about an hour before the first game. Each opens at Fanatics.','up/fanatics-nba-jackpot.html'],
    ['New','Fanatics NBA Jackpot: a Strong Entry label tells you when a slow Fanatics price makes an entry likelier than usual, and legs that are Strong +EV bets are marked.','up/fanatics-nba-jackpot.html'],
    ['New','Fanatics NBA Jackpot: choose Stars, Regulars or Everyone. Stars uses only star players at any of their lines, such as 23+ or 26+ points, starting with the ones tonight’s signals point up for.','up/fanatics-nba-jackpot.html'],
    ['Fix','Fanatics NBA Jackpot: an entry is now shown only when its live Fanatics prices pay +2000 or longer. If a price moves while the page is open, the entry is rebuilt.','up/fanatics-nba-jackpot.html'],
    ['New','Incentives & Milestones: what NFL players still need for contract bonuses, records and round numbers, their chance to get there this week, and the matching bets at Fanatics and DraftKings.','long/milestones.html'],
    ['Fix','NBA Live: every target result is now read again hours after the game, because the league sometimes corrects a stat. The record also shows how often the targets won, what their prices needed and what GOING expected.','up/live.html'],
    ['GOING UP','Fanatics NBA Jackpot is rebuilt around tonight’s five entries. They aim at exactly +2000, avoid players who may sit, and every leg is checked at Fanatics’ current price when you open the page. Each entry says whether to bet it early or late. Tap I Placed This and that entry stays put while the others keep updating.','up/fanatics-nba-jackpot.html'],
  ]},
  {version:'2026.12.29',date:'2026-12-29',title:'Easier to get around, and prices that fill themselves in',items:[
    ['GOING UP','King of the Court now checks itself after the games. “Did We See It Coming?” fills in as games end: the biggest nights, whether the leans, colors and Big Night Watch pointed to them before tip, what we missed, and running totals.','up/promo-tools.html'],
    ['New','Build Your Parlay: set your stake, the payout you want and the number of legs, and GOING picks the likeliest legs that get there at Fanatics’ prices. Choose the stats, Overs or Unders, and same-game or not. Keep, swap or remove any leg, then open it at your book.','up/suggested-parlays.html'],
    ['New','Prop Leans: a color chart of tonight’s players in points, rebounds, assists, threes, steals, blocks and combos. Green leans Over, red leans Under. Tap a number for the reason, alternate lines with their chance, and buttons to add the bet to your slip. It follows the injury news until tip.','up/prop-leans.html'],
    ['New','Prop Leans also lists the likeliest legs for a parlay and which props go with an Over or Under game. Tested on 367 nights the leans had never seen; the live record starts today.','up/prop-leans.html'],
    ['GOING UP','Player Props, Suggested Parlays and the NBA Jackpot now say when a player leans Over or Under tonight, with the main reason. Jackpot tickets are still picked the same way.','up/all-props.html'],
    ['Changed','Save Image on King of the Court now makes a clean, phone-sized sheet to send to friends: who to target, why, and each player’s chance. Save Full Chart keeps the full table.','up/promo-tools.html'],
    ['New','King of the Court has a High column (best PRA this season) and Big Night Watch: players with a raised chance to beat it tonight, long shots first. Tested on 354 nights.','up/promo-tools.html'],
    ['New','King of the Court now shows how much PRA it usually takes to win a slate, by the number of games that night, from 1,307 nights since 2018.','up/promo-tools.html'],
    ['New','Every player in the King of the Court chart now has a color: Top Target, Worth a Look, Long Shot or Avoid. It sums up everything on the page, and you can tap a color to see only those players. Where the Kings Came From tracks which colors win, by slate size.','up/promo-tools.html'],
    ['New','King of the Court now narrows tonight’s field for you: favorites leaning up, long shots worth a look, and players to cross off. The leans come from four searches of matchup, roster, schedule and form, tested on nights they had never seen.','up/promo-tools.html'],
    ['New','King of the Court now shows over/under leans for tonight’s games, from three separate methods, next to the players they suit. On games the methods had never seen, leans like these won 57%. The live record starts today.','up/promo-tools.html'],
    ['GOING UP','King of the Court trends now show what goes with a big night. When a top player goes 20% over his projected PRA, his game goes over the total 64% of the time. For rebounds it leans to the Under.','up/promo-tools.html'],
    ['Fix','Book Lag picks for today were missing their labels this morning. They show Perfect Match, Good, Mixed or Conflict again.','up/book-lag.html'],
    ['GOING LONG','The TD Jackpot page now shows when to bet. Waiting until Sunday was better than betting early in the week, mostly because fewer players on your ticket end up sitting.','long/fanatics-td-jackpot.html'],
    ['Site','New Bet Calculators: what a profit boost or bonus bet is worth, how much to hedge, the value of an NFL half point, fair odds, parlay math, deposit bonuses, bets at two books and Kalshi prices.','calculators.html'],
    ['GOING UP','NBA Jackpot tickets now count the chance that a player sits, which voids the entry. Each entry shows its void risk and the best time to bet. Its running test starts over today with the new rules.','up/fanatics-nba-jackpot.html'],
    ['Fix','Save image now saves the chart the way it looks on the site, with its colors, faces, logos and odds, on every page with that button. King of the Court includes the trends.','up/promo-tools.html'],
    ['Home','The home page is shorter: today’s Book Lag counts, the strongest picks, then GOING UP and GOING LONG with matching links.',''],
    ['Site','GOING UP and GOING LONG now share one menu: games, Bets, Parlays, Research and Record. Pages also link to the ones you usually want next.',null],
    ['Site','The Pick Tracker starts with today so far: hits, misses and what is still to come.','tracker.html'],
    ['GOING UP','First Basket fills in Fanatics or DraftKings prices by itself. You can still type your own.','up/first-basket.html'],
    ['Fix','TD Board no longer gives a backup who only plays now and then a full game’s share of the touchdowns. Backups are still a little high.','long/td-board.html'],
    ['Site','When a price has moved, Price Finder now shows what the bet returns at the new price.','up/price-finder.html'],
    ['Site','Kalshi prices are marked “for reference,” and a parlay shows how often it has to hit to break even at the live Fanatics price.','up/book-lag.html'],
    ['Fix','A player whose latest news says probable or doubtful is no longer listed as questionable.','up/injury-news.html'],
    ['GOING UP','Props where the model is far from the market are no longer colored green, because that usually means the model is missing something.','up/all-props.html'],
    ['Site','On a phone, the lower sections of the NBA Jackpot page start closed.','up/fanatics-nba-jackpot.html'],
    ['Site','Dates and game names are written the same way on every page.',null],
    ['GOING UP','Matchup Keys is now a color chart: each offense beside the defense it faces, with their places in the league. Green helps the offense, red helps the defense.','up/matchup-keys.html'],
    ['GOING LONG','The NFL Matchup Map, General Stats, TD Data and Defense Targets use the same color chart.','long/game-previews.html'],
    ['Fix','NBA turnover defense was ranked backward, so the defenses that force the most turnovers looked like the worst. That is fixed on Matchup Keys, Slate Standouts and the League Stats Chart.','up/matchup-keys.html'],
    ['Home','NHL, college and UFC now have the same cards as NBA and NFL. On phones their links were squeezed into a thin column.',''],
    ['Site','No more emojis. Book Lag labels use color instead: gold for a perfect match, green for good, red for a conflict.','up/book-lag.html'],
    ['Site','Titles, headings, buttons and labels use normal capitals on every page instead of all caps or a mix.',null],
    ['GOING FBS','Bowl forecasts now count missing players. Regulars that few sportsbooks offer in player props are marked likely out, and the forecast moves for them.','fbs/models.html'],
    ['GOING FBS','Ensemble Forecasts shows each game as a card with a best estimate, the model, the current line and who is likely out. It also shows how accurate the model has been, in bowls and overall.','fbs/models.html'],
    ['Fix','Game Previews, Game Lines, Market Watch and the Playoff Bracket used older, weaker ratings that could disagree with Ensemble Forecasts. They now use the same model.','fbs/'],
    ['GOING UP','NBA Live: pick a game for its full box score, who is on the court, every play, quarter scores and team totals. Scores and the opened game are now checked every 5 seconds, straight from ESPN. Finished games stay open to look at.','up/live.html'],
    ['GOING UP','NBA Live has a King of the Court race: who has the most points plus rebounds plus assists tonight, and where each player may finish.','up/live.html'],
    ['GOING UP','King of the Court now counts betting lines in each projection and has a new Lines column. On 37 past slates, projections with the lines were closer to what players did, and the lead chances were better too.','up/promo-tools.html'],
    ['GOING UP','King of the Court has a Trends section for PRA, points, rebounds and assists: what the leaders of 1,186 nights had in common, tonight’s best chances, and sneaky picks from outside the top five. The strongest trend is good teammates being out. The spread barely matters.','up/promo-tools.html'],
    ['Fix','King of the Court gave too much weight to easy and hard matchups. Six seasons showed about a third of that is right.','up/promo-tools.html'],
    ['GOING UP','NBA Live is faster: scores, the opened game and prices load side by side as soon as each has something new, one slow answer no longer holds up the rest, and a dropped connection is noticed and reopened.','up/live.html'],
    ['New','Book Lag now checks around the clock, for the lines books post late at night: every five minutes overnight, every two from 6 AM and every minute from 9 AM Eastern. Tomorrow’s NBA games count as soon as their lines are up.','up/book-lag.html'],
    ['New','+EV Bets for the NBA and NFL: every Fanatics and DraftKings price that pays more than the fair chance at the sharp markets (Kalshi, Novig and Pinnacle), checked every minute from 9 AM Eastern. Each bet shows how many of those markets back it, and opens on your slip.','plus-ev.html'],
    ['New','+EV Bets keeps a record of every Strong bet: wins, losses, how many wins the prices needed, and units, for each sport and book.','plus-ev.html'],
    ['Fix','NBA Book Lag listed and counted some Fanatics bets twice, when a player’s name had two spellings or a bet was posted as both 20+ and Over 19.5. Each bet now counts once, in the record too.','up/book-lag.html'],
    ['Fix','NBA Jackpot no longer says that Overs in likely blowouts or on back-to-backs beat their prices. Later games did not repeat it. The page now warns that back-to-back legs are voided about three times as often.','up/fanatics-nba-jackpot.html']
  ]},
  {version:'2026.12.28',date:'2026-12-28',title:'Live targets, faster scores, and tap to bet',items:[
    ['GOING UP','King of the Court is a color chart again, on phones too: lead chance, projection, 40+ to 60+ games, opponent, total and spread, one row a player.','up/promo-tools.html'],
    ['New','Tonight: your bets, the picks still open, injury news and every NBA and NFL game today, on one page.','tonight.html'],
    ['New','When the other book pays more for the same bet, its price now shows beside the first one.','up/book-lag.html'],
    ['GOING LONG','New Injury News page for the NFL, and a player search on both injury pages.','long/injury-news.html'],
    ['GOING LONG','TD Board shows Fanatics touchdown prices for the coming week, before Kalshi posts its own. They are for reference and never count as picks.','long/td-board.html'],
    ['Fix','A Jackpot ticket now warns you when its live Fanatics total has dropped under the promo’s minimum.','up/fanatics-nba-jackpot.html'],
    ['Fix','The Pick Tracker has Today and Yesterday, and says that NBA props from December 22 to 27 are incomplete.','tracker.html'],
    ['Fix','Price Finder leaves out prices that beat the other books by less than half a percent, and the Research Log lists the newest tests.','up/price-finder.html'],
    ['Site','Search now finds players too: type a name and open that player in the NBA or NFL props.',null],
    ['New','Your slip: tap + beside a price to collect bets from any NBA or NFL page, then open them together at Fanatics or DraftKings.','payout-builder.html'],
    ['New','Save the bets you placed to My Plays in one tap. Player bets, spreads, totals and winners are graded once the game’s stats are in.','plays.html'],
    ['New','NBA Live now marks targets in gold: players whose live price looks too low by GOING’s projection, with Kalshi agreeing. The card gives the reason and the price. It is a test with its own record, not a proven pick.','up/live.html'],
    ['New','NBA Live follows tonight’s Book Lag picks and your saved plays: what he has, where he is heading, and whether the bet is on pace.','up/live.html'],
    ['GOING UP','NBA Live is faster. Scores and stats now arrive about every 10 seconds instead of every minute, and new prices show up as soon as they are read.','up/live.html'],
    ['GOING UP','NBA Live added points+rebounds+assists, steals and blocks, a filter for players on the court, and sorting by who is closest to his line.','up/live.html'],
    ['Fix','“Better than Kalshi right now” only lists a price once it is still there at the next check. Many were prices the book had not updated yet.','up/live.html'],
    ['Home','The homepage opens on a live NBA game when there is one, and shows the live score on its tile.',null],
    ['Fix','The homepage, the NBA board and Market Watch now show the same chance for the same model pick: the six models combined.','up/'],
    ['Fix','NFL Trends, FBS Forecasts, Best Bets and NBA Trends now say what their records show, worked out from the numbers on the page.','long/trends.html'],
    ['Fix','Evidence badges no longer say “Profit record” for tools that have not shown a profit. They say “Not proven”.','tracker.html'],
    ['Fix','Best estimates show the right NFL kickoff times, and the TD Jackpot opens on the next week that still has a Sunday or Thursday game.','long/fanatics-td-jackpot.html'],
    ['Fix','NFL Suggested Parlays points out when a defense ranks one way per play and the other way per game, and names the injuries already counted in a projection.','long/suggested-parlays.html'],
    ['Fix','Zone Matchup Targets leaves out players who are ruled out, and the props pages name the missing teammates who play the most.','up/all-props.html'],
    ['New','On a phone, wide tables are now cards with the bet on the left and its price on the right, so nothing useful hides off to the side. Tap Details for the rest. It covers Book Lag, Price Finder, Payout Builder, TD Board, All Props, Receiving, King of the Court and the forecasts.','up/book-lag.html'],
    ['New','NBA Trends uses the same cards as NFL Trends, and the Same-Game Pricer and Research Log now match the rest of the site.','up/trends.html'],
    ['Site','Parlay pages open on the ticket on a phone, with filters behind one button. Long introductions are folded under “How this works”.','payout-builder.html'],
    ['Fix','The Giants logo is visible on the dark background, small text and buttons are bigger, and each price page shows one time for its prices.','long/td-board.html'],
    ['Fix','When a price is not from Fanatics or DraftKings, the bet button now says where those two books have the line, or that neither has it up.','up/all-props.html'],
    ['New','Book Lag shows past picks by day with each day’s record, and how DraftKings and Fanatics picks have done separately.','up/book-lag.html'],
    ['Fix','Book Lag picks say what became of each price: open now, gone, playing, or no action when he did not play. It also warns when both sides of a line are listed.','up/book-lag.html'],
    ['Fix','Players questionable for their next game were shown as Out from their last one. Injury lists now go by the next game.','up/injury-news.html'],
    ['Fix','NFL spreads, totals and moneylines on the site now follow the current lines all day instead of once a day.','long/trends.html'],
    ['GOING UP','The fair prices on the props pages now count teammates who are out.','up/all-props.html'],
    ['Fix','King of the Court shows how often a player leads his own game, which is what the sportsbook bet is on, beside how often he leads the whole night.','up/promo-tools.html'],
    ['Fix','My Plays now grades NFL receptions, targets, rush attempts, pass attempts, completions and passing touchdowns.','plays.html'],
    ['GOING LONG','King of the Endzone leaves out injured players and anyone with fewer than four games.','long/promo-tools.html'],
    ['Fix','Once a game starts, its pregame picks now show the price they were found at and “Started”. Before, a tap could open an in-game bet at a very different price. NBA Live keeps its live links.','up/book-lag.html'],
    ['Fix','The red LIVE banner is shorter and its scores are easier to read.','up/live.html'],
    ['GOING UP','The Live page notes now give the finished test. In 196 past games, taking the Over on a player who is behind his line at halftime lost money, and no live bet we tested beat its price.','up/live.html'],
    ['GOING UP','NBA Trends now shows Fanatics’ current line and price beside each trend. Tap it to open the bet at Fanatics.','up/trends.html'],
    ['GOING LONG','NFL Trends now shows Fanatics’ current line and price beside each trend, too.','long/trends.html'],
    ['New','Tap a price to open that bet, already filled in, at Fanatics or DraftKings. It works on props, Book Lag, Price Finder, First Basket, the TD Board and game lines on GOING UP and GOING LONG. If the book moved the line or took the bet down, the page says so.','up/book-lag.html'],
    ['New','Parlays have an “Open this parlay” button that fills in every leg in one tap: Suggested Parlays, same-game parlays, Target Odds, the Payout Builder and the TD Board.','payout-builder.html'],
    ['New','Fanatics Jackpot tickets, NBA and TD, open at Fanatics in one tap. Check that the promo shows on the slip before you place it.','up/fanatics-nba-jackpot.html'],
    ['New','Bets now show the logo of the sportsbook the price comes from.',null],
    ['New','A red LIVE banner shows on the homepage and every NBA page while NBA games are being played. Tap it to open the Live page.','up/live.html'],
    ['GOING UP','New NBA Live page: scores, each player against his pregame line, and live Fanatics and DraftKings prices next to Kalshi, about once a minute during games. It has its own spot in the GOING UP menu. It is for tracking while we test live betting.','up/live.html'],
    ['GOING UP','Every pick in the Book Lag list now has a label (Perfect Match, Good Match, Mixed, Conflict and the rest), including picks that were never sent to Discord.','up/book-lag.html'],
    ['GOING LONG','NFL Book Lag picks and alerts now use a player’s full season for big lines too. Those often said “no season data” before.','long/book-lag.html'],
    ['GOING UP','Book Lag now shows a win record for each Discord label (Perfect Match, Good Match, Mixed, Conflict and the rest), next to how the same label did in past games.','up/book-lag.html'],
    ['GOING LONG','NFL Book Lag now shows a win record for each Discord label too.','long/book-lag.html'],
    ['GOING UP','Book Lag now lists every pick on today’s games that will be graded, with hits and misses filled in as games are settled. The list is at the top of the page, and plays still open come first.','up/book-lag.html'],
    ['GOING LONG','NFL Book Lag now lists the alerts that are waiting to be graded.','long/book-lag.html'],
    ['New','Differences in chance are now written as extra wins per 100 bets instead of “points”, on Book Lag, Price Finder, the Tracker, the TD and First Basket boards, and in the Discord alerts. “Points” now means points scored, spreads and totals.','up/book-lag.html'],
    ['GOING UP','Book Lag now also covers points+rebounds+assists, steals, blocks, double-doubles, triple-doubles, moneylines, spreads, totals, team totals, and first-half and first-quarter lines. These are new and still being tested.','up/book-lag.html'],
    ['GOING LONG','NFL Book Lag now also covers 2+ touchdowns, first touchdown, moneylines, spreads, totals, team totals, and first-half and first-quarter lines. These are new and still being tested.','long/book-lag.html'],
    ['Fix','The NFL forecast board lists games still to be played first, ahead of finished games and next week’s estimates.','long/'],
    ['Fix','TD Board, King of the Endzone and Weather Plays put games still to be played first and no longer rank players whose game is over.','long/td-board.html'],
    ['Fix','The NBA forecast board now marks the same winner the record grades. In 18 finished games the two had disagreed.','up/'],
    ['Fix','Payout Builder shows the payout your chosen odds really give, and counts each leg once in its data check record.','payout-builder.html'],
    ['Fix','NBA parlay legs no longer say the injury report is missing when a team simply has nobody hurt.','up/suggested-parlays.html'],
    ['Fix','NFL picks from the November 22 Steelers at Eagles game are now voids. Their prices were taken after kickoff.','tracker.html'],
    ['GOING UP','NBA Trends now shows its full record above tonight’s trends.','up/trends.html'],
    ['Update','Evidence badges now say “Behind the price” when a tool’s picks have clearly won less than their prices needed.','tracker.html'],
    ['GOING LONG','NFL pick pages will warn about resting starters in Week 18.','long/td-board.html'],
    ['Fix','1st Basket no longer overrates players who changed teams. It compared their shots for every team with their current team’s games only, which put some of them near the top of the board.','up/first-basket.html'],
    ['Fix','NFL Book Lag alerts now rank a defense by the yards it allows per game. They used an efficiency rank, which could say the opposite.','long/book-lag.html'],
    ['Fix','NFL Book Lag and Price Finder no longer skip a healthy player because someone with the same name on another team is hurt.','long/price-finder.html'],
    ['Fix','The Pick Tracker records every NBA prop pick again. From December 22 to 27 it saved only the first 50 rows of the All Props table, about 8 picks a game instead of about 100, so NBA prop results for those days are incomplete.','tracker.html'],
    ['GOING UP','New Injury News page: every NBA injury update, newest first, and the recent absences in the next games. It checks again every three minutes while it is open.','up/injury-news.html'],
    ['GOING UP','When Pinnacle and our NBA model are far apart, the “Check the news” note now names the players newly listed out or questionable.','up/'],
    ['Fix','The “Check the news” note on NBA forecasts now compares Pinnacle with the six-model pick, not the calibrated number, which sits closer to 50% on purpose and set the note off too often.','up/'],
    ['GOING UP','NBA Ensemble Forecasts now lead with a Best estimate: the win chance, point spread and total from Pinnacle, a sportsbook known for sharp odds, with its margin removed from the win chance. It has been closer to the results than our models, which stay beside it unchanged. When the two are 10 or more points apart, the page says to check the news.','up/'],
    ['Fix','On NFL forecast pages, the saved market spread named the favorite as the underdog (DET +6 when Detroit was favored by 6). It now reads “DET by 6”.','long/'],
    ['GOING LONG','NFL Ensemble Forecasts have the same Best estimate for every upcoming game with odds posted.','long/'],
    ['Fix','NFL picks on players who were on the field but caught nothing are now graded as a zero. They used to be voided, which hid some losses. Three old losses on players who never played are now voids.','tracker.html'],
    ['GOING LONG','NFL Prop Pattern plays are off Best Bets and out of the Payout Builder, because the rule is losing its forward test. The page now shows that record first.','long/prop-pattern.html'],
    ['Fix','Same-Game Parlays no longer pull a touchdown leg’s chance toward 50%.','long/same-game-parlays.html'],
    ['Fix','NFL parlay tools no longer pair a quarterback’s pass attempts with his running back’s carries on the same side. This season those two landed together only about 4 times in 10.','long/suggested-parlays.html'],
    ['GOING LONG','NFL parlay pages now rank legs by the market’s own chance with the bookmaker’s margin removed. On 16,628 graded legs it predicted results better than our hit-rate estimate. The hit rate, matchup and injury checks still decide which legs qualify.','long/suggested-parlays.html'],
    ['GOING LONG','NFL parlay legs now warn you about plus money and wide bookmaker margins. Legs with a margin over 15% are cut, and so are plus-money Rush Attempts Overs, which have lost about 39% of the money staked. You can turn that last filter off.','long/suggested-parlays.html'],
    ['GOING LONG','NFL projections lean more on RotoWire’s expected workload (75%, up from 25%). It had a smaller average miss for every stat on 3,819 graded lines.','long/player-props.html'],
    ['GOING LONG','The site is ready for the NFL playoffs: games, stats, props and results continue through the Super Bowl, and kickoff times follow the league’s changes. Week 18 games show “Time TBD” until the league sets them.','long/game-previews.html'],
    ['Fix','NFL passing and rushing numbers now match the official box score: kneel-downs, spikes and two-point tries are counted the way sportsbooks count them.','long/player-props.html'],
    ['Fix','A winner forecast no longer counts when the quarterback it assumed is out or replaced. The page says who changed.','long/'],
    ['GOING LONG','The Fanatics TD Jackpot opens on the next contest day, Thursday or Sunday.','long/fanatics-td-jackpot.html'],
    ['GOING UP','NBA Suggested Parlays now skips a DraftKings price that is that needs over 3.5 more wins per 100 than Kalshi’s for the same line. Those legs won about 6.6 fewer times per 100 than needed, against 0.7 for the rest (7,961 legs). Each leg’s chance now starts from Kalshi’s price when there is one.','up/suggested-parlays.html'],
    ['GOING UP','How a defense ranks against a position is now shown as context on NBA parlay legs instead of removing them. It made no difference to results over 4,822 legs.','up/suggested-parlays.html'],
    ['GOING UP','First Basket chances for starters came down a little. Bench players and late lineup changes take the first basket more often than we assumed (12% to 15% of games, not 3%).','up/first-basket.html'],
    ['Fix','DraftKings NBA legs on players who sat out are now voided a day after the game. 1,430 legs had been stuck as pending. NBA results also follow the league’s next-day box score corrections.','up/parlay-tracker.html'],
    ['Fix','NBA prices now match players listed under two names, such as Alex and Alexandre Sarr or Bones and Nah’Shon Hyland.','up/all-props.html'],
    ['Site','The daily tickets in Payout Builder’s forward record use each player once per sportsbook a night, and count for the night their games are played.','payout-builder.html'],
    ['GOING UP','A traded NBA player now moves to his new team the same day, instead of after his first game there. Parlay legs say so until he plays.','up/suggested-parlays.html'],
    ['GOING UP','NBA parlay legs now warn you about a player’s first game after eight or more days off (players out two weeks averaged about 4 fewer minutes, four weeks about 7), and about plus-money Rebounds Overs and Assists Unders, which won 7 to 8 fewer times per 100 than needed this season.','up/suggested-parlays.html'],
    ['GOING UP','Suggested Parlays skips Kalshi prices with more than 6 cents between the two sides. They won 3.5 to 8 fewer times per 100 than needed, against about 1 for tight prices.','up/suggested-parlays.html'],
    ['GOING LONG','Teaser Finder now shows underdogs and favorites separately. Since 2018 the underdogs covered 77.4% and the favorites 70.5%, so tickets take underdogs first.','long/teasers.html'],
    ['Site','Payout Builder also saves a second set of daily tickets in the 90 minutes before the first tip, after most injury news, with its own record.','payout-builder.html'],
    ['Site','Similar pages now share one menu entry with tabs: Book Lag with Price Finder, and the parlay pages. Every old link still works.','long/book-lag.html'],
    ['Fix','The daily tickets’ forward record stays on Payout Builder late at night, when no prices are posted.','payout-builder.html'],
    ['Fix','NFL Book Lag compares a price only with Kalshi’s price for the same game. A player with lines up for two weeks could be compared with the wrong one.','long/book-lag.html'],
  ]},
  {version:'2026.12.27',date:'2026-12-27',title:'NFL Book Lag, Price Finder and a trends fix',items:[
    ['Fix','On NFL Trends, moneyline trends about longshots named the wrong team. A longshot that wins more often than its odds imply is now a reason to back it, not its opponent. Past weeks are graded again with the right pick.','long/trends.html'],
    ['Fix','The same moneyline fix applies to FBS Trends.','fbs/trends.html'],
    ['GOING LONG','New Book Lag page for the NFL: player props where DraftKings or Fanatics pay more than Kalshi’s price for the same line. After each game the prices are replayed minute by minute to keep an honest record.','long/book-lag.html'],
    ['GOING LONG','New Price Finder: NFL props where DraftKings or Fanatics beat the fair price at the other books, with the best price anywhere, the opening price, recent results and same-game prices.','long/price-finder.html'],
    ['GOING UP','Price Finder for NBA props, with the same details.','up/price-finder.html'],
    ['GOING UP','NBA sportsbook prices come from a new odds provider that also covers the NFL.',null],
  ]},
  {version:'2026.12.23',date:'2026-12-23',title:'Matchup ranks by game, Jackpot fixes, First Basket for phones',items:[
    ['GOING LONG','The Fanatics TD Jackpot was refit after failing its first test. Touchdown chances now use Kalshi’s price as it is instead of shaving it down. The warning about same-team stacks is gone, because it came from the same error. A new test counts games from December 24.','long/fanatics-td-jackpot.html'],
    ['GOING UP','Open any NBA prop and the game-by-game chart now shows how each opponent ranked against that position going into the game, and how often the line hit against defenses that allow the least, the middle and the most.','up/all-props.html'],
    ['GOING UP','The Fanatics Jackpot now aims for about +2200, so a small price move does not drop a ticket under the +2000 minimum, and it ignores Fanatics prices older than 90 minutes. Its forward test now grades every leg and starts fresh on December 24.','up/fanatics-nba-jackpot.html'],
    ['GOING UP','First Basket now shows each player’s chance, fair odds, your price and the edge together, on phones too. Before, a phone showed only the names. The method, price settings and accuracy tables open when you tap them, and the tool’s real record is at the top.','up/first-basket.html'],
  ]},
  {version:'2026.12.22',date:'2026-12-22',title:'New menus, faster pages, corrected evidence labels',items:[
    ['Site','Every sport now has the same menu order: Forecasts, Matchups, Props, Parlays, Promos, Record. Best Bets, Tools, Tracker and My Plays are at the top of every page. Related pages share one entry with tabs, and every old link still works.','best-bets.html'],
    ['Site','Filters are saved in the page address, so a reload or a shared link shows the same view. Going back returns you to where you were on the page, and closes an open pop-up first.','up/all-props.html'],
    ['Site','Prop tables start higher on the page. On phones the filters open in a sheet and the player’s name stays in view while you scroll sideways.','up/all-props.html'],
    ['Site','The parlay builder is now called Payout Builder. It opens on a setting that usually finds a ticket, and shows the closest one when nothing reaches your payout. Parlay pages have a Copy ticket button.','payout-builder.html'],
    ['Fix','On the NFL forecast board, Model minus market now refers to the team GOING picked. It used to show a gain when the model liked that team less than the market did.','long/'],
    ['Fix','Pages open on the next game instead of a finished one, and the colored blocks beside team tables are gone.','long/player-props.html'],
    ['GOING LONG','Teaser Finder now lists only the two spots that have covered about 75% of the time, and checks them at the price your book offers. The old Strong ratings are gone: in a week-by-week test they covered less than a two-team ticket needs.','long/teasers.html'],
    ['Site','“Proven” is now “Being tested”, in the NFL menu and on the home page, because no GOING tool has beaten the market by more than luck could explain. Each angle shows its evidence level, and Book Lag moves from level 3 to level 2.','best-bets.html'],
    ['GOING FBS','Bowl games are off Best Bets. The backtest behind those plays covers whole seasons, not bowls.','best-bets.html'],
    ['GOING LONG','NFL accuracy covers all 88 graded games again. Since December 18 the home page had been using only the latest 15.','long/'],
    ['GOING UP','NBA forecasts start with the sportsbook’s chance, margin removed, beside the six-model pick. Over 246 games the betting favorite has been the better guide. Today’s board now comes before the accuracy tables.','up/'],
    ['GOING CBB','Winner Forecasts and Ensemble Forecasts now agree. Men’s games use the ensemble’s chance, spread and total. The old Elo forecast stays as a backup and is no longer tracked.','cbb/'],
    ['Site','Play, Lean and Strong ratings are gone from NHL props, NFL Best Plays and First Basket. Their graded picks have not beaten the price, so those pages are research.','goal/goals.html'],
    ['Site','The Pick Tracker separates picks with a price from picks without one, shows whether prices moved our way after a pick was logged, and leaves single ensemble members out of the totals.','tracker.html'],
    ['GOING LONG','Prop Pattern shows the edge left after the Kalshi price and fee. A forward test started December 22 and gives its verdict at 300 graded plays.','long/prop-pattern.html'],
    ['Fix','Ticket chances no longer run above what the market’s own prices allow. This affects Suggested Parlays, Target Odds and the Christmas Ladder.','long/target-odds.html'],
    ['Fix','Players who did not play are void instead of a loss, traded NHL players appear once, and started games stay out of the Payout Builder.','tracker.html'],
    ['GOING UP','The parlay leg trackers open much faster. The NBA one starts with the last 7 days and loads older days when you pick a longer period.','up/parlay-tracker.html'],
    ['Site','Pages load less. Season files are kept on your device until they change, each page downloads only its own code, and the NFL season file is about 40% smaller.',null],
    ['GOING UP','All Props and Role Changes start with 50 rows and a Show more button. Fanatics NBA Jackpot builds its tickets about five times faster.','up/all-props.html'],
    ['Fix','NBA, NFL and NHL prop boards should stop losing whole markets: GOING was asking Kalshi for prices faster than its limit allows.','goal/saves.html'],
    ['Fix','My Plays shows Over or Under next to each saved line.','plays.html'],
    ['Fix','Buttons inside tables no longer print one letter per line on phones, which had made Role Changes many screens long.','up/role-changes.html'],
    ['Fix','NFL and MLB game lines in GOING Ladders update again.','ladders/'],
    ['GOING YARD','The guide no longer suggests how much to bet.','yard/guide.html'],
    ['Fix','A page opened right after a site update no longer fails to draw. It reloads itself once.',null],
    ['Site','My Plays backups now include your MLB bets, and restoring a file adds them to the ones already saved.','plays.html'],
    ['Fix','GOING keeps working when a browser blocks or loses saved data, and says so once.',null],
    ['Fix','An NHL page that cannot load its season file now says so and lets you try again. It used to look like a day without games.','goal/'],
    ['Site','The GTA 6 Special is gone now that its weekend is over. After December 25 the Christmas Ladder keeps your final balance and log.','christmas-ladder/'],
    ['GOING LONG','The FanDuel TD Sweepstakes page is gone, since that offer ended on November 26.','long/td-board.html']
  ]},
  {version:'2026.12.21',date:'2026-12-21',title:'Parlay Builder, Best Bets by Evidence, Teaser Finder, Prop Pattern',items:[
    ['Site','The NBA and NFL forecast pages now say when today’s games or the next NFL week have no forecast yet, and which day or week you are looking at. The top line also names the newest forecast day or week.','up/'],
    ['Fix','The day and week switcher on the NBA and NFL forecast pages shows the date of the games listed under it again.','up/'],
    ['Fix','Opening All Props or another NBA or NFL page after Ensemble Forecasts now keeps your day or week. Before, it could jump to an old forecast date.','up/all-props.html'],
    ['GOING UP','Book Lag no longer lists a price the book has taken down: if a player’s other lines at that book kept moving for 90 minutes and one did not, it is treated as off the board.','up/book-lag.html'],
    ['GOING UP','Book Lag open flags now show the book’s price and Kalshi’s fair chance as they are now, and drop a flag as soon as the book has caught up. Before, a flag kept its first price after the book had already moved.','up/book-lag.html'],
    ['GOING FBS','Early-line plays now say plainly that they rest on the backtest alone: the forward test has no graded bets yet.','fbs/models.html'],
    ['Site','New Best Bets by Evidence page: the plays GOING can back with a record, across sports, best evidence first. Book Lag flags are Tier A; FBS early-line plays, the NFL prop pattern and strong teaser legs are Tier B. A “Proven today” strip on the homepage links to it.','best-bets.html'],
    ['GOING LONG','New Teaser Finder: this week’s NFL 6-point teaser legs, with how often each spot covered its teased line since 2010, 2018 and 2022, and the best 2 to 6 team tickets against DraftKings’ prices.','long/teasers.html'],
    ['GOING LONG','New Prop Pattern board: NFL rush-attempt Unders and passing-yard Overs priced against GOING’s calibrated chances, labelled as pattern evidence rather than proven edges.','long/prop-pattern.html'],
    ['Site','New Parlay Builder: pick a book, your stake and the return you want (for example $75 FanCash to $500), or choose Steady, Balanced or Stretch odds, and it builds the parlay most likely to hit. Every price is one the book is showing right now, checked against Kalshi’s fair chance at the same line and the player’s season record and matchup. Lines a book has taken down, stale prices and injured players are dropped before anything is built, and every ticket it builds is logged and graded so the record is public.','payout-builder.html'],
    ['GOING LONG','Best Plays no longer has a “Strong” tier: the tool’s own record is behind the price. Edges are capped on screen and marked unproven. The TD Board has the same caution.','long/best-plays.html'],
    ['GOING GOAL','The GOAL page now says when its forward tests have failed (its chances ran about 3 points high), and the GOAL model is updating again after a week without new games.','goal/best.html'],
    ['GOING LONG','The Fanatics TD Jackpot page now notes that its model failed its forward tests (leg chances ran low and teammates scored together more than assumed).','long/fanatics-td-jackpot.html'],
    ['GOING UP','Book Lag’s results sentence now updates from the live record, and its table puts the gap next to the prop so it shows on a phone.','up/book-lag.html'],
    ['Site','Menus are tidier: baseball is hidden until spring, the NHL promo entries are one item, and the parlay pages share one menu. The What’s new pop-up is shorter on phones.',null],
    ['GOING UP','The NBA props board and First Basket now say plainly how their graded record compares with the price (props about 2 points behind; First Basket top picks hit 13% against the 16% stated). NBA model picks now log DraftKings moneylines from today on, so they can be judged against the price.','up/all-props.html'],
    ['Fix','The NBA Fair Price forward test, the Fanatics Jackpot terms date and the Target Odds page now say plainly what they are waiting on instead of showing an empty or out-of-date message.','up/fair-prices.html']]},
  {version:'2026.12.19',date:'2026-12-19',title:'Book Lag, FBS Ensemble and Trends, stricter plays, evidence levels',items:[
    ['GOING FBS','Ensemble Forecasts now use GOING FBS v2, a play-by-play model (expected points, success rate and explosive plays, adjusted for opponents, with returning production carried into each season). In 2024 to 2026 it missed final margins by 12.7 points per game against 13.2 for the old model.','fbs/models.html'],
    ['GOING FBS','Early-line plays: in testing, lines moved toward GOING v2 when it was 3+ points off the opening number (0.7 points on spreads, 1.1 on totals), but it has no edge against closing lines. Gaps are tagged "Early-line play" only while the line has not moved, and a forward test starts today.','fbs/models.html'],
    ['GOING FBS','Each forecast now shows the game’s strongest FBS trend, with a measured record of how those trends have done, and a college check of the NFL weather angles.','fbs/models.html'],
    ['Fix','College football schedules no longer mix last season’s January bowl games into this season.',null],
    ['GOING FBS','New Ensemble Forecasts: a line, win chance and total for every college football game from three rating models (Elo, power ratings, offense and defense), beside the market line. A holdout check shows it trails the closing line, so it is a second opinion, not picks.','fbs/models.html'],
    ['GOING FBS','Each FBS forecast shows the kickoff weather with GOING LONG’s NFL weather angles applied (rain Under, wind, cold and snow), labelled as not tested on college games.','fbs/models.html'],
    ['GOING FBS','New FBS Trends tab, built like GOING LONG Trends: situational trends for this week’s games from every FBS game since 2022 with closing lines, graded each week, plus a Trend Builder.','fbs/trends.html'],
    ['GOING UP','New Book Lag page: NBA props where DraftKings or Fanatics price a line at least 2 points of chance below Kalshi’s fair price. In GOING’s pre-registered test these closed about 4 points in the bettor’s favor (t 7.4); a forward test starts today.','up/book-lag.html'],
    ['Site','Plays now need an edge bigger than the fee, half the spread and GOING’s own measured error for that kind of pick. Edges inside that error are tagged “Inside GOING’s error” and are not called plays: TD Board picks, First Basket plays, GOING GOAL prop ratings and GOING LONG Best Plays ratings.','long/td-board.html'],
    ['Pick Tracker','Each tool now shows its edge over the price (the average of outcome minus the price paid, fees included), its t statistic with each game counted once, and how many more picks it would take to prove the edge.','tracker.html'],
    ['Site','Every pick tool shows its evidence level under the title, from 1 (win rate only) to 4 (closing value and out of sample), worked out from the Pick Tracker.',null]]},
  {version:'2026.12.18',date:'2026-12-18',title:'Weather section, Fanatics NBA Jackpot v2',items:[
    ['GOING LONG','New Weather section. Weather Plays shows every game’s spread, total and kickoff forecast with the play the weather research supports: the rain-forecast Under, wind and cold Under leans, and the snow Over lean. It also lists player prop leans where weather moves a projection off the line, fantasy start/sit calls, and a forward record.','long/weather.html'],
    ['GOING LONG','Each Weather Plays game card notes where GOING LONG Trends and weather-bucket records agree or disagree with the weather play, on the total and on the game lines.','long/weather.html'],
    ['GOING LONG','Weather Research: what rain, wind, snow, cold and domes do to scoring, fantasy points and totals, with GOING’s own check beside every finding.','long/weather-research.html'],
    ['GOING UP','Fanatics NBA Jackpot v2. Legs are ranked by the price plus the signals that tested well (GOING’s projection, the spread, back-to-backs, the game total). The chance shown is now the book’s, which has held up on past picks. Tickets take one leg per game, using same-game legs only when a small slate needs them.','up/fanatics-nba-jackpot.html'],
    ['GOING UP','The Jackpot’s five entries are now saved before the first tip each night and graded against entries built from book prices alone. See the Forward test box on the Jackpot page.','up/fanatics-nba-jackpot.html'],
    ['Fix','The Fanatics NBA Jackpot page no longer fails to load on slates with a back-to-back or travel spot.',null]]},
  {version:'2026.12.17',date:'2026-12-17',title:'Weather in GOING LONG models, GOING UP Trends, Schedule Spots',items:[
    ['GOING LONG','Weather now feeds player projections and the TD model: rain, wind, snow, cold and domes, using effects that combine GOING’s data with a published study.','long/weather.html'],
    ['GOING UP','New Trends page: situational trends from every NBA game since 2022-23 with closing lines, graded nightly, plus a Trend Builder.','up/trends.html'],
    ['GOING UP','New Schedule Spots page: back-to-back order, travel, time zones, altitude and 3-in-4 nights for tonight’s teams, and what each spot did to points and assists.','up/schedule-spots.html'],
    ['GOING UP','The Fanatics NBA Jackpot spreads its five entries across stats so one cold night for a stat can’t sink them all.','up/fanatics-nba-jackpot.html']]},
  {version:'2026.12.16',date:'2026-12-16',title:'Fanatics NBA Jackpot rebuild',items:[
    ['GOING UP','The Jackpot now aims at one goal: the best chance at a +2000 player-prop parlay. It shows GOING odds beside book odds (with percentages), never leaves out studs, adds red B2B tags, rest history at each line and plain-language teammate notes.','up/fanatics-nba-jackpot.html'],
    ['GOING UP','Matchup board: legs with 4, 3, 2 and 1 of 4 favorable matchup reads, Overs and Unders, with tap-open detail.','up/fanatics-nba-jackpot.html'],
    ['GOING UP','How accurate GOING’s percentages have been for each stat, under every leg and in the Track Record.','up/fanatics-nba-jackpot.html'],
    ['GOING LONG','Fanatics TD Jackpot: Sunday suggestions reach the new +1000 minimum at the expected Fanatics price.','long/fanatics-td-jackpot.html'],
    ['Source Tracker','Outside sources graded daily by market, shown anonymously.','sources.html']]},
  {version:'2026.12.15',date:'2026-12-15',title:'Fair prices and the NFL opportunity model',items:[
    ['GOING UP','NBA props show a fair price chain (probability, fair odds, the edge against the book) with out-of-sample calibration.','up/all-props.html'],
    ['GOING LONG','Suggested Parlays use a new NFL opportunity model for targets and carries, tested before release.','long/suggested-parlays.html'],
    ['Source Tracker','Grades outside picks from a published sheet against closing prices and results.','sources.html']]},
  {version:'2026.12.14',date:'2026-12-14',title:'Freshness and reliability',items:[
    ['Site','Every feed shows when it was last retrieved, and the site refreshes on its own schedule.',null],
    ['GOING UP','Suggested Parlays say when stale prices, not filters, are emptying the list.','up/suggested-parlays.html']]},
  {version:'2026.12.13',date:'2026-12-13',title:'Game-day homepage and NFL matchup tools',items:[
    ['Home','Animated game-day homepage with countdowns and direct matchup links.',''],
    ['GOING LONG','Interactive matchup field and pregame research; exact-line results and comparable defenses in player previews.','long/game-previews.html'],
    ['Site','Interactive prop history, team forecasts, personal shortcuts and mobile controls.',null]]},
  {version:'2026.12.11',date:'2026-12-11',title:'New look and model audit fixes',items:[
    ['Site','Refreshed design across sports, searchable navigation and responsive tickets; simpler phone navigation.',null],
    ['Models','Audit fixes: Kalshi fees in every record, market comparison beside model records, recalibrated NBA and college models.',null],
    ['GOING LONG','Model Accuracy panel for each ensemble member.','long/']]},
  {version:'2026.12.09',date:'2026-12-09',title:'GOING GOAL and GOING CBB ensembles',items:[
    ['GOING GOAL','NHL Ensemble Forecasts for game winners, and a rebuilt shots and goals model.','goal/'],
    ['GOING CBB','College basketball Ensemble Forecasts.','cbb/models.html'],
    ['GOING UP','Same-Game Pricer and Research Log.','up/same-game-pricer.html'],
    ['GOING LONG','Fanatics TD Jackpot builds diversified ticket sets.','long/fanatics-td-jackpot.html']]},
  {version:'2026.12.07',date:'2026-12-07',title:'GOING LONG Trends and the CFP bracket',items:[
    ['GOING LONG','Trends: situational NFL trends mined from every game since 1999, graded weekly, with a Trend Builder.','long/trends.html'],
    ['GOING LONG','Parlay legs as a five-part evidence scorecard.','long/suggested-parlays.html'],
    ['GOING FBS','Model-driven College Football Playoff bracket with upset paths.','fbs/playoff.html']]}
];
export const latest=UPDATES[0];

const href=p=>p==null?null:BASE+p;
const itemHtml=([area,text,path])=>'<li><span class="badge">'+esc(area)+'</span> '+esc(text)+(path!=null?' <a href="'+href(path)+'">Open →</a>':'')+'</li>';
const dateText=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
// New things first, fixes folded, so a long day stays readable.
const grouped=items=>{
  const fixes=items.filter(([k])=>k==='Fix'), rest=items.filter(([k])=>k!=='Fix'), list=x=>'<ul class="updates-list">'+x.map(itemHtml).join('')+'</ul>';
  return items.length<8||!fixes.length?list(items):list(rest)+'<details><summary>'+fixes.length+' fixes</summary>'+list(fixes)+'</details>';
};
const versionHtml=u=>'<section class="panel updates-version"><h2 class="heading">'+esc(u.title)+'</h2><p class="tiny subtle">Version '+esc(u.version)+' · '+esc(dateText(u.date))+'</p>'+
  grouped(u.items)+'</section>';

export function updatesPage(){
  return '<h1>Site Updates</h1><p class="subtle">What changed or was added on GOING, newest first.</p>'+UPDATES.map(versionHtml).join('');
}
// The homepage panel: the newest version and a link to the rest.
export function whatsNew(show=4){
  return '<section class="panel whats-new"><h2 class="heading">What’s new · '+esc(dateText(latest.date))+'</h2><p class="subtle">'+esc(latest.title)+'</p>'+
    '<ul class="updates-list">'+latest.items.slice(0,show).map(itemHtml).join('')+'</ul><a class="pill" href="'+href('updates.html')+'">All site updates →</a></section>';
}
// The pop-up: once per new version, on any page except Site Updates itself.
const seenKey='going-updates-seen';
export function showUpdatesOnce(routeId){
  if(routeId==='updates'||typeof document==='undefined')return;
  const seen=local(seenKey,null);
  // The number of items is kept too, so something added later the same day is still announced.
  const mark=latest.version+'/'+latest.items.length, [version,count]=String(seen??'').split('/');
  if(seen===mark)return;
  store(seenKey,mark);
  const added=version===latest.version?latest.items.length-(Number(count)||latest.items.length):latest.items.length;
  if(seen===null||added<1)return;   // a first visit: nothing is new to someone who has not been here
  dialog('What’s new on GOING','<p class="tiny subtle">Version '+esc(latest.version)+' · '+esc(dateText(latest.date))+'</p><p><strong>'+esc(latest.title)+'</strong></p>'+
    // The pop-up shows the first few changes; a phone screen is small, so the rest sit behind the full list.
    '<ul class="updates-list">'+latest.items.slice(0,Math.min(3,added)).map(itemHtml).join('')+'</ul>'+
    (added>3?'<p class="tiny subtle">and '+(added-3)+' more.</p>':'')+
    '<p><a class="pill primary" href="'+href('updates.html')+'">See all updates</a></p>');
}
