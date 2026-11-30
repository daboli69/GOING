import {kickoff,upcomingNflGames} from '../site/nfl-availability.mjs';
import {newestQuote,quoteTargetMinutes} from '../site/quote-freshness.mjs';

const minute=60000;
const eastern=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const within=(stamp,ms,now)=>{
  const age=now-Date.parse(stamp);
  return age>=-2*minute&&age<=ms;
};
const gameKey=(day,g)=>[day,g.a,g.h].join('|');
const activeWindow=6*60*minute;

function feed(label,timestamp,target,now){
  return {label,timestamp:timestamp||null,target,state:!timestamp?'missing':within(timestamp,target*minute,now)?'fresh':'delayed'};
}

function prices(label,rows,games,now){
  if(!games.size)return {label,state:'outside pregame window'};
  const dates=g=>games.has(gameKey(g.date,g))&&(g.over!=null||g.under!=null);
  const priced=new Set((rows||[]).filter(q=>dates(q)&&within(q.capturedAt,quoteTargetMinutes*minute,now)).map(q=>gameKey(q.date,q)));
  const check=feed(label,newestQuote(rows,now,dates),quoteTargetMinutes,now);
  return {...check,state:!Array.isArray(rows)?'missing':!rows.length||!check.timestamp?'awaiting prices':check.state,
    freshGames:priced.size,upcomingGames:games.size};
}

export async function inspectParlayDelivery(read,now=Date.now()){
  const dates=[eastern.format(now),eastern.format(now+activeWindow)];
  const days=[...new Set(dates)];
  const [manifest,schedule,nflOdds,availability,nbaTracker,nflTracker,...nba]=await Promise.all([
    read('/data/live/manifest.json'),read('/data/nfl-schedule.json'),read('/data/live/odds-nfl.json'),
    read('/data/live/nfl-availability.json'),read('/data/tracker/parlay-legs-index.json'),read('/data/tracker/nfl-parlay-legs-index.json'),
    ...days.map(async day=>({day,slate:await read('/data/live/slate-nba-'+day+'.json'),
      odds:await read('/data/live/nba-main-lines-'+day+'.json')}))
  ]);
  const startsSoon=stamp=>Date.parse(stamp)>now&&Date.parse(stamp)<=now+activeWindow;
  const nbaGames=new Set(nba.flatMap(({day,slate})=>(Array.isArray(slate)?slate:[]).filter(g=>['FUT','PRE'].includes(g.status)&&startsSoon(g.iso)).map(g=>gameKey(day,g))));
  const nflGames=new Set(upcomingNflGames(Array.isArray(schedule)?schedule:[],now).filter(g=>startsSoon(kickoff(g.date,g.time))).map(g=>gameKey(g.date,g)));
  const nbaOdds=nba.every(x=>!Array.isArray(x.odds))?null:nba.flatMap(x=>Array.isArray(x.odds)?x.odds:[]);
  const checks=[
    feed('Public live snapshot',manifest?.updated,35,now),
    {label:'NBA slate',state:nba.some(x=>!Array.isArray(x.slate))?'missing':'available'},
    {label:'NFL schedule',state:Array.isArray(schedule)?'available':'missing'},
    prices('NBA main prices',nbaOdds,nbaGames,now),
    prices('NFL prices',Array.isArray(nflOdds)?nflOdds:null,nflGames,now),
    ...(nflGames.size?[feed('NFL availability check',availability?.checkedAt,35,now),
      feed('NFL injury source report',availability?.reportAt,180,now)]:[]),
    ...(nbaGames.size?[feed('NBA leg tracker index',nbaTracker?.updated,60,now)]:[]),
    ...(nflGames.size?[feed('NFL leg tracker index',nflTracker?.updated,60,now)]:[])
  ];
  return {manifest,nbaTracker,nflTracker,checks};
}

export function missingPublication(expected,actual){
  return ['manifest','nbaTracker','nflTracker'].filter(key=>{
    const target=Date.parse(expected[key]?.updated);
    const seen=Date.parse(actual[key]?.updated);
    return !Number.isFinite(target)||!(seen>=target);
  });
}
