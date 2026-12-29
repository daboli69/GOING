// Book Lag (research/edge-v3): a DraftKings or Fanatics NBA prop priced at least 2 points of chance below Kalshi's
// midpoint for the same strike and side, 60+ minutes before tip, with Kalshi's spread 4 cents or less. In the
// pre-registered test these closed +4 points toward Kalshi (t 7.4 on takeable prices, Dec 10-18; holdout t 8.1).
// Each deploy replays the tracked price histories (tracker parlay-legs-*, fanatics-nba-props-*) from Dec 19 on: the
// first flag per leg, whether the line was seen again at the same price 15 or more minutes later, its close and its result.
//   node scripts/book-lag.mjs [--now ISO]
import {readFile,writeFile,readdir,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {fanaticsQuotes,dkQuotes,normName,imp} from '../site/quote-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=process.env.GOING_DATA||join(root,'site','data'), tracker=join(data,'tracker');
const FIRST='2026-12-19', GAP=.02, SPREAD=.04, LEAD=60;
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);

export function implied(a){
  const n=Number(String(a??'').replace('+',''));
  if(!Number.isFinite(n)||Math.abs(n)<100)return null;
  return n>0?100/(n+100):-n/(-n+100);
}
const minute=iso=>iso?Date.parse(iso)/60000:null;
// Price in force at minute t: the last change at or before t. Entries are [minute, price, (under)].
export function at(path,t,i=1){
  let v=null;
  for(const p of path||[]){if(p[0]>t)break;v=p[i];}
  return v;
}
const MARKET={points:'Points',rebounds:'Rebounds',assists:'Assists',threes:'Threes','threes made':'Threes'};

// Kalshi Over (Yes) and Under (No) legs of one strike: midpoint for a side and spread at minute t.
export function kalshiState(pair,side,t){
  if(!pair?.Over||!pair?.Under)return null;
  const o=implied(at(pair.Over.path,t)), u=implied(at(pair.Under.path,t));
  if(o==null||u==null)return null;
  const mid=(o+1-u)/2;
  return {mid:side==='Over'?mid:1-mid,spread:o+u-1};
}
export function kalshiClose(pair,side,tip){
  if(!pair?.Over||!pair?.Under||tip==null)return null;
  const last=Math.min(minute(pair.Over.observedAt)??0,minute(pair.Under.observedAt)??0);
  if(!last||tip-last>LEAD||last>tip)return null;
  return kalshiState(pair,side,last);
}

// The first flag for one book price history against its Kalshi pair.
// `seen` is the last minute the book was observed showing the line. The archives record price changes, so without a later
// sighting an unchanged price can mean the line was taken down.
export function firstFlag(pair,side,bookPath,tip,{index=1,from=-Infinity,until=Infinity,seen=null}={}){
  if(!pair?.Over||!pair?.Under||tip==null)return null;
  const times=[...new Set([...(bookPath||[]),...pair.Over.path,...pair.Under.path].map(p=>p[0]))].sort((a,b)=>a-b);
  for(const t of times){
    if(t<from)continue;
    if(t>tip-LEAD||t>until)break;
    const s=kalshiState(pair,side,t), b=implied(at(bookPath,t,index));
    if(!s||b==null||s.spread>SPREAD||b>s.mid-GAP)continue;
    const later=implied(at(bookPath,t+15,index)), last=Math.max(seen??-Infinity,bookPath.at(-1)?.[0]??-Infinity);
    return {t,price:b,american:at(bookPath,t,index),mid:s.mid,gap:s.mid-b,takeable:last>=t+15&&later!=null&&Math.abs(later-b)<1e-9};
  }
  return null;
}

export function bookLagFlags(legs,fanatics,{from,now=Infinity}={}){
  const pairs=new Map(), dk=[], ids=new Map();
  for(const l of legs){
    if(!Array.isArray(l.path)||!l.path.length)continue;
    const key=[l.game,l.player,l.stat,Number(l.line)].join('|');
    ids.set(l.game+'|'+normName(l.name),l.player);
    if(l.provider==='Kalshi')(pairs.get(key)??pairs.set(key,{}).get(key))[l.side]=l;
    else if(l.provider==='DraftKings')dk.push({key,leg:l});
  }
  const flags=[];
  // A quote that has not changed for 90+ minutes while the same player's other lines at that book kept moving is
  // treated as off the board (books drop a line when the main line moves; the archive keeps the last price).
  const STALE=90, groupOf=(book,game,name,stat)=>[book,game,name,stat].join('|'), newest=new Map();
  const touch=(g,path)=>{const t=path?.at(-1)?.[0];if(t!=null&&t>(newest.get(g)??-Infinity))newest.set(g,t);};
  for(const {leg} of dk)touch(groupOf('DraftKings',leg.game,leg.name,leg.stat),leg.path);
  for(const o of fanatics){const st=MARKET[String(o.market).toLowerCase()];if(st)touch(groupOf('Fanatics',o.game,o.player,st),o.path);}
  const add=(key,side,book,path,index,base,seen)=>{
    const pair=pairs.get(key), tip=minute(base.tip);
    const f=firstFlag(pair,side,path,tip,{index,from,until:now,seen});
    if(!f)return;
    const close=kalshiClose(pair,side,tip), result=pair[side]?.result;
    // Where the price stands now: a flag only stays open while the book is still below Kalshi's current midpoint.
    const nowT=Number.isFinite(now)?now:Infinity, ks=kalshiState(pair,side,nowT), bn=implied(at(path,nowT,index));
    const posted=(path.at(-1)?.[0]??-Infinity)>=(newest.get(groupOf(book,base.game,base.name,base.stat))??Infinity)-STALE;
    const live=!!(posted&&ks&&bn!=null&&ks.spread<=SPREAD&&bn<=ks.mid-GAP);
    flags.push({id:[key,side,book].join('|'),date:base.date,game:base.game,tip:base.tip,name:base.name,stat:base.stat,side,line:base.line,book,
      flaggedAt:new Date(f.t*60000).toISOString(),price:f.price,american:f.american,kalshiMid:f.mid,gap:f.gap,takeable:f.takeable,
      close:close?.mid??null,clv:close?close.mid-f.price:null,result:result==='won'?1:result==='lost'?0:null,...(result==='void'?{void:true}:{}),
      live,now:live?{american:at(path,nowT,index),price:bn,kalshiMid:ks.mid,gap:ks.mid-bn}:null});
  };
  for(const {key,leg} of dk)add(key,leg.side,'DraftKings',leg.path,1,{date:leg.date,game:leg.game,tip:leg.tip,name:leg.name,stat:leg.stat,line:Number(leg.line)},minute(leg.observedAt));
  for(const o of fanatics){
    const stat=MARKET[String(o.market).toLowerCase()], player=ids.get(o.game+'|'+normName(o.player));
    if(!stat||!player||!o.path?.length)continue;
    const line=o.kind==='milestone'?o.line-.5:o.line, key=[o.game,player,stat,line].join('|');
    for(const [side,index] of [['Over',1],['Under',2]])
      add(key,side,'Fanatics',o.path,index,{date:o.date,game:o.game,tip:o.iso,name:o.player,stat,line},o.seen);
  }
  return onePerBet(flags);
}
// The archive can hold one bet twice: under two spellings ("Bobby Portis", "Bobby Portis Jr."), or as "20+" and as Over 19.5. It is one
// bet, kept as it was first found, at the better price when both were found in the same minute. It is still open while either copy is.
export function onePerBet(flags){
  const kept=new Map();
  for(const f of [...flags].sort((a,b)=>a.flaggedAt.localeCompare(b.flaggedAt)||a.price-b.price)){
    const k=kept.get(f.id);
    if(!k)kept.set(f.id,{...f});else if(f.live&&(!k.live||f.now.price<k.now.price))Object.assign(k,{live:true,now:f.now});
  }
  return flags.map(f=>f.id).filter((id,i,all)=>all.indexOf(id)===i).map(id=>kept.get(id));
}

// Forward record, each game counted once.
export function record(flags){
  const t=(rows,f)=>{
    const g=new Map();
    for(const r of rows){const v=f(r);if(v==null)continue;const a=g.get(r.game)??[0,0];a[0]+=v;a[1]++;g.set(r.game,a);}
    const G=g.size, N=[...g.values()].reduce((s,a)=>s+a[1],0);
    if(!N)return {n:0,games:0,mean:null,t:null};
    const m=[...g.values()].reduce((s,a)=>s+a[0],0)/N;
    const v=G>1?G/(G-1)*[...g.values()].reduce((s,[x,n])=>s+(x-m*n)**2,0)/N**2:0;
    return {n:N,games:G,mean:m,t:v>0?m/Math.sqrt(v):null};
  };
  const take=flags.filter(f=>f.takeable);
  return {flags:flags.length,takeable:take.length,clv:t(take,f=>f.clv),outcome:t(take,f=>f.result==null?null:f.result-f.price)};
}

// The day being played: a late West Coast game still belongs to it, so it turns over at 6 AM Eastern.
export const slateDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms-6*36e5);
// Every flag on that day's games, before and after tip, exactly as it will be graded.
export const todayFlags=(flags,ms)=>flags.filter(f=>f.date===slateDay(ms)).sort((a,b)=>a.tip.localeCompare(b.tip)||a.name.localeCompare(b.name));

// Each past day's record: every pick at the price when it was found.
export function byDay(flags){
  const days=new Map();
  for(const f of flags){
    const d=days.get(f.date)??days.set(f.date,{date:f.date,picks:0,won:0,lost:0,needed:0,units:0}).get(f.date);d.picks++;
    if(f.result==null)continue;
    d[f.result?'won':'lost']++;d.needed+=f.price;d.units+=f.result?1/f.price-1:-1;
  }
  return [...days.values()].sort((a,b)=>b.date.localeCompare(a.date)).map(d=>({...d,needed:+d.needed.toFixed(1),units:+d.units.toFixed(2)}));
}

async function main(){
  const now=arg('--now')?Date.parse(arg('--now'))/60000:Date.now()/60000;
  const names=await readdir(tracker).catch(()=>[]);
  const legFiles=names.filter(n=>/^parlay-legs-\d{4}-\d{2}-\d{2}-\d+\.json$/.test(n)&&n.slice(12,22)>=FIRST);
  const fanFiles=names.filter(n=>/^fanatics-nba-props-\d{4}-\d{2}-\d{2}\.json$/.test(n)&&n.slice(19,29)>=FIRST);
  const legs=(await Promise.all(legFiles.map(n=>readJson(join(tracker,n))))).filter(Array.isArray).flat();
  const fan=(await Promise.all(fanFiles.map(async n=>(await readJson(join(tracker,n))||[]).map(o=>({...o,date:n.slice(19,29)}))))).flat();
  const flags=bookLagFlags(legs,fan,{from:Date.parse(FIRST+'T00:00:00Z')/60000,now});
  // Open flags are checked against what each book is showing NOW (its current board), not the archive of everything it ever showed:
  // a flag whose line the book has taken down is dropped, and a flag the book still shows is priced at the board's price.
  const live=path=>readJson(join(data,...path));
  const [board,dkMainNow]=await Promise.all([live(['market-watch','ladder-fanatics-nba.json']),
    readdir(join(data,'live')).then(async fs=>(await Promise.all(fs.filter(f=>/^nba-(main|dk-alternate)-lines-\d{4}-\d{2}-\d{2}\.json$/.test(f)).map(f=>readJson(join(data,'live',f))))).flat().filter(Boolean)).catch(()=>null)]);
  const MAXAGE=60, nowMs=now*60000;
  const key=q=>[normName(q.player),q.market,Number(q.line),q.side,q.book].join('|');
  const present=new Map();
  if(board?.props&&(nowMs-Date.parse(board.checked))/60000<=MAXAGE)for(const q of fanaticsQuotes(board))if((nowMs-Date.parse(q.checked))/60000<=MAXAGE)present.set(key(q),q.american);
  if(dkMainNow?.length)for(const q of dkQuotes(dkMainNow.filter(r=>r.under!==undefined),dkMainNow.filter(r=>r.under===undefined&&r.milestone!==undefined)))present.set(key(q),q.american);
  const verifiable=b=>b==='Fanatics'?(board?.props&&(nowMs-Date.parse(board.checked))/60000<=MAXAGE):!!dkMainNow?.length;
  const MARK={Points:'Points',Rebounds:'Rebounds',Assists:'Assists',Threes:'Threes'};
  const open=flags.filter(f=>Date.parse(f.tip)/60000>now&&f.live)
    .map(f=>{
      const k=[normName(f.name),MARK[f.stat]??f.stat,Number(f.line),f.side,f.book].join('|'), board_=present.get(k);
      if(!verifiable(f.book))return {...f,firstAmerican:f.american,firstGap:f.gap,american:f.now.american,price:f.now.price,kalshiMid:f.now.kalshiMid,gap:f.now.gap,onBoard:null};
      if(board_===undefined)return null;                                  // the book is not offering it any more
      const p=imp(board_), gap=f.now.kalshiMid-p;
      return gap>=GAP?{...f,takeable:true,firstAmerican:f.american,firstGap:f.gap,american:board_,price:p,kalshiMid:f.now.kalshiMid,gap,onBoard:true}:null;
    }).filter(Boolean).sort((a,b)=>b.gap-a.gap);
  const today=todayFlags(flags,now*60000), listed=new Set(today.map(f=>f.id));
  const short=({id,name,stat,side,line,book,american,price,gap,tip,flaggedAt,takeable,result,void:off})=>({id,name,stat,side,line,book,american,price,gap,tip,flaggedAt,takeable,result,...(off?{void:true}:{})});
  const started=flags.filter(f=>Date.parse(f.tip)/60000<=now), past=started.filter(f=>!listed.has(f.id)).sort((a,b)=>b.tip.localeCompare(a.tip));
  const out={updated:new Date(now*60000).toISOString(),since:FIRST,rule:{gap:GAP,spread:SPREAD,leadMinutes:LEAD},
    backtest:{draftkings:{flags:138,games:47,clv:.0396,t:7.38},fanatics:{flags:49,games:14,clv:.0299,t:2.78},
      holdout:{flags:125,games:23,clv:.0316,t:8.08,outcome:.0578,outcomeT:1.52}},
    open,today:today.map(short),
    record:record(started),books:Object.fromEntries(['DraftKings','Fanatics'].map(b=>[b,record(started.filter(f=>f.book===b))])),days:byDay(past),
    recent:past.filter(f=>f.date>=new Date(now*60000-4*864e5).toISOString().slice(0,10)).map(f=>({...short(f),date:f.date,close:f.close,clv:f.clv}))};
  await writeFile(join(data,'book-lag.json.tmp'),JSON.stringify(out));await rename(join(data,'book-lag.json.tmp'),join(data,'book-lag.json'));
  console.log(`Book lag: ${open.length} open flags, forward ${out.record.takeable} takeable flags graded`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
