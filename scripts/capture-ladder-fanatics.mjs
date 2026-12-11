import {mkdir,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {ESPN,scoreboard,sportPath} from '../site/feeds.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {ladderPropQuoteRecent} from '../site/christmas-ladder-alts.mjs';
import {dateKey} from '../site/ui.mjs';

const teams=t=>teamCode('nba',t);
const american=value=>Number.isSafeInteger(value)&&Math.abs(value)>=100?value:null;

function joinGames(slate,providerGames,now){
  const matched=new Map();
  for(const game of providerGames){
    const tip=Date.parse(game.datetime);
    if(!Number.isSafeInteger(game.id)||game.postponed||['live','final'].includes(game.status_state)||!(tip>now))continue;
    const a=teams(game.visitor_team?.abbreviation),h=teams(game.home_team?.abbreviation);
    if(!a||!h)continue;
    const matches=slate.filter(g=>g.status==='FUT'&&Date.parse(g.iso)>now&&Math.abs(Date.parse(g.iso)-tip)<=5*60000&&
      teams(g.a)===a&&teams(g.h)===h);
    if(matches.length===1)matched.set(game.id,matches[0]);
  }
  return matched;
}

export function fanaticsMoneylines(slate,providerGames,prices,now=Date.now()){
  const matched=joinGames(slate,providerGames,now);
  const games=new Map();
  for(const price of prices){
    const game=matched.get(price.game_id), home=american(price.moneyline_home_odds), away=american(price.moneyline_away_odds);
    if(price.vendor!=='fanatics'||!game||home==null||away==null||!ladderPropQuoteRecent(price.updated_at,now))continue;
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

export function fanaticsPlayerProps(slate,providerGames,players,offers,now=Date.now()){
  const matched=joinGames(slate,providerGames,now);
  const people=new Map(players.map(p=>[p.id,p])), props=new Map();
  for(const offer of offers){
    const game=matched.get(offer.game_id), p=people.get(offer.player_id), updated=Date.parse(offer.updated_at);
    if(offer.vendor!=='fanatics'||!game||!p?.first_name||!p.last_name||!Number.isSafeInteger(p.id)||
      ![teams(game.a),teams(game.h)].includes(teams(p.team?.abbreviation))||
      !/^[a-z][a-z0-9_]{0,63}$/.test(offer.prop_type??'')||
      !(updated<=now&&now-updated<=6*60*60000)||!/^\d+(?:\.\d+)?$/.test(String(offer.line_value??'')))continue;
    const kind=offer.market?.type, line=Number(offer.line_value);
    if(!Number.isFinite(line))continue;
    const sides=kind==='over_under'?{Over:offer.market.over_odds,Under:offer.market.under_odds}:
      kind==='milestone'?{Yes:offer.market.odds??offer.market.yes_odds,No:offer.market.no_odds}:{};
    const prices=Object.fromEntries(Object.entries(sides).filter(([,price])=>american(price)!=null));
    if(!Object.keys(prices).length)continue;
    const key=[game.id,p.id,offer.prop_type,line,kind].join('|'), old=props.get(key);
    if(old&&updated<Date.parse(old.checked))continue;
    if(old&&updated===Date.parse(old.checked)&&JSON.stringify(old.prices)!==JSON.stringify(prices)){
      props.set(key,{...old,prices:{}});continue;
    }
    props.set(key,{game:game.id,iso:game.iso,a:teams(game.a),h:teams(game.h),team:teams(p.team.abbreviation),player:p.first_name+' '+p.last_name,
      book:'Fanatics',market:offer.prop_type,line,kind,prices,checked:offer.updated_at});
  }
  return [...props.values()].filter(q=>Object.keys(q.prices).length)
    .sort((a,b)=>a.iso.localeCompare(b.iso)||a.player.localeCompare(b.player)||a.market.localeCompare(b.market)||a.line-b.line);
}

function bdlReader(key){
  const spacing=process.env.BDL_GOAT_PAID==='true'?250:12500;
  let next=0;
  return async (path,params)=>{
    const url=new URL(path,'https://api.balldontlie.io');
    for(const [k,v] of Object.entries(params))for(const value of Array.isArray(v)?v:[v])url.searchParams.append(k,value);
    const slot=Math.max(next,Date.now());
    next=slot+spacing;
    await wait(Math.max(0,slot-Date.now()));
    const response=await fetch(url,{headers:{Authorization:key,Accept:'application/json'},redirect:'error',
      signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('NBA odds provider returned '+response.status);
    const {data,meta}=await response.json();
    if(!Array.isArray(data))throw new Error('NBA odds provider response was unexpected');
    return {data,more:meta?.next_cursor??null};
  };
}

async function capture(out){
  const key=process.env.BALLDONTLIE_API_KEY;
  if(!key){console.log('Fanatics Ladder odds unavailable without the NBA odds credential.');return;}
  const date=dateKey();
  const read=bdlReader(key);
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
  const today={'dates[]':[date],per_page:100};
  const bdlGames=await read('/nba/v1/games',today);
  if(bdlGames.more!=null)throw new Error('NBA odds provider schedule exceeded the capture limit');
  const prices=[];
  let cursor=null;
  for(let i=0;i<4;i++){
    const page=await read('/nba/v2/odds',{...today,...(cursor==null?{}:{cursor})});
    prices.push(...page.data);
    cursor=page.more;
    if(cursor==null)break;
  }
  if(cursor!=null)throw new Error('NBA game prices exceeded the capture limit');
  const mapped=joinGames(schedules,bdlGames.data,Date.now());
  const results=await Promise.allSettled([...mapped.keys()].map(game_id=>
    read('/nba/v2/odds/player_props',{game_id,'vendors[]':['fanatics']})));
  const offers=results.flatMap(r=>r.status==='fulfilled'?r.value.data:[]).filter(q=>q.vendor==='fanatics'&&mapped.has(q.game_id));
  const ids=[...new Set(offers.map(q=>q.player_id).filter(Number.isSafeInteger))];
  const players=[];
  for(let i=0;i<ids.length;i+=100){
    try{
      const page=await read('/nba/v1/players',{'player_ids[]':ids.slice(i,i+100),per_page:100});
      players.push(...page.data);
    }catch{console.warn('Fanatics prop capture could not resolve one player batch.');}
  }
  const now=Date.now(), games=fanaticsMoneylines(schedules,bdlGames.data,prices,now);
  const props=fanaticsPlayerProps(schedules,bdlGames.data,players,offers,now);
  await mkdir(dirname(out),{recursive:true});
  await writeFile(out,JSON.stringify({checked:new Date(now).toISOString(),through:date,games,props})+'\n');
  console.log('Fanatics NBA moneylines · '+games.length+' fresh games from '+prices.filter(p=>p.vendor==='fanatics').length+
    ' Fanatics rows · '+schedules.length+' ESPN pregame games');
  console.log('Fanatics NBA prop board · '+props.length+' offers from '+results.filter(r=>r.status==='fulfilled').length+
    ' of '+mapped.size+' requested games');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await capture(process.argv[2]||'site/data/market-watch/ladder-fanatics-nba.json');
