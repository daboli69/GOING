// What each page needs: the code it loads, the data that code reads, and the function that draws it.
// app.mjs opens pages from this table. test/views.test.mjs checks that every name here exists.
// Each section's code loads the first time one of its pages opens, so a visit downloads only what it shows.
// The build adds a modulepreload hint for the page's own section, so this costs no extra round trip.
export const loaders={
  nfl:()=>import('./nfl.mjs').then(m=>({page:m.nflPage,player:m.nflPlayer,action:m.nflAction,result:m.nflResult,tdPrice:m.tdPrice,suggested:m.nflSuggestedData})),
  nba:()=>import('./nba.mjs').then(m=>({page:m.nbaPage,player:m.nbaPlayer,action:m.nbaAction,result:m.nbaResult,fbPrice:m.fbPrice})),
  nhl:()=>import('./nhl.mjs').then(m=>({page:m.nhlPage,player:m.nhlPlayer,action:m.nhlAction,result:m.nhlResult})),
  mlb:()=>Promise.all([import('./yard.mjs'),import('./yard-engine.mjs'),import('./yard-more.mjs')]).then(([y,e,more])=>({page:y.yardPage,player:y.yardPlayer,
    action:y.yardAction,result:y.yardResult,field:y.yardField,input:y.yardInput,engineViews:y.ENGINE_VIEWS,setYardData:e.setYardData,setPrice:more.setPrice})),
  christmasLadder:()=>import('./christmas-ladder.mjs'),
  goingLadders:()=>import('./going-ladders.mjs'),
  nflTrends:()=>import('./nfl-trends.mjs'),
  nflMilestones:()=>import('./nfl-milestones-page.mjs'),
  nflWeather:()=>import('./nfl-weather-page.mjs'),
  boards:()=>import('./evidence-boards.mjs'),
  bookLag:()=>import('./book-lag-page.mjs'),
  plusEv:()=>import('./plus-ev-page.mjs'),
  calculators:()=>import('./calculators.mjs'),
  priceFinder:()=>import('./price-finder-page.mjs'),
  nbaTrends:()=>import('./nba-trends.mjs'),
  injuryNews:()=>import('./nba-injury-news.mjs'),
  tonight:()=>import('./tonight.mjs'),
  nbaLive:()=>import('./nba-live-page.mjs'),
  models:()=>import('./models.mjs'),
  marketWatch:()=>import('./market-watch.mjs'),
  college:()=>import('./college.mjs'),
  ufc:()=>import('./fights.mjs').then(m=>({page:m.fightsPage,load:m.fightsLoad,refresh:m.fightsRefresh})),
  tracker:()=>import('./tracker.mjs'),
  sources:()=>import('./sources.mjs'),
  parlayTracker:()=>import('./nba-parlay-tracker.mjs'),
  nbaResults:()=>import('./nba-parlay-results.mjs'),
  nflParlayTracker:()=>import('./nfl-parlay-tracker.mjs'),
};
const minutes=5*60000;
// load: the module's data function (args: what to pass it), stored on the shared state under key.
// page: the module's page function. It gets the stored data, then any pageArgs.
// every: how often an open page checks for newer data. stamp: what changes when the data does.
// Pages with only a page entry have their own loading steps in app.mjs.
const boards={module:'boards',load:'loadBoards',key:'boards',name:'This board',every:minutes,stamp:x=>x.best?.updated};
const trends={module:'nflTrends',load:'loadTrends',page:'trendsPage',every:minutes,stamp:x=>x.trends.updated};
const prices={module:'priceFinder',load:'loadPriceFinder',page:'priceFinderPage',key:'priceFinder',name:'Price Finder',every:minutes,stamp:x=>x.updated};
const weather={module:'nflWeather',load:'loadWeather',key:'nflWeatherPage',name:'GOING LONG Weather',every:minutes,stamp:x=>x.week.updated};
export const views={
  'nba-trends':{module:'nbaTrends',load:'loadNbaTrends',page:'nbaTrendsPage',key:'nbaTrends',name:'GOING UP Trends'},
  'nba-book-lag':{module:'bookLag',load:'loadBookLag',page:'bookLagPage',key:'bookLag',name:'Book Lag',every:minutes,stamp:x=>x.updated+x.checked},
  'nfl-book-lag':{module:'bookLag',load:'loadNflBookLag',page:'nflBookLagPage',key:'nflBookLag',name:'Book Lag',every:minutes,stamp:x=>x.updated+x.checked},
  'nba-live':{module:'nbaLive',load:'loadNbaLive',page:'nbaLivePage',key:'nbaLive',name:'NBA Live',every:1000,offline:true,stamp:x=>(x.mark??x.updated)+'|'+x.late+'|'+x.failed},
  'nba-injury-news':{module:'injuryNews',load:'loadInjuryNews',page:'injuryNewsPage',key:'injuryNews',name:'Injury News',every:3*60000,stamp:x=>x.checked},
  'nfl-injury-news':{module:'injuryNews',load:'loadInjuryNews',args:['nfl'],page:'nflInjuryNewsPage',key:'nflInjuryNews',name:'Injury News',every:3*60000,stamp:x=>x.checked},
  'tonight':{module:'tonight',load:'loadTonight',page:'tonightPage',key:'tonight',name:'Tonight',every:3*60000,stamp:x=>x.read},
  'plus-ev':{module:'plusEv',load:'loadPlusEv',page:'plusEvPage',key:'plusEv',name:'+EV Bets',every:60000,stamp:x=>x.feeds.map(f=>f.updated+f.late).join()+x.record?.updated},
  'calculators':{module:'calculators',load:'loadCalculators',page:'calculatorsPage',key:'calculators',name:'Bet Calculators'},
  'nba-price-finder':{...prices,pageArgs:['nba']},
  'nfl-price-finder':{...prices,pageArgs:['nfl']},
  'nfl-trends':{...trends,args:['nfl'],key:'nflTrends',name:'NFL Trends'},
  'fbs-trends':{...trends,args:['fbs'],pageArgs:['fbs'],key:'fbsTrends',name:'FBS Trends'},
  'nfl-milestones':{module:'nflMilestones',load:'loadMilestones',page:'milestonesPage',key:'nflMilestones',name:'Incentives & Milestones',every:minutes,stamp:x=>x.updated},
  'nfl-weather':{...weather,page:'weatherPage'},
  'nfl-weather-research':{...weather,page:'weatherResearchPage'},
  'best-bets':{...boards,page:'bestBetsPage'},
  'nfl-teasers':{...boards,page:'teaserPage'},
  'nfl-prop-pattern':{...boards,page:'propPatternPage'},
  'payout-builder':{...boards,page:'payoutPage',every:0},
  'going-ladders':{module:'goingLadders',page:'goingLaddersPage',key:'goingLadders'},
  'christmas-ladder':{module:'christmasLadder',page:'ladderPage',key:'christmasLadder'},
  'tracker':{module:'tracker',page:'trackerPage'},
  'sources':{module:'sources',page:'sourcesPage'},
  'nba-parlay-tracker':{module:'parlayTracker',page:'parlayTrackerPage'},
  'nfl-parlay-tracker':{module:'nflParlayTracker',page:'parlayTrackerPage'}
};
