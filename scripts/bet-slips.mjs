// Bet slips: sends the sportsbooks' own numbers for each bet to GOING's Worker (workers/live-prices/slips.mjs), where the pages look up
// the bets they show. The loops that already read prices pass their answer on, which costs no extra requests. Each deploy also reads the
// bet types those loops skip. A failure here is logged and never stops the caller.
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {gameLine,gameOf,keyMissing,propOffers,proplineReader,readBoard} from './propline.mjs';
import {marketsOf,stats} from './propline-quotes.mjs';
import {more} from '../site/book-lag-names.mjs';
import {normName} from '../site/quote-core.mjs';
import {teamKey} from '../site/bet-links.mjs';
import {liveKey} from './live-key.mjs';

const extra={
  nba:{player_first_basket:'First basket',player_first_field_goal:'First field goal',player_most_pra:'Most PRA',player_points_rebounds:'Pts+Reb',player_points_assists:'Pts+Ast',
    player_rebounds_assists:'Reb+Ast',player_blocks_steals:'Stl+Blk'},
  nfl:{player_rush_attempts:'Rush attempts',player_pass_attempts:'Pass attempts',player_pass_completions:'Completions',player_pass_interceptions:'Interceptions'}
};
export const slipTable=sport=>({...stats[sport],...more[sport],...extra[sport]});
const letters={fanatics:'f',draftkings:'d'}, chance=a=>a>0?100/(a+100):-a/(100-a);

// The provider names these "1st Points Scorer" and "1st Touchdown Scorer", which reads like a part of the game.
const first=new Set(['player_first_basket','player_first_field_goal','player_1st_td']), plainFirst=events=>events.map(e=>({...e,bookmakers:(e.bookmakers||[]).map(b=>({...b,
  markets:(b.markets||[]).map(m=>first.has(m.key)?{...m,description:String(m.description??'').replace(/\b1st (?!half|quarter)/i,'')}:m)}))}));
const shortest=-3000;   // a price shorter than this is on no page

const wantedOf=(sport,{markets,period})=>{const asked=new Set(markets);return Object.entries(slipTable(sport)).filter(([k])=>asked.has(k.split(':')[0])&&(period==='all'||!/:[hq]\d$/.test(k))).map(([,name])=>name);};
// Provider events -> one small file per game. `markets` are the ones the read asked for: one that came back empty is off the board.
export function slipGames(sport,events,{markets,period,now=Date.now()}={}){
  events=plainFirst(events);
  const table=slipTable(sport), wanted=wantedOf(sport,{markets,period}), games=new Map();
  const add=game=>{
    const a=teamKey(sport,game.a), h=teamKey(sport,game.h), id=[sport,game.date,a+'@'+h].join('|');
    return games.get(id)??games.set(id,{id,day:game.date,a,h,iso:game.iso,e:{},m:Object.fromEntries(wanted.map(m=>[m,{}])),main:{}}).get(id);
  };
  // A game with every bet pulled is sent as well, empty, so its old prices go away.
  for(const e of events){const game=gameOf(sport,e);if(game&&Date.parse(game.iso)-now<864e5)add(game);}
  for(const o of [...propOffers(sport,events,now,{lines:true}),...propOffers(sport,events,now,{lines:true,live:true})]){
    const c=letters[o.book], market=table[o.market];
    if(!c||!market||!o.ids||o.american<shortest||c==='f'&&(!o.ids[1]||!o.ids[2]))continue;
    const g=add(o.game), {a,h}=g;
    const who=!gameLine(o.market)?normName(o.player):o.player.includes('@')?a+'@'+h:teamKey(sport,o.player);
    const key=who+'|'+o.line+'|'+(o.side==='Under'?'U':o.kind==='milestone'?'M':'O');
    g.e[c]=String(o.ids[2]);
    const at=(g.m[market]??={})[key]??={};
    at[c]??=c==='f'?[o.american,String(o.ids[0]),String(o.ids[1])]:[o.american,String(o.ids[0])];
  }
  // The main line is the one closest to an even bet.
  for(const g of games.values())for(const c of ['f','d']){
    const main={};
    for(const [market,to] of [['Spread','s'],['Total','t']]){
      let best=1;
      for(const [k,v] of Object.entries(g.m[market]??{})){
        const [who,line,side]=k.split('|'), under=g.m[market][who+'|'+line+'|U']?.[c];
        if(side!=='O'||!v[c]||!under)continue;
        const away=Math.abs(chance(v[c][0])-chance(under[0]));
        if(away<best){best=away;main[to]=Number(line);}
      }
    }
    if(g.m.Spread||g.m.Total)g.main[c]=main;
  }
  return [...games.values()];
}

const againMs=20*60000, farMs=3*3600000, farEveryMs=5*60000, batch=700_000;
// Returns send(sport, events, {markets, period}). Only games that changed are sent (a game over 3 hours away at most every 5 minutes, to stay inside the free plan's daily writes), and everything again every 20 minutes.
export function slipSender({token=process.env.CLOUDFLARE_API_TOKEN,url=process.env.SLIPS_URL?.trim()||'https://live.goingplaybook.com/slips',post=fetch,now=()=>Date.now(),log=console.log}={}){
  const key=liveKey(token), sent=new Map(), busy=new Set();
  if(!key)return async()=>null;
  const put=async body=>{
    const r=await post(url,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(body)});
    if(!r.ok)throw new Error('the live Worker answered HTTP '+r.status);
  };
  return async(sport,events,read)=>{
    if(busy.has(sport))return null;
    busy.add(sport);
    try{
      const at=new Date(now()).toISOString(), games=slipGames(sport,events,{...read,now:now()}), seen=games.map(g=>g.id);
      const news=games.map(g=>({g,text:JSON.stringify(g)})).map(x=>({...x,hash:createHash('sha256').update(x.text).digest('hex')}))
        .filter(x=>{const old=sent.get(x.g.id);return !old||now()-old.at>againMs||old.hash!==x.hash&&(Date.parse(x.g.iso)-now()<farMs||now()-old.at>=farEveryMs);});
      const groups=[[]];let size=0;
      for(const x of news){if(size+x.text.length>batch&&groups.at(-1).length){groups.push([]);size=0;}groups.at(-1).push(x);size+=x.text.length;}
      if(!games.length)return 0;
      for(const group of groups){
        await put({sport,at,seen,read:wantedOf(sport,read),games:group.map(x=>x.g)});
        for(const x of group)sent.set(x.g.id,{hash:x.hash,at:now()});
      }
      return news.length;
    }catch(e){log('::warning::Bet slips were not updated ('+sport+'): '+e.message);return null;}
    finally{busy.delete(sport);}
  };
}

async function main(){
  if(!process.env.PROPLINE_API_KEY){console.log('Bet slips: '+keyMissing+'.');return;}
  if(!liveKey(process.env.CLOUDFLARE_API_TOKEN)){console.log('Bet slips are off: CLOUDFLARE_API_TOKEN is not set.');return;}
  const read=proplineReader(process.env.PROPLINE_API_KEY,{reserve:600,timeout:90000}), send=slipSender();
  await Promise.all(['nba','nfl'].map(async sport=>{
    const markets=marketsOf(slipTable(sport));
    try{const n=await send(sport,await readBoard(read,sport,markets,'draftkings,fanatics','all',true),{markets,period:'all'});console.log('Bet slips, '+sport+': '+(n??0)+' games sent.');}
    catch(e){console.log('::warning::Bet slips, '+sport+': '+e.message);}
  }));
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
