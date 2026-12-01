import {mkdir,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ESPN,scoreboard,sportPath} from '../site/feeds.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {nbaBookRecent,nbaQuotePrice} from '../site/nba-sportsbooks.mjs';
import {dateKey} from '../site/ui.mjs';
import {matchNbaGame,nbaBdlReader} from './nba-balldontlie.mjs';

export function fanaticsMoneylines(slate,providerGames,prices,now=Date.now()){
  const matched=new Map(), teams=t=>teamCode('nba',t);
  for(const game of providerGames){
    if(game.postponed||['live','final'].includes(game.status_state)||!(Date.parse(game.datetime)>now))continue;
    const local=matchNbaGame(game,slate);
    if(local?.status==='FUT'&&Date.parse(local.iso)>now)matched.set(game.id,local);
  }
  const games=new Map();
  for(const price of prices){
    const game=matched.get(price.game_id), home=nbaQuotePrice(price.moneyline_home_odds), away=nbaQuotePrice(price.moneyline_away_odds);
    if(price.vendor!=='fanatics'||!game||home==null||away==null||!nbaBookRecent(price.updated_at,now))continue;
    const previous=games.get(game.id);
    const stamp=Date.parse(price.updated_at), priorStamp=Date.parse(previous?.checked);
    if(previous&&stamp<priorStamp)continue;
    if(previous&&stamp===priorStamp&&(home!==previous.books[0]?.home||away!==previous.books[0]?.away)){
      games.set(game.id,{...previous,books:[]});continue;
    }
    games.set(game.id,{id:game.id,iso:game.iso,a:teams(game.a),h:teams(game.h),aName:game.aName,hName:game.hName,
      checked:price.updated_at,exchanges:[],books:[{name:'Fanatics',home,away,checked:price.updated_at}]});
  }
  return [...games.values()].filter(g=>g.books.length);
}

async function capture(out){
  const key=process.env.BALLDONTLIE_API_KEY;
  if(!key){console.log('Fanatics Ladder moneylines unavailable without the NBA odds credential.');return;}
  const date=dateKey();
  const read=nbaBdlReader(key,{spacing:process.env.BDL_GOAT_PAID==='true'?250:12500});
  const official=await fetch(ESPN+'/'+sportPath.nba+'/scoreboard?dates='+date.replaceAll('-',''),
    {signal:AbortSignal.timeout(10000)});
  if(!official.ok)throw new Error('ESPN NBA scoreboard unavailable');
  const payload=await official.json();
  if(!Array.isArray(payload?.events))throw new Error('ESPN NBA scoreboard format was unexpected');
  const schedules=scoreboard({events:payload.events.filter(e=>e.status?.type?.state==='pre')},'nba');
  const events=new Map(payload.events.map(e=>[String(e.id),e]));
  for(const game of schedules){
    const sides=events.get(String(game.id))?.competitions?.[0]?.competitors;
    game.aName=sides?.find(c=>c.homeAway==='away')?.team?.displayName;
    game.hName=sides?.find(c=>c.homeAway==='home')?.team?.displayName;
  }
  const bdlGames=await read('/nba/v1/games',{'dates[]':[date],per_page:100});
  if(bdlGames.status!==200||!Array.isArray(bdlGames.data)||bdlGames.more!=null)
    throw new Error('NBA odds provider schedule status '+bdlGames.status);
  const prices=[];
  let cursor=null;
  for(let i=0;i<4;i++){
    const page=await read('/nba/v2/odds',{'dates[]':[date],per_page:100,...(cursor==null?{}:{cursor})});
    if(page.status!==200||!Array.isArray(page.data))throw new Error('NBA game prices status '+page.status);
    prices.push(...page.data);
    cursor=page.more;
    if(cursor==null)break;
  }
  if(cursor!=null)throw new Error('NBA game prices exceeded the capture limit');
  const now=Date.now(), games=fanaticsMoneylines(schedules,bdlGames.data,prices,now);
  await mkdir(dirname(out),{recursive:true});
  await writeFile(out,JSON.stringify({checked:new Date(now).toISOString(),through:date,games})+'\n');
  console.log('Fanatics NBA moneylines · '+games.length+' fresh games from '+prices.filter(p=>p.vendor==='fanatics').length+
    ' Fanatics rows · '+schedules.length+' ESPN pregame games');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await capture(process.argv[2]||'site/data/market-watch/ladder-fanatics-nba.json');
