// Tonight's Picks: up to three open Strong +EV bets for today's NBA and NFL games. The Book Lag loop (scripts/plus-ev.mjs) chooses them
// once for everybody and logs each one the first time it is on the list; pages only draw that answer. It never touches the frozen Strong
// test. Rule and record: research/sharp-books/TOP-PICKS.md.
import {implied} from './math.mjs';
import {normName} from './quote-core.mjs';

export const mostPicks=3, staleAfter=15*60000, logMs=3*864e5;
// The smallest lead, as a chance, that makes a bet Strong. The same number as RULES.agreeGap in scripts/plus-ev.mjs; a test checks that.
export const strongGap=.02;
// When the record starts: the moment visitors first see the picks. Until then the log is a trial and nothing counts.
export const topSince=null;

const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export const dayOf=t=>day.format(new Date(t));
const idea=r=>[r.game,r.tip,r.stat,normName(r.player),r.side].join('|'), sameLine=(a,b)=>Number(a.line)===Number(b.line)&&(a.milestone??null)===(b.milestone??null);
// How far the sharp market that likes the bet least is above what the price needs.
export const gap=r=>Math.min(...Object.values(r.by))-implied(r.american);
// The lowest price at which the bet would still be Strong, rounded in the bettor's favor. Never better than a price that is Strong already.
export function priceLimit(r){
  const p=Math.min(...Object.values(r.by))-strongGap;
  if(!(p>0&&p<1))return null;
  const limit=p<.5?Math.ceil(100*(1-p)/p-1e-9):-Math.floor(100*p/(1-p)+1e-9);
  return r.agree&&implied(limit)<implied(r.american)?r.american:limit;
}
// The row behind a reference in `now`, or null when its list is old or does not have it as a Strong bet.
export function rowOf(feeds,ref,now=Date.now()){
  for(const sport of ['nba','nfl']){
    const f=feeds?.[sport], t=f&&now-Date.parse(f.updated)<=staleAfter&&f.tracked?.find(t=>t.ref===ref&&t.player);
    if(!t)continue;
    const r=f.rows.find(r=>idea(r)===idea(t));
    return r?.agree&&sameLine(t,r)?{...r,sport,ref,found:t.at}:null;
  }
  return null;
}
// The rows that can be picked, each with its `ref`. `feeds`: {nba:{updated,rows,tracked},nfl:{...}}. A tracked bet was Strong in two checks
// in a row and will get a result. Its line must still be the same; the book may change, because the result does not depend on it.
export function candidates(feeds,now=Date.now()){
  return ['nba','nfl'].flatMap(sport=>{
    const f=feeds?.[sport];
    if(!f||!(now-Date.parse(f.updated)<=staleAfter))return [];
    const tracked=new Map((f.tracked??[]).filter(t=>t.player&&!t.refused).map(t=>[idea(t),t]));
    return (f.rows??[]).flatMap(r=>{
      const t=tracked.get(idea(r));
      return r.agree&&!r.questionable&&t&&sameLine(t,r)&&Date.parse(r.tip)>now&&dayOf(r.tip)===dayOf(now)?[{...r,sport,ref:t.ref}]:[];
    });
  });
}
// A bet on the list (`held`, its refs) stays while it qualifies. Free places go to the largest gap. One bet a game and one a player.
export function topPicks(feeds,{now=Date.now(),held=[],most=mostPicks}={}){
  const open=candidates(feeds,now), place=r=>{const i=held.indexOf(r.ref);return i<0?Infinity:i;}, games=new Set(), players=new Set(), out=[];
  const order=(a,b)=>(place(a)===place(b)?0:place(a)-place(b))||gap(b)-gap(a)||Date.parse(a.tip)-Date.parse(b.tip)||(a.ref<b.ref?-1:1);
  for(const r of open.sort(order)){
    const game=[r.sport,r.game,r.tip].join('|'), player=r.sport+'|'+normName(r.player);
    if(out.length>=most)break;
    if(games.has(game)||players.has(player))continue;
    games.add(game);players.add(player);out.push(r);
  }
  return out;
}
// The next {at, now, log} after a check. A log entry is written once and never changed.
export function nextTop(old,feeds,now=Date.now()){
  const at=new Date(now).toISOString(), picks=topPicks(feeds,{now,held:old?.now??[]}), log=(old?.log??[]).filter(x=>now-Date.parse(x.at)<logMs), have=new Set(log.map(x=>x.ref));
  for(const r of picks)if(!have.has(r.ref))log.push({ref:r.ref,sport:r.sport,at,book:r.book,line:r.line,american:r.american,limit:priceLimit(r)});
  return {at,now:picks.map(r=>r.ref),log};
}
// Two copies of the list as one: the newer list, and the first entry of every bet.
export function joinTops(...tops){
  const list=tops.filter(t=>t?.at&&Array.isArray(t.log)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  if(!list.length)return null;
  const log=new Map();
  for(const x of list.flatMap(t=>t.log))if(!log.has(x.ref)||x.at<log.get(x.ref).at)log.set(x.ref,x);
  return {at:list[0].at,now:list[0].now??[],log:[...log.values()].sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:a.ref<b.ref?-1:1)};
}
