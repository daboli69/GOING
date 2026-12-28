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
import {implied} from '../site/math.mjs';
import {opportunityMeans} from '../site/nba-opportunity.mjs';
import {gameClock,kalshiChance,liveProjection,liveStats,statKey} from '../site/nba-live-core.mjs';
import {dayET,gameOf,legOf,propOffers,proplineReader,readBoard} from './propline.mjs';
import {liveKey} from './live-key.mjs';
import {slipSender} from './bet-slips.mjs';

export const RULES={everySec:60,beforeMin:12,startWithinMin:45,minutes:165,reserve:350,lineSpread:3,oldPriceMin:3,pairedSec:90,idleSec:600};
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
const uneven=pair=>Math.abs(implied(pair.Over)-implied(pair.Under));
export function pregameLines(offers){
  const by=new Map();
  for(const o of offers){
    if(o.kind!=='over_under'||!books[o.book]||!liveStats[o.market])continue;
    const k=[normName(o.player),liveStats[o.market]].join('|'), b=by.get(k)??by.set(k,{}).get(k);((b[o.book]??={})[o.line]??={})[o.side]=o.american;
  }
  const out={};
  for(const [k,b] of by)for(const book of ['fanatics','draftkings']){
    const two=Object.entries(b[book]||{}).filter(([,p])=>p.Over!=null&&p.Under!=null).sort((x,y)=>uneven(x[1])-uneven(y[1]))[0];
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
// The offer to show for one line: over/under before a "15+" milestone, then the one seen last.
const best=(list,line)=>list.filter(o=>o.line===line).sort((x,y)=>(x.kind==='milestone')-(y.kind==='milestone')||Date.parse(y.checked)-Date.parse(x.checked))[0]??null;
const round3=x=>x==null?null:+x.toFixed(3);

// One game: its provider event's live offers + ESPN's box score -> what the page shows.
// `idle`: players who have not played for ten minutes of game time (hurt, or out of the rotation tonight).
export function liveGame({game,box,offers,pre,projections,idle=new Set(),now=Date.now()}){
  const clock=gameClock(box.period,box.clock), lead=box.sh-box.sa, mine=offers.filter(o=>o.game.id===game.event);
  const groups=new Map(), of=(market,player)=>market+'|'+normName(player);
  for(const o of mine){const k=of(o.market,o.player);(groups.get(k)??groups.set(k,[]).get(k)).push(o);}
  // One line at every book: each book's price for one side, Kalshi's chance for it, and the age of the oldest price shown. `apart` names
  // the books whose price and Kalshi's were not seen at about the same time: a gap between those two can be the clock, not the price.
  const offerOf=(list,side,line)=>{
    const at=(book,s)=>best(list.filter(o=>o.book===book&&o.side===s&&(book!=='kalshi'||o.kind==='over_under')),line), seen=o=>Date.parse(o.checked);
    const k=[at('kalshi','Over'),at('kalshi','Under')], c=k[0]&&k[1]?kalshiChance(k[0].american,k[1].american):null, out={line,chance:round3(c==null?null:side==='Over'?c:1-c),prices:{},apart:[]};
    let oldest=c==null?Infinity:Math.min(seen(k[0]),seen(k[1]));
    for(const [b,name] of Object.entries(books)){
      const o=at(b,side);if(!o)continue;
      out.prices[name]=o.american;oldest=Math.min(oldest,seen(o));
      if(c!=null&&Math.max(Math.abs(seen(o)-seen(k[0])),Math.abs(seen(o)-seen(k[1])))>RULES.pairedSec*1000)out.apart.push(name);
    }
    out.age=Number.isFinite(oldest)?Math.max(0,Math.round((now-oldest)/1000)):null;
    return out;
  };
  // How likely the Over is, from Kalshi, or from a book's own two prices without its margin.
  const chanceOf=(list,line)=>offerOf(list,'Over',line).chance??Object.keys(books).map(b=>{const [a,z]=['Over','Under'].map(s=>implied(best(list.filter(o=>o.book===b&&o.side===s),line)?.american));return a&&z?a/(a+z):null;}).find(x=>x!=null)??null;
  const lines=[];
  for(const market of ['h2h','spreads','totals']){
    const list=mine.filter(o=>o.market===market), booked=[...new Set(list.filter(o=>books[o.book]).map(o=>o.line))];
    // The lines nearest to even, the same ones for both sides.
    const near=booked.map(line=>({line,c:chanceOf(list,line)})).filter(x=>x.c!=null).sort((x,y)=>Math.abs(x.c-.5)-Math.abs(y.c-.5)).slice(0,market==='h2h'?1:RULES.lineSpread).map(x=>x.line).sort((x,y)=>x-y);
    for(const side of ['Under','Over'])for(const line of near){       // away or under first
      const x=offerOf(list,side,line);if(!Object.keys(x.prices).length)continue;
      lines.push({...x,market:market==='h2h'?'Moneyline':market==='spreads'?'Spread':'Total',side,team:market==='totals'?null:side==='Over'?game.h:game.a,line:market==='h2h'?null:market==='spreads'?(side==='Over'?-line:line)||0:line});
    }
  }
  const players=[];
  for(const p of box.players)for(const [market,stat] of Object.entries(liveStats)){
    const k=normName(p.name)+'|'+stat, line=pre[k]?.line??null, list=groups.get(of(market,p.name))||[];
    if(line==null&&!list.length)continue;
    const going=projections[normName(p.name)+'|'+p.team]??null, usual=going?.minutes??null, mean=going?.[statKey[stat]]??null, have=p.have[stat], ahead=p.team===game.h?lead:-lead, resting=idle.has(p.id)&&(usual??0)>=20;   // a bench player can sit this long on a normal night
    const heading=resting?null:liveProjection({pre:line??mean,have,minutes:p.min,usual,fouls:p.pf,lead:ahead,left:clock.left});
    const main={};
    for(const b of Object.keys(books)){const m=pregameLines(list.filter(o=>o.book===b))[k];if(m)main[books[b]]=m.line;}
    // Both sides of a line he has not passed yet, for his pregame line and for any line the books moved to.
    const both=l=>({line:l,over:offerOf(list,'Over',l),under:offerOf(list,'Under',l)});
    const open=line!=null&&line>have;
    players.push({name:p.name,team:p.team,starter:p.starter,on:p.on,min:p.min,pf:p.pf,stat,have,pre:line,going:mean==null?null:+mean.toFixed(1),usual:usual==null?null:Math.round(usual),
      heading:heading?+heading.final.toFixed(1):null,...(resting?{idle:true}:{}),at:open?both(line):null,now:[...new Set(Object.values(main))].filter(l=>l!==line).map(both)});
  }
  return {id:game.id,a:game.a,h:game.h,iso:game.iso,status:box.status,period:box.period,clock:box.clock,detail:box.detail,sa:box.sa,sh:box.sh,left:Math.round(clock.left),priced:mine.length>0,lines,players};
}

// Remembers when each player's minutes last moved. A bench player who has not come in yet is not idle; one who played and stopped is.
export function idlePlayers(seen,game,box,rules=RULES){
  const {played}=gameClock(box.period,box.clock), out=new Set();
  for(const p of box.players){
    const k=game+'|'+p.id, last=seen[k];
    if(!last||last.min!==p.min)seen[k]={min:p.min,played};
    else if(p.min>0&&played-last.played>=rules.idleSec)out.add(p.id);
  }
  return out;
}
export function projectionMap(state){
  const out={};
  for(const p of Object.values(state?.players||{})){const m=opportunityMeans(p);if(m)out[normName(p.name)+'|'+code(p.team)]={minutes:m.minutes,pts:m.pts,reb:m.reb,ast:m.ast,tpm:m.tpm};}
  return out;
}
const json=async(url,ms=12000)=>{const r=await fetch(url,{signal:AbortSignal.timeout(ms)});if(!r.ok)throw new Error(new URL(url).host+' HTTP '+r.status);return r.json();};
const same=(a,b)=>code(a.a)===code(b.a)&&code(a.h)===code(b.h)&&Math.abs(Date.parse(a.iso)-Date.parse(b.iso))<3*36e5;

// One pass. `memory` carries pregame lines and projections from pass to pass.
export async function pass({read,get=json,slips=null,memory,now=Date.now(),rules=RULES}){
  const days=[dayET(now-6*36e5),dayET(now)].filter((d,i,l)=>l.indexOf(d)===i);
  const slate=(await Promise.all(days.map(d=>get(`${ESPN}/${sportPath.nba}/scoreboard?dates=${d.replaceAll('-','')}`)))).flatMap(j=>{
    const raw=new Map((j.events||[]).map(e=>[e.id,e.status]));
    return scoreboard(j,'nba').map(g=>{const s=raw.get(g.id);return {...g,a:code(g.a),h:code(g.h),period:s?.period??null,clock:s?.displayClock??null,detail:s?.type?.shortDetail??null,off:s?.type?.state==='post'&&!s.type.completed};});
  }).filter(g=>!g.off);   // postponed or canceled
  const live=slate.filter(g=>g.status==='LIVE'), soon=slate.filter(g=>g.status==='FUT'&&Date.parse(g.iso)-now<rules.beforeMin*6e4&&now-Date.parse(g.iso)<90*6e4);
  const next=Math.min(...slate.filter(g=>g.status==='FUT'&&Date.parse(g.iso)>now).map(g=>Date.parse(g.iso)));
  if(!live.length&&!soon.length)return {file:null,next};
  memory.pre??={};memory.tried??={};memory.box??={};
  if(!Object.keys(memory.projections??{}).length)memory.projections=projectionMap(await get(site+'/data/models/nba-opportunity.json',30000).catch(()=>null));
  const problems=[], events=await readBoard(read,'nba',markets,bookmakers,undefined,true).catch(e=>{problems.push(e.message);return [];});
  slips?.('nba',events,{markets});   // keeps the bet slip links current during games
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
    // No player stats this time: keep the last ones, with the score and clock from the scoreboard.
    const fresh=await get(`${ESPN}/${sportPath.nba}/summary?event=${g.id}`).then(boxOf).catch(()=>null), good=!!fresh?.players.length;
    if(good)memory.box[g.id]=fresh;else problems.push(g.a+' at '+g.h+' player stats');
    const last=memory.box[g.id]??{players:[]}, box=good&&fresh.period>0?fresh:{...last,status:'LIVE',period:g.period,clock:g.clock,detail:g.detail,sa:g.sa,sh:g.sh};
    const idle=idlePlayers(memory.minutes??={},g.id,box,rules);
    return liveGame({now,idle,game:{...g,event:event?.id??null},box,offers,pre:memory.pre[g.id]||{},projections:memory.projections});
  })));
  return {file:{updated:new Date().toISOString(),games:games.sort((a,b)=>a.iso.localeCompare(b.iso)),soon:soon.map(g=>({a:g.a,h:g.h,iso:g.iso})),problems},next};
}

export async function watch({read,get=json,slips=null,put,load=async()=>null,minutes=RULES.minutes,now=()=>Date.now(),sleep=wait,rules=RULES,log=console.log}){
  const end=now()+minutes*6e4, kept=await load().catch(()=>null), memory={pre:kept?.pre??{}};
  // Lines of games that ended days ago are not carried along.
  for(const k of Object.keys(memory.pre))if(!kept?.games?.some(g=>g.id===k)&&!(now()-Date.parse(kept?.updated)<4*36e5))delete memory.pre[k];
  let sent=kept?.games?.length||kept?.soon?.length?1:0;   // a file left by an earlier run is cleared too
  while(now()<end){
    const started=now();
    try{
      const {file,next}=await pass({read,get,slips,memory,now:started,rules});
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
  await watch({read,slips:slipSender(),load:()=>json(url),put:async file=>{
    const r=await fetch(url,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(file)});
    if(!r.ok)throw new Error('the live Worker answered HTTP '+r.status);
  }});
  if(read.usage)console.log(`Odds provider: ${read.usage.used} of ${read.usage.limit} requests used today.`);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
