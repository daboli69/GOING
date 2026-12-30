// GOING LONG opportunity projections (model C1-NFL). State: data/models/nfl-opportunity.json, built at each archive
// refresh by scripts/nfl-opportunity-state.py from nflverse weekly stats and snap counts. Validation:
// research/nfl-opportunity. Test A (2025, opened once): better than season and last-4 averages for receptions,
// receiving yards and passing yards; not for rush attempts or rushing yards. Test B: far behind Kalshi's no-vig price
// at its lines, so these are fair prices for comparison, never a betting edge. Probabilities assume the player plays.
import {calibrated as calibrateBy,expectedValue,fairAmerican,noVig,kalshiOrderAmerican} from './fair-price.mjs';

const statOf={Receptions:'rec',Receiving:'recyd','Rush Attempts':'ratt',Rushing:'rushyd',Passing:'passyd'};
const lgamma=x=>{ // Lanczos
  const g=7,c=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
  if(x<.5)return Math.log(Math.PI/Math.sin(Math.PI*x))-lgamma(1-x);
  x-=1;let a=c[0];const t=x+g+.5;for(let i=1;i<9;i++)a+=c[i]/(x+i);
  return .5*Math.log(2*Math.PI)+(x+.5)*Math.log(t)-t+Math.log(a);
};
const erf=x=>{const t=1/(1+.3275911*Math.abs(x)),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return x>=0?y:-y;};
const ncdf=(x,m,s)=>.5*(1+erf((x-m)/(s*Math.SQRT2)));

export function nflMeans(player,params){
  const pr=params?.priors?.[player?.group], s=player?.sums, h=params?.settings;
  if(!pr||!s||!h)return null;
  const G=player.games, opp=(x,p)=>(x+h.k*p)/(G+h.k), eff=(num,den,w,p)=>(num+w*p)/(den+w);
  const tgt=opp(s.targets,pr.tgt), car=opp(s.carries,pr.car), att=opp(s.attempts,pr.att);
  const cr=eff(s.receptions,s.targets,h.a,pr.cr), ypt=eff(s.receiving_yards,s.targets,h.a,pr.ypt);
  const ypc=eff(s.rushing_yards,s.carries,h.b,pr.ypc), ypa=eff(s.passing_yards,s.attempts,h.e,pr.ypa);
  const clip=v=>Math.max(.05,v);
  return {targets:tgt,carries:car,attempts:att,rec:clip(tgt*cr),recyd:clip(tgt*ypt),ratt:clip(car),rushyd:clip(car*Math.max(ypc,0)),passyd:clip(att*ypa)};
}

// P(Y = 0..k) for the stat's distribution family, and Over / Under / Push at a line.
export function nflLineProbabilities(stat,mean,line,params){
  const d=params?.dispersion?.[stat];
  if(!d||!Number.isFinite(mean)||!Number.isFinite(line)||line<0)return null;
  const top=Math.floor(line), whole=Number.isInteger(line), scale=Math.exp(d.c0+d.c1*Math.log(mean));
  let atOrBelow,push;
  if(d.family==='nb'){
    const size=scale,q=mean/(size+mean);let p=Math.exp(size*Math.log(size/(size+mean))),cum=0,last=0;
    for(let y=0;y<=top;y++){if(y>0)p*=(y-1+size)/y*q;cum+=p;last=p;}
    atOrBelow=cum;push=whole?last:0;
  }else{
    atOrBelow=ncdf(top+.5,mean,scale);push=whole?ncdf(top+.5,mean,scale)-ncdf(top-.5,mean,scale):0;
  }
  return {over:Math.max(0,1-atOrBelow),under:atOrBelow-push,push};
}

// Fair price chain for one NFL prop: market is the tracker's stat name (Receptions, Receiving, ...).
export function nflFairChain(player,market,line,prices={},params){
  const stat=statOf[market], means=nflMeans(player,params);
  if(!stat||!means)return null;
  const lp=nflLineProbabilities(stat,means[stat],Number(line),params);
  if(!lp)return null;
  const live=1-lp.push, map=params.recalibration?{map:params.recalibration}:null;
  const over=(map?calibrateBy(market,lp.over/live,map):lp.over/live)*live, under=live-over;
  const net=prices.provider==='Kalshi'?{over:kalshiOrderAmerican(prices.over),under:kalshiOrderAmerican(prices.under)}:prices;
  const market_=prices.over&&prices.under?noVig(prices.over,prices.under):null;
  return {stat,mean:means[stat],validated:!!params.validated?.[stat],push:lp.push,raw:lp,fair:{over,under},
    fairOdds:{over:fairAmerican(over,under),under:fairAmerican(under,over)},market:market_,
    edge:{over:expectedValue(over,net.over,lp.push),under:expectedValue(under,net.under,lp.push)}};
}
