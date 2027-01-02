// The record of the Strong +EV bets. scripts/plus-ev.mjs registers each one with the odds provider as a one-unit bet and keeps what it was
// on GOING's Worker. This copies both to the tracker, because the provider keeps results 90 days and the Worker ten. Used by
// scripts/alert-record.mjs, which already reads the provider's list of bets, so it costs no request of its own.
import {evPrefix} from './plus-ev.mjs';
import {joinTops,topSince} from '../site/tonight-picks.mjs';
export const evSince='2026-12-29';
export function mergeEv(rows,tracked,bets){
  const by=new Map(rows.map(r=>[r.ref,r]));
  for(const t of tracked)if(!t.refused)by.set(t.ref,{...by.get(t.ref),...t});
  // A bet whose details are not known yet waits: the Worker sends them with its next list.
  for(const b of bets)if(b.ref?.startsWith(evPrefix)&&by.has(b.ref))Object.assign(by.get(b.ref),{status:b.status,result:['won','lost','push','void'].includes(b.result)?b.result:null,profit:b.profit??null});
  return [...by.values()].sort((a,b)=>b.tip.localeCompare(a.tip)||a.ref.localeCompare(b.ref));
}
const needs=a=>a>0?100/(a+100):-a/(100-a);
// `t`: how far the wins are from what the prices needed, with every game counted once.
export function tally(rows){
  const done=rows.filter(r=>['won','lost'].includes(r.result)), games=new Map();
  for(const r of done){const g=games.get(r.sport+r.game+r.tip)??games.set(r.sport+r.game+r.tip,[0,0]).get(r.sport+r.game+r.tip);g[0]+=(r.result==='won')-needs(r.american);g[1]++;}
  const n=done.length, G=games.size, mean=n?[...games.values()].reduce((s,g)=>s+g[0],0)/n:null;
  const v=G>1?G/(G-1)*[...games.values()].reduce((s,[x,k])=>s+(x-mean*k)**2,0)/n**2:0;
  return {tracked:rows.length,won:done.filter(r=>r.result==='won').length,lost:n-done.filter(r=>r.result==='won').length,off:rows.filter(r=>['push','void'].includes(r.result)).length,games:G,
    needed:+done.reduce((s,r)=>s+needs(r.american),0).toFixed(2),units:+done.reduce((s,r)=>s+(r.profit??0),0).toFixed(2),extra:mean==null?null:+mean.toFixed(4),t:v>0?+(mean/Math.sqrt(v)).toFixed(2):null};
}
// Tonight's Picks (site/tonight-picks.mjs): what the Worker's two copies of the log say, added to the saved log. An entry never changes.
export const mergeTop=(saved,files)=>joinTops({at:'1970-01-01T00:00:00.000Z',log:saved},...files)?.log??saved;
// Only picks visitors could see count, each at the price it had when it came on the list. The result is the one of the Strong bet.
export function topRecord(log,rows,since=topSince){
  const by=new Map(rows.map(r=>[r.ref,r])), counted=since?log.filter(x=>x.at>=since&&by.has(x.ref)):[], name=({sport,player,stat,side,line,milestone,game,tip,result})=>({sport,player,stat,side,line,milestone,game,tip,result:result??null});
  return {since,...tally(counted.map(x=>{const r=by.get(x.ref);return {...r,american:x.american,profit:r.result==='won'?1/needs(x.american)-1:r.result==='lost'?-1:0};})),
    // The picks themselves, newest first, so anyone can check the numbers.
    picks:counted.map(({ref,at,book,american,limit})=>({ref,at,book,american,limit,...name(by.get(ref))})).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,100)};
}
// College football is not part of the frozen test (research/sharp-books/FORWARD.md), so it is counted apart from `all` and the books.
export function evRecord(every,now=Date.now(),top=null){
  const rows=every.filter(r=>r.sport!=='fbs');
  return {updated:new Date(now).toISOString(),since:evSince,all:tally(rows),nba:tally(rows.filter(r=>r.sport==='nba')),nfl:tally(rows.filter(r=>r.sport==='nfl')),fbs:tally(every.filter(r=>r.sport==='fbs')),
    ...(top?{top:topRecord(top,every)}:{}),
    fanatics:tally(rows.filter(r=>r.book==='Fanatics')),draftkings:tally(rows.filter(r=>r.book==='DraftKings')),
    // The Worker lists a bet for ten days after its game. The page needs to know which of the older ones have a result, or it shows them as waiting.
    graded:every.filter(r=>r.result).slice(60).filter(r=>now-Date.parse(r.tip)<12*864e5).map(r=>r.ref),
    recent:every.filter(r=>r.result).slice(0,60).map(({ref,sport,player,stat,side,line,milestone,game,tip,book,american,result})=>({ref,sport,player,stat,side,line,milestone,game,tip,book,american,result}))};
}
// The bets the Worker holds, with their sport.
export const readTracked=(url='https://live.goingplaybook.com/ev/',get=fetch)=>Promise.all(['nba','nfl','fbs'].map(sport=>get(url+sport,{signal:AbortSignal.timeout(15000)}).then(r=>r.ok?r.json():{}).then(d=>(d.tracked??[]).map(t=>({...t,sport})))
  .catch(e=>{console.log('::warning::Tracked +EV bets, '+sport+': '+e.message);return [];}))).then(l=>l.flat());
// The Worker's two copies of Tonight's Picks. One that cannot be read is left out: the other has the same list.
export const readTops=(url='https://live.goingplaybook.com/ev/',get=fetch)=>Promise.all(['nba','nfl'].map(sport=>get(url+sport,{signal:AbortSignal.timeout(15000)}).then(r=>r.ok?r.json():{}).then(d=>d.top??null)
  .catch(e=>{console.log('::warning::Tonight’s Picks, '+sport+': '+e.message);return null;}))).then(l=>l.filter(Boolean));
