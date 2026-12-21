// Backtest harness for a historical odds feed: does a soft book (DraftKings, Fanatics) lag a sharp reference on NFL props and lines?
// The same test that found Book Lag in the NBA (research/edge-v3), written so any provider's data can be loaded into one shape.
//
// Snapshot row (one per book, leg and moment the price was observed; JSON lines):
//   {t: ISO time, book, game, kickoff: ISO, player|null, market, line, side: 'Over'|'Under'|'Home'|'Away'|..., price: American odds}
// Result row (one per game, player, market, line and side): {game, player, market, line, side, result: 'won'|'lost'|'void'}
//
// What it measures, with game-clustered errors (legs in one game share an outcome, so the game is the unit):
//   closing value  = the sharp no-vig chance at the close minus the soft book's price at the first flag (did the soft price catch up?)
//   outcome edge   = what happened minus the soft book's price (did the flagged bets win more than the price said?)
// A flag is the first moment, at least `leadMin` minutes before kickoff, that the soft price is `gap` or more below the sharp midpoint
// while the sharp book's own two sides are within `spread` of each other. `takeable` means the soft price was unchanged 15 minutes later.
import {imp} from '../../site/quote-core.mjs';

export const defaults={gap:.02,spread:.04,leadMin:60,staleMin:90};
const ms=iso=>Date.parse(iso);
export const legKey=r=>[r.game,r.player??'',r.market,r.line,'|'].join('|');
const other=side=>({Over:'Under',Under:'Over',Home:'Away',Away:'Home',Yes:'No',No:'Yes'}[side]);

// Group snapshots into price paths: Map leg -> side -> book -> [[tMs, price]] sorted by time, plus each leg's kickoff.
export function paths(snaps){
  const m=new Map(), kick=new Map();
  for(const r of snaps){
    if(imp(r.price)==null||!Number.isFinite(ms(r.t)))continue;
    const k=legKey(r);kick.set(k,ms(r.kickoff));
    const bySide=m.get(k)??m.set(k,new Map()).get(k), byBook=bySide.get(r.side)??bySide.set(r.side,new Map()).get(r.side), p=byBook.get(r.book)??byBook.set(r.book,[]).get(r.book);
    p.push([ms(r.t),Number(r.price)]);
  }
  for(const bySide of m.values())for(const byBook of bySide.values())for(const p of byBook.values())p.sort((a,b)=>a[0]-b[0]);
  return {legs:m,kick};
}
export const at=(path,t)=>{let v=null;for(const [x,p] of path||[]){if(x>t)break;v=p;}return v;};
const lastSeen=(path,t)=>{let v=null;for(const [x] of path||[]){if(x>t)break;v=x;}return v;};

// Sharp midpoint for `side` at time t from the reference books: each book's two sides give a midpoint (side and 1 minus the other side)
// and a spread (how far the two sides' implied chances sum past 1). `bySide` is Map side -> Map book -> path.
export function sharpMid(bySide,side,t,books){
  const a=bySide.get(side), b=bySide.get(other(side)), mids=[];
  for(const [book,path] of a||[]){
    if(!books.includes(book))continue;
    const p=imp(at(path,t)), q=imp(at(b?.get(book),t));
    if(p==null||q==null)continue;
    mids.push({book,mid:(p+1-q)/2,spread:p+q-1});
  }
  return mids;
}
const avg=a=>a.reduce((s,x)=>s+x.mid,0)/a.length;

// Flags for one soft book against the sharp reference ('consensus' = every other book; or an array of sharp book names).
export function flags({legs,kick},{soft,sharp='consensus',gap=defaults.gap,spread=defaults.spread,leadMin=defaults.leadMin,staleMin=defaults.staleMin,requireFresh=true,results=new Map()}={}){
  const out=[];
  for(const [k,bySide] of legs){
    const tip=kick.get(k);if(!Number.isFinite(tip))continue;
    for(const [side,byBook] of bySide){
      const sp=byBook.get(soft);if(!sp?.length)continue;
      const refBooks=sharp==='consensus'?[...byBook.keys()].filter(b=>b!==soft):sharp;
      const times=[...new Set([...sp.map(x=>x[0]),...refBooks.flatMap(b=>(byBook.get(b)||[]).map(x=>x[0]))])].sort((a,b)=>a-b);
      for(const t of times){
        if(t>tip-leadMin*60000)break;
        const b=imp(at(sp,t));if(b==null)continue;
        // observations, not changes: the soft book must have been seen re-posting this price recently, or the row may be a line it took down
        if(requireFresh&&t-lastSeen(sp,t)>staleMin*60000)continue;
        const mids=sharpMid(bySide,side,t,refBooks).filter(x=>x.spread<=spread);
        if(!mids.length)continue;
        const mid=avg(mids);
        if(b>mid-gap)continue;
        const later=imp(at(sp,t+15*60000)), cm=sharpMid(bySide,side,tip,refBooks), close=cm.length?avg(cm):null;
        const [game,player,market,line]=k.split('|');
        const res=results.get(k+'|'+side);
        out.push({leg:k,game,player,market,line,side,t,price:b,mid,gap:mid-b,takeable:later!=null&&Math.abs(later-b)<1e-9,close,clv:close==null?null:close-b,
          result:res==='won'?1:res==='lost'?0:null});
        break;
      }
    }
  }
  return out;
}

// Mean and game-clustered t for a per-flag value (null skipped). Flags in one game form one cluster.
export function cluster(rows,f){
  const g=new Map();let N=0;
  for(const r of rows){const v=f(r);if(v==null)continue;const a=g.get(r.game)??[0,0];a[0]+=v;a[1]++;g.set(r.game,a);N++;}
  const G=g.size;if(!N)return {n:0,games:0,mean:null,t:null};
  const m=[...g.values()].reduce((s,a)=>s+a[0],0)/N;
  const v=G>1?G/(G-1)*[...g.values()].reduce((s,[x,n])=>s+(x-m*n)**2,0)/N**2:0;
  return {n:N,games:G,mean:m,t:v>0?m/Math.sqrt(v):null};
}
export function summarize(fl,{takeableOnly=true}={}){
  const rows=takeableOnly?fl.filter(f=>f.takeable):fl;
  return {flags:fl.length,takeable:rows.length,closingValue:cluster(rows,f=>f.clv),outcomeEdge:cluster(rows,f=>f.result==null?null:f.result-f.price)};
}
// By market, Benjamini-Hochberg across markets so one lucky market is not reported as a finding.
export function byMarket(fl){
  const markets=[...new Set(fl.map(f=>f.market))];
  const rows=markets.map(m=>({market:m,...summarize(fl.filter(f=>f.market===m)).closingValue}));
  const pv=rows.map(r=>r.t==null?1:2*(1-normCdf(Math.abs(r.t))));
  const order=pv.map((p,i)=>[p,i]).sort((a,b)=>a[0]-b[0]);let run=1;const adj=new Array(rows.length);
  for(let r=order.length-1;r>=0;r--){run=Math.min(run,order[r][0]*order.length/(r+1));adj[order[r][1]]=run;}
  return rows.map((r,i)=>({...r,p:pv[i],adjP:adj[i]}));
}
export function normCdf(x){const t=1/(1+.2316419*Math.abs(x)),d=.3989423*Math.exp(-x*x/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return x>0?1-p:p;}

// Is the feed even usable? Everything the test depends on, counted before any result is looked at.
export function intakeReport(snaps,{leadMin=defaults.leadMin}={}){
  const byBook=new Map(), gaps=[], seasons=new Set(), games=new Set(), markets=new Map();
  const last=new Map(),prevPrice=new Map();let dup=0,bad=0,same=0,pairs=0,legs=new Set(),withClose=new Set();
  for(const r of snaps){
    if(imp(r.price)==null||!Number.isFinite(ms(r.t))||!Number.isFinite(ms(r.kickoff))){bad++;continue;}
    byBook.set(r.book,(byBook.get(r.book)||0)+1);games.add(r.game);seasons.add(r.kickoff.slice(0,4));markets.set(r.market,(markets.get(r.market)||0)+1);
    const k=r.book+'|'+legKey(r)+'|'+r.side;legs.add(k);
    const prev=last.get(k);if(prev!=null){if(prev===ms(r.t))dup++;else gaps.push((ms(r.t)-prev)/60000);}
    if(prevPrice.has(k)){pairs++;if(prevPrice.get(k)===Number(r.price))same++;}
    prevPrice.set(k,Number(r.price));last.set(k,ms(r.t));
    if(ms(r.kickoff)-ms(r.t)<=30*60000&&ms(r.kickoff)-ms(r.t)>=-5*60000)withClose.add(k);
  }
  gaps.sort((a,b)=>a-b);const med=gaps.length?gaps[gaps.length>>1]:null;
  return {rows:snaps.length,unreadable:bad,duplicatedTimestamps:dup,games:games.size,seasons:[...seasons].sort(),books:Object.fromEntries(byBook),markets:Object.fromEntries(markets),
    medianMinutesBetweenSnapshots:med,p90MinutesBetweenSnapshots:gaps.length?gaps[Math.floor(gaps.length*.9)]:null,legsWithCloseSnapshot:withClose.size/Math.max(1,legs.size),
    repeatedPriceShare:pairs?same/pairs:null,
    observationsOrChangesOnly:pairs&&same/pairs<.02?'changes only: a line a book took down cannot be told from a price that stayed put, so lag results would be unreliable':'repeated observations: a missing observation means the line came down',
    verdict:(med!=null&&med<=30)?'snapshots are frequent enough for a lag test':'snapshots are too sparse for a lag test (need a price every 30 minutes or better before kickoff)'};
}
