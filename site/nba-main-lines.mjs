// Reads the published DraftKings main lines. scripts/nba-book-lines.mjs collects them from the licensed odds provider.
import {markets} from './nba-parlay-engine.mjs';

const provider='DraftKings';
const freshFor=35*60000;
const usableFor=120*60000;
const openGame=g=>['FUT','PRE'].includes(g.status);

export const nbaPropMarketKey=(date,a,h,market)=>[date,a,h,market].join('|');
export function missingNbaPropMarkets(date,games,exchange,now=Date.now()){
  const priced=new Set(exchange.filter(q=>{
    const age=now-Date.parse(q.capturedAt);
    return q.provider==='Kalshi'&&age>=0&&age<=usableFor&&(q.over!=null||q.under!=null);
  }).map(q=>nbaPropMarketKey(q.date,q.a,q.h,q.market)));
  return new Set(games.filter(g=>openGame(g)&&Date.parse(g.iso)>now)
    .flatMap(g=>markets.map(m=>nbaPropMarketKey(date,g.a,g.h,m))).filter(key=>!priced.has(key)));
}

// Pages normally supplies the board. Check a live source when publication lags or has no offers yet.
export async function nbaMainLineBoard(date,games,published,{previous,force=false,now=Date.now(),read,recover,publishedAlternates}={}){
  const upcoming=games.filter(g=>openGame(g)&&Date.parse(g.iso)>now);
  if(!upcoming.length)return {date,quotes:[],source:'no-games'};
  const matchups=new Set(upcoming.map(g=>g.a+'|'+g.h));
  const usable=quotes=>(Array.isArray(quotes)?quotes:[]).filter(q=>{
    const age=now-Date.parse(q?.capturedAt);
    return q?.provider===provider&&q.date===date&&matchups.has(q.a+'|'+q.h)&&age>=0&&age<=usableFor;
  });
  const saved=usable(published), savedAlternates=usable(publishedAlternates);
  const latest=quotes=>Math.max(0,...quotes.map(q=>Date.parse(q.capturedAt)));
  const publishedAt=latest(saved), alternatesAt=latest(savedAlternates);
  const slateKey=upcoming.map(g=>g.id+'|'+g.iso).sort().join(',');
  const recent=previous?.date===date&&previous.slateKey===slateKey&&previous.checkedAt>=Math.max(publishedAt,alternatesAt)?previous:null;
  const fresh=saved.length>0&&saved.every(q=>now-Date.parse(q.capturedAt)<=freshFor);
  if(!force&&recent&&now-recent.checkedAt<3*60000)return {...recent,quotes:usable(recent.quotes),alternates:usable(recent.alternates)};
  if(!force&&fresh&&!recent&&(!publishedAlternates||alternatesAt>=now-freshFor))
    return {date,quotes:saved,alternates:savedAlternates,source:'published'};

  const timestamp=snapshot=>{
    const stamp=Date.parse(snapshot?.checkedAt);
    return snapshot?.date===date&&Array.isArray(snapshot.quotes)&&Array.isArray(snapshot.failed)&&
      snapshot.failed.every(item=>markets.includes(item?.market))&&stamp<=now&&now-stamp<=usableFor?stamp:0;
  };
  let mirror=await read(), stamp=timestamp(mirror);
  // GitHub's raw branch URL can still return an old commit after a successful publish.
  if(recover&&(now-stamp>freshFor||stamp<Math.max(publishedAt,alternatesAt))){
    const newer=await recover(), newerStamp=timestamp(newer);
    if(newerStamp>stamp){mirror=newer;stamp=newerStamp;}
  }
  if(!stamp||stamp<publishedAt){
    const prior=usable(recent?.quotes), priorAlternates=usable(recent?.alternates);
    return {date,slateKey,checkedAt:now,quotes:latest(prior)>publishedAt?prior:saved,
      alternates:latest(priorAlternates)>alternatesAt?priorAlternates:savedAlternates,source:fresh?'published':'unavailable'};
  }
  const quotes=usable(mirror.quotes), failed=mirror.failed;
  // A successful empty category is a book response. Only failed requests can reuse recent main lines.
  const backup=failed.flatMap(({market})=>{
    const prior=usable(recent?.quotes).filter(q=>q.market===market), snapshot=saved.filter(q=>q.market===market);
    return latest(prior)>latest(snapshot)?prior:snapshot;
  });
  const alternates=Array.isArray(mirror.alternates)&&Array.isArray(mirror.alternateFailed)&&stamp>=alternatesAt?
    [...usable(mirror.alternates),...mirror.alternateFailed.flatMap(({market})=>{
      const prior=usable(recent?.alternates).filter(q=>q.market===market), snapshot=savedAlternates.filter(q=>q.market===market);
      return latest(prior)>latest(snapshot)?prior:snapshot;
    })]:savedAlternates;
  return {date,slateKey,checkedAt:now,quotes:[...quotes,...backup],alternates,
    source:failed.length===markets.length||now-stamp>freshFor?'unavailable':failed.length?'partial':'mirror'};
}
