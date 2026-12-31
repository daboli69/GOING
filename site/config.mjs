import {nhlBestEdge} from './pick-core.mjs';
// Site root, derived from where this module is served (works at / locally and /GOING/ on GitHub Pages).
export const BASE=new URL('./',import.meta.url).pathname;
export const NBA_MAIN_LINES_FEED='https://raw.githubusercontent.com/daboli69/GOING/refs/heads/nba-live-lines/';
export const NBA_MAIN_LINES_CONTENTS='https://api.github.com/repos/daboli69/GOING/contents/';
export const christmasLadder={path:'christmas-ladder/',start:'2026-12-01',end:'2026-12-25',shortestPrice:-400};
// The menu, home page and tool list show the Christmas Ladder only while it runs. Its address keeps working for saved logs.
export const christmasOpen=day=>day>=christmasLadder.start&&day<=christmasLadder.end;
export const sections={
  nba:{name:'GOING UP',word:'UP',sport:'Basketball',league:'NBA',home:'up/'},
  nfl:{name:'GOING LONG',word:'LONG',sport:'Football',league:'NFL',home:'long/'},
  nhl:{name:'GOING GOAL',word:'GOAL',sport:'Hockey',league:'NHL',home:'goal/'},
  mlb:{name:'GOING YARD',word:'YARD',sport:'Baseball',league:'MLB',home:'yard/',offSeasonUntil:'2027-03-20'},
  cbb:{name:'GOING CBB',word:'CBB',sport:'Men’s college basketball',league:'CBB',home:'cbb/'},
  cwb:{name:'GOING CWB',word:'CWB',sport:'Women’s college basketball',league:'CWB',home:'cwb/'},
  fbs:{name:'GOING FBS',word:'FBS',sport:'College football',league:'FBS',home:'fbs/models.html'},
  ufc:{name:'GOING FIGHTS',word:'FIGHTS',sport:'Mixed martial arts',league:'UFC',home:'fights/'}
};
// A sport marked offSeasonUntil is left out of the menus and the home page until that date; its pages still work by address.
export const inSeason=(x,day=new Date().toISOString().slice(0,10))=>!x.offSeasonUntil||day>=x.offSeasonUntil;
// [title, path relative to BASE, view id]. Titles double as view keys inside the sport modules, so keep them stable.
// NBA and NFL share one order: tonight (this week for the NFL), bets, parlays, research, record. The other sports have fewer pages and keep
// theirs: Forecasts, Matchups, Props, Parlays, Promos, Record.
export const menus={
  ufc:{
    Forecasts:[['Ensemble Forecasts','fights/forecasts.html','ufc-forecasts']],
    Matchups:[['Fight Cards','fights/','ufc-cards'],['Fighter Stats','fights/fighter-stats.html','ufc-fighters'],['Fight Lines','fights/fight-lines.html','ufc-lines']]
  },
  cbb:{
    Forecasts:[['Ensemble Forecasts','cbb/models.html','cbb-ensemble'],['Market Watch','cbb/market-watch.html','market-watch']],
    Matchups:[['Winner Forecasts','cbb/','college-slate'],['Team Stats','cbb/team-stats.html','college-teams'],['Player Leaders','cbb/player-leaders.html','college-players']]
  },
  cwb:{
    Forecasts:[['Market Watch','cwb/market-watch.html','market-watch']],
    Matchups:[['Slate Standouts','cwb/','college-slate'],['Team Stats','cwb/team-stats.html','college-teams'],['Player Leaders','cwb/player-leaders.html','college-players']]
  },
  fbs:{
    Forecasts:[['Ensemble Forecasts','fbs/models.html','fbs-ensemble'],['Market Watch','fbs/market-watch.html','market-watch']],
    Matchups:[['Game Previews','fbs/','college-slate'],['Game Lines','fbs/game-lines.html','college-lines'],['Playoff Bracket','fbs/playoff.html','fbs-playoff'],['Team Stats','fbs/team-stats.html','college-teams'],['Trends','fbs/trends.html','fbs-trends']]
  },
  nfl:{
    'This Week':[['Ensemble Forecasts','long/','nfl-models'],['Game Previews','long/game-previews.html','nfl-preview'],['Injury News','long/injury-news.html','nfl-injury-news'],['Incentives & Milestones','long/milestones.html','nfl-milestones'],['Market Watch','long/market-watch.html','market-watch']],
    Bets:[['Book Lag','long/book-lag.html','nfl-book-lag'],['Price Finder','long/price-finder.html','nfl-price-finder'],['Receiving','long/player-props.html#receiving','nfl-props'],['Rushing','long/player-props.html#rushing','nfl-props'],['Passing','long/player-props.html#passing','nfl-props'],['TD Board','long/td-board.html','nfl-tdboard'],['Best Plays','long/best-plays.html','nfl-best'],['Teaser Finder','long/teasers.html','nfl-teasers']],
    Parlays:[['Suggested Parlays','long/suggested-parlays.html','nfl-parlays'],['Target Odds Parlay','long/target-odds.html','nfl-target-odds'],['Same-Game Parlays','long/same-game-parlays.html','nfl-sgp'],['Fanatics TD Jackpot','long/fanatics-td-jackpot.html','nfl-td-jackpot'],['King of the Endzone','long/promo-tools.html','endzone']],
    Research:[['Trends','long/trends.html','nfl-trends'],['Weather Plays','long/weather.html','nfl-weather'],['Weather Research','long/weather-research.html','nfl-weather-research'],['TD Data','long/td-data.html','td'],['Opening Drive Tool','long/opening-drives.html','drives'],['Prop Pattern','long/prop-pattern.html','nfl-prop-pattern']],
    Record:[['Parlay Leg Record','long/parlay-tracker.html','nfl-parlay-tracker']]
  },
  nba:{
    Tonight:[['Ensemble Forecasts','up/','nba-models'],['NBA Live','up/live.html','nba-live'],['Injury News','up/injury-news.html','nba-injury-news'],['Market Watch','up/market-watch.html','market-watch']],
    Bets:[['Book Lag','up/book-lag.html','nba-book-lag'],['Price Finder','up/price-finder.html','nba-price-finder'],['Prop Leans','up/prop-leans.html','nba-prop-leans'],['All Props','up/all-props.html','nba-props'],['Points','up/points.html','nba-props'],['Threes','up/threes.html','nba-props'],['Assists','up/assists.html','nba-props'],['Rebounds','up/rebounds.html','nba-props'],['Assist Spots','up/assist-spots.html','nba-props'],['1st Basket','up/first-basket.html','basket']],
    Parlays:[['Suggested Parlays','up/suggested-parlays.html','nba-parlays'],['Same-Game Pricer','up/same-game-pricer.html','nba-sgp'],['Fanatics NBA Jackpot','up/fanatics-nba-jackpot.html','nba-jackpot'],['King of the Court','up/promo-tools.html','court']],
    Research:[['Trends','up/trends.html','nba-trends'],['Matchup Keys','up/matchup-keys.html','keys'],['Slate Standouts','up/standouts.html','standouts'],['Role Changes','up/role-changes.html','nba-roles'],['Zone Matchup Targets','up/zones.html','zones'],['Player Types','up/types.html','types'],['Shot Charts','up/shot-charts.html','shotcharts'],['Schedule Spots','up/schedule-spots.html','nba-spots'],['League Stats Chart','up/league.html','league']],
    Record:[['Parlay Leg Record','up/parlay-tracker.html','nba-parlay-tracker'],['Fair Price Calibration','up/fair-prices.html','nba-fair'],['Research Log','up/research-log.html','nba-lab']]
  },
  nhl:{
    Forecasts:[['Ensemble Forecasts','goal/models.html','nhl-ensemble'],['Market Watch','goal/market-watch.html','market-watch']],
    Matchups:[['Game Previews','goal/','nhl-preview'],['Line Matchups','goal/lines.html','nhl-lines']],
    Props:[['Best Plays','goal/best.html','nhl-props'],['Shots','goal/shots.html','nhl-props'],['Goals','goal/goals.html','nhl-props'],['Points','goal/points.html','nhl-props'],['Saves','goal/saves.html','nhl-props']],
    Promos:[['King of the Crease','goal/promo-tools.html','crease'],['Icebreaker','goal/promo-tools.html#icebreaker','ice'],['King of the Hat Trick','goal/promo-tools.html#hattrick','hat']]
  },
  mlb:{
    Forecasts:[['HR Board','yard/','yard-board'],['Top Plays','yard/top-plays.html','yard-top'],['Top Picks','yard/top-picks.html','yard-picks'],['Daily Card','yard/daily-card.html','yard-daily'],['Signal Convergence','yard/convergence.html','yard-converge'],['Market Watch','yard/market-watch.html','market-watch']],
    Matchups:[['Game Scan','yard/games.html','yard-games'],['Pitchers & Bullpens','yard/pitchers.html','yard-arms'],['Team vs Pitch Mix','yard/pitch-mix.html','yard-pitchmix'],['Split Overlaps','yard/splits.html','yard-splits'],['Target Teams','yard/targets.html','yard-targets'],['Weather & Parks','yard/weather.html','yard-weather']],
    Props:[['Hits & H+R+RBI','yard/hits.html','yard-hits'],['King of the Bases','yard/total-bases.html','yard-tb'],['Pitcher Strikeouts','yard/strikeouts.html','yard-ks'],['Game Totals','yard/game-totals.html','yard-totals'],['Edge Finder','yard/edge-finder.html','yard-edge'],['Price Research','yard/price-research.html','yard-price'],['Alt Line Finder','yard/alt-lines.html','yard-alt']],
    Parlays:[['Parlays & Jackpots','yard/parlays.html','yard-parlays'],['Parlay Builder','yard/parlay-builder.html','yard-sgp'],['Parlay Scanner','yard/parlay-scanner.html','yard-scanner'],['Ladder Challenge','yard/ladder.html','yard-ladder']],
    Record:[['Model Record','yard/record.html','yard-record'],['HR Calendar','yard/calendar.html','yard-calendar'],['HR Patterns','yard/patterns.html','yard-patterns'],['My Bets','yard/bets.html','yard-bets'],['CLV','yard/clv.html','yard-clv'],['Guide & FAQ','yard/guide.html','yard-guide']]
  }
};
// Closely related pages share one menu entry and a row of tabs under the title. Every page keeps its own address.
// ownTabs: the page already draws its tabs, so only the menu entry is shared.
export const tabGroups=[
  {label:'Player Props',paths:['long/player-props.html#receiving','long/player-props.html#rushing','long/player-props.html#passing'],ownTabs:true},
  {label:'Suggested Parlays',paths:['long/suggested-parlays.html','long/target-odds.html','long/same-game-parlays.html']},
  {label:'Book Lag & Prices',paths:['long/book-lag.html','long/price-finder.html']},
  {label:'Book Lag & Prices',paths:['up/book-lag.html','up/price-finder.html']},
  {label:'Parlays',paths:['up/suggested-parlays.html','up/same-game-pricer.html']},
  {label:'Weather',paths:['long/weather.html','long/weather-research.html']},
  {label:'Player Props',paths:['up/all-props.html','up/points.html','up/threes.html','up/rebounds.html','up/assists.html','up/assist-spots.html'],ownTabs:true},
  {label:'Shot Matchups',paths:['up/zones.html','up/types.html','up/shot-charts.html']},
  {label:'Player Props',paths:['goal/shots.html','goal/goals.html','goal/points.html','goal/saves.html']},
  {label:'King Tools',paths:['goal/promo-tools.html','goal/promo-tools.html#icebreaker','goal/promo-tools.html#hattrick'],ownTabs:true},
  {label:'Game Previews',paths:['fbs/','fbs/game-lines.html']},
  {label:'Picks',paths:['yard/top-plays.html','yard/top-picks.html','yard/daily-card.html','yard/convergence.html']},
  {label:'Splits',paths:['yard/splits.html','yard/targets.html']},
  {label:'Edge Finder',paths:['yard/edge-finder.html','yard/price-research.html','yard/alt-lines.html']},
  {label:'Tracker',paths:['tracker.html','sources.html']}
];
export const tabsFor=path=>tabGroups.find(g=>g.paths.includes(path));
// One menu's entries with each tab group shown once, as [label, first address, every address it covers].
export function menuEntries(items){
  const out=[],used=new Set();
  for(const [title,path] of items){
    const g=tabsFor(path);
    if(!g){out.push([title,path,[path]]);continue;}
    if(!used.has(g)){used.add(g);out.push([g.label,g.paths[0],g.paths]);}
  }
  return out;
}
// Site-wide pages that also belong in a sport's menu, before or after its own pages.
const shared={nba:{Tonight:{first:[['Every Game Tonight','tonight.html']]},Parlays:{first:[['Payout Builder','payout-builder.html'],['Bet Calculators','calculators.html']]},Record:{first:[['Pick Tracker','tracker.html']]}}};
shared.nfl={'This Week':shared.nba.Tonight,Parlays:shared.nba.Parlays,Record:shared.nba.Record};
// A sport's menu as shown: [group, entries], each entry as in menuEntries.
export const sportMenu=sport=>Object.entries(menus[sport]??{}).map(([group,items])=>[group,[...(shared[sport]?.[group]?.first??[]).map(([t,p])=>[t,p,[p]]),...menuEntries(items)]]);
// Pages people use together. They show as one row of links under the title.
export const relatedPages=[
  ['up/book-lag.html','up/price-finder.html','up/injury-news.html','payout-builder.html'],
  ['long/book-lag.html','long/price-finder.html','long/injury-news.html','payout-builder.html'],
  ['long/td-board.html','long/td-data.html','long/fanatics-td-jackpot.html','long/promo-tools.html','calculators.html'],
  ['up/injury-news.html','up/role-changes.html','up/all-props.html','up/prop-leans.html'],
  ['long/milestones.html','long/td-board.html','long/player-props.html#receiving','long/injury-news.html'],
  ['long/injury-news.html','long/game-previews.html','long/player-props.html#receiving'],
  ['up/fanatics-nba-jackpot.html','up/promo-tools.html','up/first-basket.html','calculators.html'],
  ['up/prop-leans.html','up/all-props.html','up/suggested-parlays.html','up/fanatics-nba-jackpot.html','up/promo-tools.html'],
  ['up/matchup-keys.html','up/standouts.html','up/zones.html','up/league.html'],
  ['long/game-previews.html','long/opening-drives.html','long/weather.html'],
  ['calculators.html','payout-builder.html','plus-ev.html','plays.html'],
  ['payout-builder.html','calculators.html','plus-ev.html','plays.html'],
  ['up/suggested-parlays.html','payout-builder.html','up/fanatics-nba-jackpot.html'],
  ['long/suggested-parlays.html','payout-builder.html','long/fanatics-td-jackpot.html'],
  ['tracker.html','up/research-log.html','up/fair-prices.html','up/parlay-tracker.html','long/parlay-tracker.html']
];
const names={'payout-builder.html':'Payout Builder','tracker.html':'Pick Tracker','up/parlay-tracker.html':'NBA Leg Record','long/parlay-tracker.html':'NFL Leg Record','long/player-props.html#receiving':'Player Props'};
// Every list this page starts, or else the first one it is in: [title, address], without pages already in its tabs.
export function relatedTo(path){
  const own=relatedPages.filter(x=>x[0]===path), lists=own.length?own:relatedPages.filter(x=>x.includes(path)).slice(0,1);
  const tabs=tabsFor(path)?.paths??[];
  return [...new Set(lists.flat())].filter(p=>p!==path&&!tabs.includes(p)).map(p=>[names[p]??routes.find(r=>r.path===p)?.title,p]);
}
// MLB: [name, MLB team id (logos), colour]. Codes match the hr-board feed.
export const mlbTeams={AZ:['Arizona Diamondbacks',109,'a71930'],ATL:['Atlanta Braves',144,'ce1141'],BAL:['Baltimore Orioles',110,'df4601'],BOS:['Boston Red Sox',111,'bd3039'],CHC:['Chicago Cubs',112,'0e3386'],CWS:['Chicago White Sox',145,'27251f'],CIN:['Cincinnati Reds',113,'c6011f'],CLE:['Cleveland Guardians',114,'0c2340'],COL:['Colorado Rockies',115,'33006f'],DET:['Detroit Tigers',116,'0c2340'],HOU:['Houston Astros',117,'eb6e1f'],KC:['Kansas City Royals',118,'004687'],LAA:['Los Angeles Angels',108,'ba0021'],LAD:['Los Angeles Dodgers',119,'005a9c'],MIA:['Miami Marlins',146,'00a3e0'],MIL:['Milwaukee Brewers',158,'12284b'],MIN:['Minnesota Twins',142,'002b5c'],NYM:['New York Mets',121,'ff5910'],NYY:['New York Yankees',147,'0c2340'],ATH:['Athletics',133,'003831'],OAK:['Athletics',133,'003831'],PHI:['Philadelphia Phillies',143,'e81828'],PIT:['Pittsburgh Pirates',134,'fdb827'],SD:['San Diego Padres',135,'2f241d'],SF:['San Francisco Giants',137,'fd5a1e'],SEA:['Seattle Mariners',136,'005c5c'],STL:['St. Louis Cardinals',138,'c41e3a'],TB:['Tampa Bay Rays',139,'092c5c'],TEX:['Texas Rangers',140,'003278'],TOR:['Toronto Blue Jays',141,'134a8e'],WSH:['Washington Nationals',120,'ab0003'],ARI:['Arizona Diamondbacks',109,'a71930']};
// Pages that were merged or retired: old address -> where it goes now. scripts/build.mjs writes a redirect at each one, so
// saved links keep working.
export const moved={
  'long/fanduel-td-sweepstakes.html':'long/td-board.html',
  'gta6-special.html':'updates.html',
  'up/plus-ev.html':'plus-ev.html',
  'long/plus-ev.html':'plus-ev.html'
};
export const routes=[
  {group:'',title:'GOING',path:'',id:'home',sport:'going'},
  ...Object.entries(menus).flatMap(([sport,groups])=>Object.entries(groups).flatMap(([group,entries])=>entries.map(([title,path,id])=>({group,title,path,id,sport})))),
  {group:'',title:'Christmas Ladder',path:christmasLadder.path,id:'christmas-ladder',sport:'going'},
  {group:'',title:'GOING Ladders',path:'ladders/',id:'going-ladders',sport:'going'},
  {group:'',title:'Tonight',path:'tonight.html',id:'tonight',sport:'going'},
  {group:'',title:'+EV Bets',path:'plus-ev.html',id:'plus-ev',sport:'going'},
  {group:'',title:'Best Bets',path:'best-bets.html',id:'best-bets',sport:'going'},
  {group:'',title:'Payout Builder',path:'payout-builder.html',id:'payout-builder',sport:'going'},
  {group:'',title:'Bet Calculators',path:'calculators.html',id:'calculators',sport:'going'},
  {group:'',title:'My Plays',path:'plays.html',id:'myplays',sport:'going'},
  {group:'',title:'Pick Tracker',path:'tracker.html',id:'tracker',sport:'going'},
  {group:'',title:'Source Tracker',path:'sources.html',id:'sources',sport:'going'},
  {group:'',title:'Site Updates',path:'updates.html',id:'updates',sport:'going'}
];
// Filters each view opens with. They only change what a page shows; what the tracker records is decided in the *-picks.mjs files.
export const viewDefaults={
  td:{view:'Season TDs'},'nfl-preview':{view:'Full Preview',scheme:'Raw Stats',nflDefenseGroup:'top'},drives:{view:'Opening Drive',window:'Season'},'nfl-best':{view:'Receiving',gameFilter:'All games'},
  keys:{view:'Summary',window:'Season'},standouts:{cat:'All',window:'Season'},league:{window:'Season'},
  'nba-models':{nbaAccuracyWindow:'all',nbaMarketView:'All games'},
  'nfl-models':{nflAccuracyWindow:'all'},
  'nfl-milestones':{msKind:'Bonuses',msSide:'Both',msGame:'All games'},
  'nba-parlays':{nbaMilestoneStat:'Points',nbaFullContext:'All eligible',nbaFullSample:'3'},
  'court':{kingBoard:'PRA'},
  'plus-ev':{evSport:'All',evBook:'Both',evType:'All',evSupport:'All',evAll:''},
  'nba-live':{liveGame:'All games',liveStat:'Points',liveShow:'Everyone'},
  'nba-injury-news':{injuryStatus:'All',injuryTeams:'All teams'},'nfl-injury-news':{injuryStatus:'All',injuryTeams:'All teams'},
  'nba-roles':{nbaRoleView:'Workload',nbaRoleWindow:'5',nbaRoleGame:'all',nbaInjuryFilter:'All',nbaRoleStat:'PRA'},
  'nfl-td-jackpot':{jackpotDay:'Sunday',jackpotDefense:'rush',jackpotOpp:'',jackpotMinChance:'0',jackpotQuestionable:'No',jackpotExposure:'2'},
  'nfl-trends':{trendsView:'This Week',trendsFrom:'1999',trendIds:''},
  'fbs-trends':{trendsView:'This Week',trendsFrom:'',trendIds:''},
  'calculators':{calc:'Profit Boost',pbPrice:'+300',pbOther:'-400',pbBoost:'50',pbStake:'25',pbCap:'',bbAmount:'50',bbPrice:'+400',bbOther:'-550',hgPays:'260',hgStake:'20',hgOther:'-110',hgOwn:'-110',
    hpNumber:'3',hpKind:'Push to win',hpPrice:'-110',hpOffer:'-130',foA:'-120',foB:'+100',foOffer:'',plLegs:'-110, -110, +150',plStake:'10',plMargin:'5',dbBonus:'100',dbTimes:'5',dbCost:'4.5',tbA:'+120',tbB:'-110',tbStake:'100',kpCents:'55'},
  'payout-builder':{bkBook:'Fanatics',bkPreset:'Steady (about +250)',bkStake:75,bkTarget:500,bkFan:'FanCash (winnings only)',bkMax:5,bkData:'Hide legs where the data disagrees',bkNfl:'No'},
  'nfl-tdboard':{tdMarket:'Anytime TD',tdPos:'All',tdMinEdge:'4',tdMinOdds:'',tdMaxOdds:'',tdMinRz:'0',tdMinSnap:'0',tdMaxSpread:'20',tdMinTotal:'0',
    tdWeather:'Any',tdNoQ:'No',tdDue:'No',tdDst:'Yes',tdHold:'20',tdShow:'Top 40',tdLegs:'3',tdPerGame:'Yes',tdStack:'No'},
  basket:{fbHistory:'Season',fbMinEdge:'2',fbRatio:'1.2',fbHold:'30',fbRR:'3',fbBy:'2',fbShow:'Top 30'},
  zones:{zoneMarket:'Threes',zoneView:'Best & Worst Spots',minimum:'0'},types:{view:'The 12 Types',typeFilter:'All',typeDefense:'Points'},
  'nba-props':{position:'All',pricing:'Every Player',allGames:true,gameFilter:'All games'},court:{trend:'Pregame Rank'},
  'nba-prop-leans':{leanGame:'All games',leanOnly:'All Players'},
  'nhl-props':{allGames:true,side:'Best side',skater:'All skaters',status:'All games',edge:'0',pricing:'All players',zoneMatch:'Everyone'},
  myplays:{when:'Everything',playType:'Every Type',grade:'All'},
  tracker:{sport:'',kind:'',market:'',side:'',provider:'',priceBand:'',tool:'',rating:'',window:'All recorded',lean:true,
    trackerFrom:'',trackerTo:'',trackerGroup:'sport',trackerSplit:'market',trackerOrder:'Decisions',trackerMin:'0',
    trackerResult:'Graded',trackerAdvanced:false},
  'nba-parlay-tracker':{legDecision:'All',legMarket:'All',legSide:'All',legResult:'All',legWindow:'Last 7 days',legSource:'All',legRule:'All'},
  'nfl-parlay-tracker':{legDecision:'All',legMarket:'All',legSide:'All',legResult:'All',legWindow:'All time',legSource:'All',legRule:'All'},
  'college-players':{collegeSample:'3'},
  'ufc-fighters':{fightRoster:'All listed fighters'},
  'yard-board':{floor:'All',bats:'All',gameFilter:'All games',lineup:'All lineups',hideThin:false},
  'yard-hits':{view:'Hits'},'yard-arms':{view:'Starting pitchers'},'yard-parlays':{view:'Cross-game parlays'},'yard-record':{view:'Heat tiers'}
};
export function viewSetup(r,hash=''){
  const f={...viewDefaults[r.id]};
  if(r.id==='nfl-props')f.view=({'#rushing':'Rushing','#passing':'Passing'})[hash]||'Receiving';
  if(r.id==='nhl-props'&&r.title==='Saves')f.confirm='All goalies';
  if(r.id==='nhl-props'&&r.title==='Best Plays')f.edge=String(nhlBestEdge);
  return f;
}
export const href=p=>BASE+p;
export const nflTeams={
 ARI:['Arizona Cardinals','97233f'],ATL:['Atlanta Falcons','a71930'],BAL:['Baltimore Ravens','49378b'],BUF:['Buffalo Bills','2369bc'],CAR:['Carolina Panthers','0085ca'],CHI:['Chicago Bears','c83803'],CIN:['Cincinnati Bengals','fb4f14'],CLE:['Cleveland Browns','ff3c00'],DAL:['Dallas Cowboys','365283'],DEN:['Denver Broncos','fb4f14'],DET:['Detroit Lions','0076b6'],GB:['Green Bay Packers','348371'],HOU:['Houston Texans','a71930'],IND:['Indianapolis Colts','1460aa'],JAX:['Jacksonville Jaguars','006778'],KC:['Kansas City Chiefs','e31837'],LA:['Los Angeles Rams','2557e5','lar'],LAC:['Los Angeles Chargers','0080c6'],LV:['Las Vegas Raiders','68747e'],MIA:['Miami Dolphins','008e97'],MIN:['Minnesota Vikings','6d4ea4'],NE:['New England Patriots','264e84'],NO:['New Orleans Saints','d3bc8d'],NYG:['New York Giants','1745c7'],NYJ:['New York Jets','125740'],PHI:['Philadelphia Eagles','008765'],PIT:['Pittsburgh Steelers','ffb612'],SEA:['Seattle Seahawks','376294'],SF:['San Francisco 49ers','aa0000'],TB:['Tampa Bay Buccaneers','d50a0a'],TEN:['Tennessee Titans','4b92db'],WAS:['Washington Commanders','e9a624','wsh']
};
export const nhlColors={ANA:'f47a38',BOS:'ffb81c',BUF:'286ed7',CAR:'cc0022',CBJ:'294b87',CGY:'d2001c',CHI:'cf0a2c',COL:'862633',DAL:'00865d',DET:'ce1126',EDM:'ff4c00',FLA:'c8102e',LAK:'828a8f',MIN:'2a7859',MTL:'af1e2d',NJD:'ce1126',NSH:'ffb81c',NYI:'f47d30',NYR:'2465c6',OTT:'c8102e',PHI:'f74902',PIT:'fcb514',SEA:'75a8bd',SJS:'006d75',STL:'2060b5',TBL:'3155ad',TOR:'2c6eca',UTA:'6cace4',VAN:'2878a0',VGK:'b4975a',WPG:'517bab',WSH:'c8102e'};
export const nbaPropTabs=['All Props','Points','Threes','Rebounds','Assists','Assist Spots'].map(t=>routes.find(r=>r.sport==='nba'&&r.title===t));
export const footers={mlb:['Going Yard (hr-board)','https://github.com/daboli69/hr-board','Statcast via Baseball Savant, MLB StatsAPI lineups and box scores, FanGraphs career rates.'],nfl:['nflverse-data','https://github.com/nflverse/nflverse-data','Schedules, regular-season play-by-play, and rosters.'],nba:['sportsdataverse / hoopR','https://github.com/sportsdataverse/sportsdataverse-data','ESPN box scores and play-by-play.'],nhl:['NHL public game feed','https://api-web.nhle.com/v1/score/now','Schedules, play-by-play, box scores, and standings.']};
footers.cbb=['hoopR','https://github.com/sportsdataverse/hoopR-mbb-data','Team and player box scores. Schedules and scores via ESPN. Ensemble Forecasts also use Barttorvik’s T-Rank schedule file.'];
footers.cwb=['wehoop','https://github.com/sportsdataverse/wehoop-wbb-data','Team and player box scores. Schedules and scores via ESPN.'];
footers.fbs=['cfbfastR','https://github.com/sportsdataverse/cfbfastR-cfb-data/blob/main/DATASETS.md','FBS matchup metrics. Scores and available game lines via ESPN.'];
footers.ufc=['ESPN UFC','https://www.espn.com/mma/','UFC cards, fighter statistics, results, and available fight lines.'];
