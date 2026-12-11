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
//
// Amended 2026-12-11 after the model audit, in the stricter direction only: test 3 now pays Kalshi's taker fee on
// top of the ask (and needs the 2-point gap over ask plus fee), and the edge tests 3, 4, 5, 7 and 10 share one
// 95% family-wide error rate, so each uses a 99% range (0.05 split five ways).
import {implied} from './math.mjs';
import {kalshiFee} from './track-core.mjs';

export const goalFamily=5, goalLevel=.05/goalFamily;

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
// Mean and range by resampling whole games (fixed seed, so the published numbers are reproducible).
// level is the two-sided error rate: .05 gives a 95% range.
export function clustered(rows,value,level=.05,runs=2000){
  const by=new Map();for(const r of rows){const v=value(r);if(v!=null)(by.get(r.game)??by.set(r.game,[]).get(r.game)).push(v);}
  const games=[...by.values()],n=games.reduce((s,g)=>s+g.length,0);
  if(!n)return {n:0,mean:null,low:null,high:null};
  const mean=games.flat().reduce((s,x)=>s+x,0)/n;let seed=7;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const draws=[];
  for(let i=0;i<runs;i++){let s=0,c=0;for(let j=0;j<games.length;j++){const g=games[Math.floor(rand()*games.length)];for(const x of g){s+=x;c++;}}draws.push(s/c);}
  draws.sort((a,b)=>a-b);
  return {n,mean,low:draws[Math.floor(runs*level/2)],high:draws[Math.ceil(runs*(1-level/2))-1]};
}
function summary(rows){
  const n=rows.length,mean=n?rows.reduce((s,r)=>s+r.chance,0)/n:null,actual=n?rows.reduce((s,r)=>s+r.y,0)/n:null;
  return {n,mean,actual,model:logLoss(rows,r=>r.chance),price:logLoss(rows,r=>r.ask-.012)};
}
export function goalRecord(picks,{start=goalForwardStart}={}){
  const rows=goalLegs(picks,{from:start});
  const all=summary(rows);
  const cost=a=>a+kalshiFee(a);
  const bets=rows.filter(r=>r.chance>=cost(r.ask)+.02);
  const roi=clustered(bets,r=>r.y?1/cost(r.ask)-1:-1,goalLevel);
  const firstBets=rows.filter(r=>{const f=r.first,a=implied(f?.odds);return f&&f.prob>0&&a>0&&a<1&&f.prob>=cost(a)+.02;});
  const clv=clustered(firstBets,r=>implied(r.odds)-implied(r.first.odds),goalLevel);
  return {start,legs:all,
    byMarket:markets.map(m=>({market:m,...summary(rows.filter(r=>r.market===m))})),
    before:summary(goalLegs(picks,{from:'2000',to:start})),
    tests:{calibration:status(all.n>=1500,Math.abs(all.mean-all.actual)<=.02),accuracy:status(all.n>=1500,all.model<all.price),
      betting:{...roi,status:status(roi.n>=400,roi.low>0)},clv:{...clv,status:status(clv.n>=400,clv.low>0)}}};
}

// Promo forward tests, also written on 2026-12-09 before the days they grade. Inputs: the pregame snapshot of
// each day's Icebreaker, Hat Trick and Crease numbers (tracker/goal-promos.json, last capture before the first
// puck drop) and the NHL archive's results. Only days from goalForwardStart whose games are all final count.
//
//  5. Icebreaker: over 60+ days, the log score of the day's actual first scorer (earliest goal by game clock) is
//     higher under GOING's chances than under a plain baseline (each skater's goals per game, scaled to sum to 1).
//     Passes when the 95% range of the daily difference (resampling days) is above zero.
//  6. Hat Trick: over 10,000+ skater-games, the hat tricks that happen fall inside the 95% range of the count
//     GOING expected (Poisson range around the summed chances).
//  7. Crease: over 60+ days, the log score of the goalie with the most saves is higher under GOING's lead shares
//     than under an equal share for every logged goalie. Passes when the 95% range is above zero.
const lg=x=>Math.log(Math.max(1e-4,x));
function poissonRange(mu){
  const cdf=k=>{let t=Math.exp(-mu),c=t;for(let j=1;j<=k;j++){t*=mu/j;c+=t;}return c;};
  let lo=0;while(cdf(lo)<.025)lo++;let hi=lo;while(cdf(hi)<.975)hi++;return [lo,hi];
}
export function promoRecord(promos,archive,{start=goalForwardStart}={}){
  const logs=archive?.logs||{},opening=archive?.opening||{},ice=[],hat=[],crease=[];
  const byGame=new Map();
  for(const [id,l] of Object.entries(logs))for(const r of l)(byGame.get(String(r[0]))??byGame.set(String(r[0]),[]).get(String(r[0]))).push([id,r]);
  for(const [day,s] of Object.entries(promos?.days||{}).sort()){
    if(day<start||!s.games?.length||!s.games.every(g=>opening[g]&&byGame.has(g)))continue;
    // Icebreaker: earliest goal by game clock across the day's games (ties all count as winners).
    const firsts=s.games.flatMap(g=>{const goals=opening[g][3]||[];const t=Math.min(...goals.map(x=>x[2]));return goals.filter(x=>x[2]===t);});
    if(firsts.length){
      const t=Math.min(...firsts.map(x=>x[2])),win=firsts.filter(x=>x[2]===t).map(x=>String(x[1]));
      const ent=Object.entries(s.ice||{}),sm=ent.reduce((a,[,v])=>a+v[0],0),sb=ent.reduce((a,[,v])=>a+(v[1]||0),0);
      const pm=win.reduce((a,id)=>a+(s.ice[id]?.[0]||0),0)/(sm||1),pb=win.reduce((a,id)=>a+(s.ice[id]?.[1]||0),0)/(sb||1);
      const rank=ent.sort((a,b)=>b[1][0]-a[1][0]).findIndex(([id])=>win.includes(id));
      ice.push({game:day,model:lg(pm),base:lg(pb),top10:rank>=0&&rank<10});
    }
    // Hat Trick: every logged skater who played.
    for(const g of s.games)for(const [id,r] of byGame.get(g))if(!r[11]&&r[5]>0&&s.hat?.[id])hat.push({p:s.hat[id][1],y:Number(r[6]>=3)});
    // Crease: most saves among the day's goalies.
    const saves=s.games.flatMap(g=>byGame.get(g).filter(([,r])=>r[9]!=null&&r[11]).map(([id,r])=>[id,r[9]]));
    const ent=Object.entries(s.crease||{});
    if(saves.length&&ent.length){
      const top=Math.max(...saves.map(x=>x[1])),win=saves.filter(x=>x[1]===top).map(x=>x[0]);
      const sm=ent.reduce((a,[,v])=>a+(v[1]||0),0),pm=win.reduce((a,id)=>a+(s.crease[id]?.[1]||0),0)/(sm||1);
      crease.push({game:day,model:lg(pm),base:lg(win.filter(id=>s.crease[id]).length/ent.length)});
    }
  }
  const diff=rows=>clustered(rows,r=>r.model-r.base,goalLevel);
  const iceD=diff(ice),crD=diff(crease);
  const expected=hat.reduce((a,r)=>a+r.p,0),actual=hat.reduce((a,r)=>a+r.y,0),range=hat.length?poissonRange(expected):[0,0];
  return {start,
    ice:{days:ice.length,top10:ice.filter(r=>r.top10).length,...iceD,status:status(ice.length>=60,iceD.low>0)},
    hat:{n:hat.length,expected,actual,low:range[0],high:range[1],status:status(hat.length>=10000,actual>=range[0]&&actual<=range[1])},
    crease:{days:crease.length,...crD,status:status(crease.length>=60,crD.low>0)}};
}

// NHL Ensemble Forecasts forward tests, written on 2026-12-09 before the games they grade. Inputs: the last pregame
// capture of each game in tracker/nhl-ensemble.json and the final score in the NHL archive (overtime and shootout
// included). Only games from goalForwardStart with a posted moneyline count.
//
//  8. Calibration: over 400+ games, the ensemble's average home-win chance is within 3 points of the home win rate.
//  9. Accuracy: over 400+ games, the ensemble's log loss is lower than the market's (moneyline, margin removed).
// 10. Betting: sides where the ensemble is 3+ points above the price's implied chance, bought at that price.
//     Passes when, over 300+ bets, the 95% range of the return (resampling games) is above zero.
export function ensembleRecord(log,archive,{start=goalForwardStart}={}){
  const finals=new Map();
  for(const list of Object.values(archive?.schedule||{}))for(const g of list)if(g.sa!=null&&g.sh!=null&&['OFF','FINAL'].includes(g.status))finals.set(String(g.id),g);
  const rows=[];
  for(const [id,x] of Object.entries(log?.games||{})){
    const f=finals.get(id);if(!f||x.date<start||!(x.market>0&&x.market<1)||f.sa===f.sh)continue;
    rows.push({game:id,y:Number(f.sh>f.sa),ensemble:x.ensemble,market:x.market,am:implied(x.am),hm:implied(x.hm)});
  }
  const n=rows.length,avg=k=>n?rows.reduce((s,r)=>s+r[k],0)/n:null;
  const loss=k=>n?-rows.reduce((s,r)=>s+Math.log(clamp(r.y?r[k]:1-r[k])),0)/n:null;
  const bets=rows.flatMap(r=>[[r.ensemble,r.hm,r.y===1],[1-r.ensemble,r.am,r.y===0]].filter(([p,a])=>a>0&&a<1&&p>=a+.03).map(([,a,won])=>({game:r.game,ret:won?1/a-1:-1})));
  const roi=clustered(bets,b=>b.ret,goalLevel);
  const games={n,ensemble:avg('ensemble'),actual:avg('y'),llEnsemble:loss('ensemble'),llMarket:loss('market'),
    accuracy:n?rows.filter(r=>(r.ensemble>=.5)===(r.y===1)).length/n:null};
  return {start,games,tests:{calibration:status(n>=400,Math.abs(games.ensemble-games.actual)<=.03),
    accuracy:status(n>=400,games.llEnsemble<games.llMarket),betting:{...roi,status:status(roi.n>=300,roi.low>0)}}};
}
