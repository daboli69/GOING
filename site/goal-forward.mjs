// GOING GOAL v2 forward tests. Written on 2026-12-09, before the games they grade: only games from goalForwardStart
// count, and the pass rules below do not change afterward. Inputs are the graded NHL prop picks in the tracker,
// using the chance the page showed and the Kalshi price at the last capture before puck drop.
//
//  1. Calibration: over 1,500+ priced legs, the average shown chance is within 2 points of the hit rate.
//  2. Accuracy against the price: over 1,500+ legs, the shown chance has lower log loss than Kalshi's price
//     (the ask less 1.2 points, about the midpoint).
//  3. Betting: legs where the shown chance is 2+ points above the Kalshi ask, bought at the ask. Passes when,
//     over 400+ bets, the 95% range of the return (resampling whole games) is above zero.
//  4. Closing-line value: the same bets judged at the first price GOING saw. Passes when, over 400+ bets, the
//     95% range of the price move to the last pregame capture is above zero (the price moved toward the bet).
import {implied} from './math.mjs';

export const goalForwardStart='2026-12-10';
const markets=['Anytime Goals','Points','Saves'];
const chanceOf=p=>Object.values(p.tools||{}).map(t=>t?.prob).find(x=>x>0&&x<1);
const clamp=p=>Math.min(.995,Math.max(.005,p));
const logLoss=(rows,f)=>rows.length?-rows.reduce((s,r)=>s+Math.log(clamp(r.y?f(r):1-f(r))),0)/rows.length:null;
const status=(ready,pass)=>!ready?'Collecting':pass?'Pass':'Fail';

export function goalLegs(picks,{from=goalForwardStart,to='9999'}={}){
  return picks.filter(p=>p.sport==='nhl'&&p.kind==='prop'&&markets.includes(p.market)&&p.provider==='Kalshi'&&
    (p.result==='won'||p.result==='lost')&&p.date>=from&&p.date<to)
    .map(p=>({...p,chance:chanceOf(p),ask:implied(p.odds),y:Number(p.result==='won')}))
    .filter(r=>r.chance!=null&&r.ask>0&&r.ask<1);
}
// Mean and 95% range by resampling whole games (fixed seed, so the published numbers are reproducible).
export function clustered(rows,value,runs=400){
  const by=new Map();for(const r of rows){const v=value(r);if(v!=null)(by.get(r.game)??by.set(r.game,[]).get(r.game)).push(v);}
  const games=[...by.values()],n=games.reduce((s,g)=>s+g.length,0);
  if(!n)return {n:0,mean:null,low:null,high:null};
  const mean=games.flat().reduce((s,x)=>s+x,0)/n;let seed=7;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const draws=[];
  for(let i=0;i<runs;i++){let s=0,c=0;for(let j=0;j<games.length;j++){const g=games[Math.floor(rand()*games.length)];for(const x of g){s+=x;c++;}}draws.push(s/c);}
  draws.sort((a,b)=>a-b);
  return {n,mean,low:draws[Math.floor(runs*.025)],high:draws[Math.ceil(runs*.975)-1]};
}
function summary(rows){
  const n=rows.length,mean=n?rows.reduce((s,r)=>s+r.chance,0)/n:null,actual=n?rows.reduce((s,r)=>s+r.y,0)/n:null;
  return {n,mean,actual,model:logLoss(rows,r=>r.chance),price:logLoss(rows,r=>r.ask-.012)};
}
export function goalRecord(picks,{start=goalForwardStart}={}){
  const rows=goalLegs(picks,{from:start});
  const all=summary(rows);
  const bets=rows.filter(r=>r.chance>=r.ask+.02);
  const roi=clustered(bets,r=>r.y?1/r.ask-1:-1);
  const firstBets=rows.filter(r=>{const f=r.first,a=implied(f?.odds);return f&&f.prob>0&&a>0&&a<1&&f.prob>=a+.02;});
  const clv=clustered(firstBets,r=>implied(r.odds)-implied(r.first.odds));
  return {start,legs:all,
    byMarket:markets.map(m=>({market:m,...summary(rows.filter(r=>r.market===m))})),
    before:summary(goalLegs(picks,{from:'2000',to:start})),
    tests:{calibration:status(all.n>=1500,Math.abs(all.mean-all.actual)<=.02),accuracy:status(all.n>=1500,all.model<all.price),
      betting:{...roi,status:status(roi.n>=400,roi.low>0)},clv:{...clv,status:status(clv.n>=400,clv.low>0)}}};
}
