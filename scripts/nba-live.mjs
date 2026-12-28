// NBA Live: during games, once a minute, one small file for the NBA Live page: the score, each player's stats against the pregame line and
// GOING's projection, and what Fanatics, DraftKings and Kalshi charge right now. Sent to the live Worker (workers/live-prices).
// Run by .github/workflows/nba-live.yml. It stops in seconds when no game is on or about to start.
//   node scripts/nba-live.mjs           the loop
//   node scripts/nba-live.mjs --once F  one pass, written to file F
// Secrets: PROPLINE_API_KEY, CLOUDFLARE_API_TOKEN (only used to make the write key). One provider request a minute; box scores are ESPN's.
import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {ESPN,scoreboard,sportPath} from '../site/feeds.mjs';
import {normName} from '../site/quote-core.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {opportunityMeans} from '../site/nba-opportunity.mjs';
import {gameClock,kalshiChance,liveProjection,liveStats,statKey} from '../site/nba-live-core.mjs';
import {dayET,gameOf,legOf,propOffers,proplineReader,readBoard} from './propline.mjs';
import {liveKey} from './live-key.mjs';

export const RULES={everySec:60,beforeMin:12,startWithinMin:25,minutes:165,reserve:350,lineSpread:3,oldPriceMin:15};
const site='https://goingplaybook.com', code=t=>teamCode('nba',t), books={fanatics:'Fanatics',draftkings:'DraftKings'};
export const markets=['h2h','spreads','totals',...Object.keys(liveStats)];
const bookmakers='fanatics,draftkings,kalshi';
const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');

// ESPN's box score of one game -> the clock and what every player has.
export function boxOf(summary){
  const comp=summary?.header?.competitions?.[0], status=comp?.status, side=x=>comp?.competitors?.find(c=>c.homeAway===x);
  const out={status:status?.type?.completed?'FINAL':status?.type?.state==='in'?'LIVE':'FUT',period:status?.period??null,clock:status?.displayClock??null,detail:status?.type?.shortDetail??null,
    sa:Number(side('away')?.score??NaN),sh:Number(side('home')?.score??NaN),players:[]};
  for(const t of summary?.boxscore?.players||[]){
    const s=t.statistics?.[0], at=k=>s?.keys?.indexOf(k);
    for(const p of s?.athletes||[]){
      const get=k=>parseInt(p.stats?.[at(k)],10)||0;
      out.players.push({id:String(p.athlete?.id??''),name:p.athlete?.displayName??'',team:code(t.team?.abbreviation),starter:!!p.starter,on:!!p.active,min:get('minutes'),pf:get('fouls'),
        have:{Points:get('points'),Rebounds:get('rebounds'),Assists:get('assists'),Threes:get('threePointFieldGoalsMade-threePointFieldGoalsAttempted')}});
    }
  }
  return out;
}
// Each player's main line before tip, by stat. Fanatics first, DraftKings when Fanatics has none.
const middle=pair=>Math.abs((pair.Over??-110)<0?pair.Over??-110:-pair.Over);
export function pregameLines(offers){
  const by=new Map();
  for(const o of offers){
    if(o.kind!=='over_under'||!books[o.book]||!liveStats[o.market])continue;
    const k=[normName(o.player),liveStats[o.market]].join('|'), b=by.get(k)??by.set(k,{}).get(k);((b[o.book]??={})[o.line]??={})[o.side]=o.american;
  }
  const out={};
  for(const [k,b] of by)for(const book of ['fanatics','draftkings']){
    const two=Object.entries(b[book]||{}).filter(([,p])=>p.Over!=null&&p.Under!=null).sort((x,y)=>Math.abs(middle(x[1])-110)-Math.abs(middle(y[1])-110))[0];
    if(two){out[k]={line:Number(two[0]),book:books[book]};break;}
  }
  return out;
}
// The same from the provider's closing prices, for a run that starts after tip.
export function closingLines(event){
  const offers=[];
  for(const b of event?.bookmakers||[])for(const m of b.markets||[]){
    if(m.period||!liveStats[m.key]||m.line_type!=='main')continue;
    for(const o of m.outcomes||[]){const leg=legOf(o);if(leg&&Number.isFinite(o.price))offers.push({...leg,player:plain(leg.player),book:b.key,market:m.key,american:o.price});}
  }
  return pregameLines(offers);
}
const best=(list,line)=>list.filter(o=>o.line===line).sort((x,y)=>(x.kind==='milestone')-(y.kind==='milestone'))[0]??null;

// One game: its provider event's live offers + ESPN's box score -> what the page shows.
export function liveGame({game,box,offers,pre,projections}){
  const clock=gameClock(box.period,box.clock), lead=box.sh-box.sa, mine=offers.filter(o=>o.game.id===game.event);
  const chances=new Map(), of=o=>[o.market,normName(o.player),o.line].join('|');
  for(const o of mine)if(o.book==='kalshi'&&o.kind==='over_under'){const c=chances.get(of(o))??chances.set(of(o),{}).get(of(o));c[o.side]=o.american;}
  const over=(market,player,line)=>{const c=chances.get([market,normName(player),line].join('|'));return c?kalshiChance(c.Over,c.Under):null;};
  const lines=[];
  for(const market of ['h2h','spreads','totals'])for(const side of ['Under','Over']){       // away or under first
    const at={};
    for(const o of mine)if(o.market===market&&o.side===side&&books[o.book]){
      const c=over(market,o.player,o.line), chance=c==null?null:side==='Over'?c:1-c;
      // Kalshi's nearest-to-even line, or the book's when Kalshi has none, decides which spread and total are shown.
      (at[o.line]??={line:o.line,chance,prices:{}}).prices[books[o.book]]=o.american;
    }
    const near=Object.values(at).sort((x,y)=>Math.abs((x.chance??.99)-.5)-Math.abs((y.chance??.99)-.5)).slice(0,market==='h2h'?1:RULES.lineSpread).sort((x,y)=>x.line-y.line);
    for(const x of near)lines.push({market:market==='h2h'?'Moneyline':market==='spreads'?'Spread':'Total',side,team:market==='totals'?null:side==='Over'?game.h:game.a,
      line:market==='h2h'?null:market==='spreads'?(side==='Over'?-x.line:x.line)||0:x.line,chance:x.chance==null?null:+x.chance.toFixed(3),prices:x.prices});
  }
  const byPlayer=new Map();
  for(const o of mine)if(liveStats[o.market]){const k=normName(o.player)+'|'+liveStats[o.market];(byPlayer.get(k)??byPlayer.set(k,[]).get(k)).push(o);}
  const players=[];
  for(const p of box.players)for(const [market,stat] of Object.entries(liveStats)){
    const k=normName(p.name)+'|'+stat, line=pre[k]?.line??null, list=byPlayer.get(k)||[];
    if(line==null&&!list.length)continue;
    const going=projections[normName(p.name)+'|'+p.team]??null, usual=going?.minutes??null, mean=going?.[statKey[stat]]??null, have=p.have[stat], lead4=p.team===game.h?lead:-lead;
    const heading=liveProjection({pre:line??mean,have,minutes:p.min,usual,fouls:p.pf,lead:lead4,left:clock.left});
    // Prices for the Over at his pregame line, and each book's main line now.
    const offer=l=>{const prices={};for(const b of Object.keys(books)){const o=best(list.filter(o=>o.book===b&&o.side==='Over'),l);if(o)prices[books[b]]=o.american;}const c=over(market,p.name,l);return {line:l,chance:c==null?null:+c.toFixed(3),prices};};
    const main={};
    for(const b of Object.keys(books)){const m=pregameLines(list.filter(o=>o.book===b))[k];if(m)main[books[b]]=m.line;}
    const nows=[...new Set(Object.values(main))].filter(l=>l!==line).map(l=>{const x=offer(l), under={};for(const b of Object.keys(books)){const o=best(list.filter(o=>o.book===b&&o.side==='Under'),l);if(o)under[books[b]]=o.american;}return {...x,under};});
    players.push({name:p.name,team:p.team,starter:p.starter,on:p.on,min:p.min,pf:p.pf,stat,have,pre:line,going:mean==null?null:+mean.toFixed(1),usual:usual==null?null:Math.round(usual),
      heading:heading?+heading.final.toFixed(1):null,at:line!=null&&line>have?offer(line):null,now:nows});
  }
  return {id:game.id,a:game.a,h:game.h,iso:game.iso,status:box.status,period:box.period,clock:box.clock,detail:box.detail,sa:box.sa,sh:box.sh,left:Math.round(clock.left),priced:mine.length>0,lines,players};
}

export function projectionMap(state){
  const out={};
  for(const p of Object.values(state?.players||{})){const m=opportunityMeans(p);if(m)out[normName(p.name)+'|'+code(p.team)]={minutes:m.minutes,pts:m.pts,reb:m.reb,ast:m.ast,tpm:m.tpm};}
  return out;
}
const json=async(url,ms=12000)=>{const r=await fetch(url,{signal:AbortSignal.timeout(ms)});if(!r.ok)throw new Error(new URL(url).host+' HTTP '+r.status);return r.json();};
const same=(a,b)=>code(a.a)===code(b.a)&&code(a.h)===code(b.h)&&Math.abs(Date.parse(a.iso)-Date.parse(b.iso))<3*36e5;

// One pass. `memory` carries pregame lines and projections from pass to pass.
export async function pass({read,get=json,memory,now=Date.now(),rules=RULES}){
  const days=[dayET(now-6*36e5),dayET(now)].filter((d,i,l)=>l.indexOf(d)===i);
  const slate=(await Promise.all(days.map(d=>get(`${ESPN}/${sportPath.nba}/scoreboard?dates=${d.replaceAll('-','')}`)))).flatMap(j=>scoreboard(j,'nba')).map(g=>({...g,a:code(g.a),h:code(g.h)}));
  const live=slate.filter(g=>g.status==='LIVE'), soon=slate.filter(g=>g.status==='FUT'&&Date.parse(g.iso)-now<rules.beforeMin*6e4&&now-Date.parse(g.iso)<90*6e4);
  const next=Math.min(...slate.filter(g=>g.status==='FUT'&&Date.parse(g.iso)>now).map(g=>Date.parse(g.iso)));
  if(!live.length&&!soon.length)return {file:null,next};
  memory.pre??={};memory.tried??={};memory.box??={};
  memory.projections??=projectionMap(await get(site+'/data/models/nba-opportunity.json',30000).catch(()=>null));
  const problems=[], events=await readBoard(read,'nba',markets,bookmakers).catch(e=>{problems.push(e.message);return [];});
  const eventOf=new Map();
  for(const e of events){const g=gameOf('nba',e), m=g&&slate.find(x=>same(x,g));if(m)eventOf.set(m.id,{...g,live:e.live});}
  const before=propOffers('nba',events,now), offers=propOffers('nba',events,now,{lines:true,live:true}).filter(o=>now-Date.parse(o.checked)<rules.oldPriceMin*6e4);
  for(const g of slate){const e=eventOf.get(g.id);if(e&&!e.live){const lines=pregameLines(before.filter(o=>o.game.id===e.id));if(Object.keys(lines).length)memory.pre[g.id]=lines;}}
  const games=(await Promise.all(live.map(async g=>{
    const event=eventOf.get(g.id);
    if(!memory.pre[g.id]&&event&&(memory.tried[g.id]??0)<3){
      memory.tried[g.id]=(memory.tried[g.id]??0)+1;
      const close=await read(`sports/basketball_nba/events/${event.id}/odds/closing`,{markets:Object.keys(liveStats),bookmakers:'fanatics,draftkings'}).catch(()=>null), lines=closingLines(close);
      if(Object.keys(lines).length)memory.pre[g.id]=lines;
    }
    const box=await get(`${ESPN}/${sportPath.nba}/summary?event=${g.id}`).then(boxOf).catch(()=>null);
    if(!box){problems.push(g.a+' at '+g.h+' box score');return null;}
    return liveGame({game:{...g,event:event?.id??null},box,offers,pre:memory.pre[g.id]||{},projections:memory.projections});
  }))).filter(Boolean);
  return {file:{updated:new Date().toISOString(),games:games.sort((a,b)=>a.iso.localeCompare(b.iso)),soon:soon.map(g=>({a:g.a,h:g.h,iso:g.iso})),problems},next};
}

export async function watch({read,get=json,put,load=async()=>null,minutes=RULES.minutes,now=()=>Date.now(),sleep=wait,rules=RULES,log=console.log}){
  const end=now()+minutes*6e4, kept=await load().catch(()=>null), memory={pre:kept?.pre??{}};
  // Lines of games that ended days ago are not carried along.
  for(const k of Object.keys(memory.pre))if(!kept?.games?.some(g=>g.id===k)&&!(now()-Date.parse(kept?.updated)<4*36e5))delete memory.pre[k];
  let sent=0;
  while(now()<end){
    const started=now();
    try{
      const {file,next}=await pass({read,get,memory,now:started,rules});
      if(file){
        await put({...file,pre:memory.pre});sent++;
        log(`${file.updated} · ${file.games.length} live games · ${file.games.reduce((n,g)=>n+g.players.length,0)} player lines · ${Math.round((now()-started)/1000)}s`+(file.problems.length?' · missing: '+file.problems.join('; '):''));
      }else{
        // The last game just ended: say so once, so the page does not show old prices as live.
        if(sent)await put({updated:new Date(now()).toISOString(),games:[],soon:[],problems:[],pre:memory.pre});
        sent=0;
        if(!(next-now()<rules.startWithinMin*6e4)){log('No NBA game is on or about to start.');return;}
      }
    }catch(e){log('::warning::Live pass failed: '+e.message);}
    await sleep(Math.max(1000,started+rules.everySec*1000-now()));
  }
}

async function main(){
  const read=proplineReader(process.env.PROPLINE_API_KEY,{reserve:RULES.reserve}), once=process.argv.indexOf('--once');
  if(once>0){const {file,next}=await pass({read,memory:{}});if(file)await writeFile(process.argv[once+1],JSON.stringify(file));console.log(file?file.games.length+' live games written':'No live game. Next: '+new Date(next).toISOString());return;}
  const key=liveKey(process.env.CLOUDFLARE_API_TOKEN), url=process.env.LIVE_URL?.trim()||'https://live.goingplaybook.com/nba';
  if(!key){console.log('NBA Live is off: add the CLOUDFLARE_API_TOKEN repository secret. See docs/nba-live.md.');return;}
  await watch({read,load:()=>json(url),put:async file=>{
    const r=await fetch(url,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(file)});
    if(!r.ok)throw new Error('the live Worker answered HTTP '+r.status);
  }});
  if(read.usage)console.log(`Odds provider: ${read.usage.used} of ${read.usage.limit} requests used today.`);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
