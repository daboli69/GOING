// NFL prop pattern: in GOING's graded Kalshi legs (Nov to Dec 2026), rush-attempt Overs hit less often than their prices implied
// and passing-yard Overs hit more often, and Kalshi's prices were underconfident near 50%. Calibration fitted on earlier weeks
// and tested on later ones held up (research notes in docs/handoff/PROGRESS.md; tier B: one season, not pre-registered).
// The rule is frozen from December 22, 2026 for a forward test (scripts/nfl-prop-pattern.mjs); changing any number here restarts it.
// Pure functions, shared by scripts/nfl-prop-pattern.mjs and the tests.
import {kalshiFee} from './track-core.mjs';
export const PATTERN={slope:1.45,shrink:.75,offsets:{'Rush Attempts':-.38,'Passing':.37},minEdge:.04,minPrice:-200,maxPrice:150,
  evidence:{
    'Rush Attempts':{note:'Overs hit 39% against 48% priced (217 lines); bets on the recalibrated side with 6+ extra wins per 100 hit 60.9% against 52.3% expected (169 bets, later weeks only).'},
    'Passing':{note:'Overs hit 57% against 48% priced (188 lines); recalibrated bets with 6+ extra wins per 100 hit 65.6% against 51.7% expected (90 bets, later weeks only).'}}};
export const logit=p=>Math.log(p/(1-p));
export const expit=x=>1/(1+Math.exp(-x));
export const implied=a=>{const n=Number(String(a).replace('+',''));return !Number.isFinite(n)||n===0?null:n<0?-n/(-n+100):100/(n+100);};
export const american=p=>p>=.5?String(Math.round(-100*p/(1-p))):'+'+Math.round(100*(1-p)/p);
// No-vig chance of the Over from a two-sided quote.
export function noVigOver(over,under){const o=implied(over),u=implied(under);return o==null||u==null?null:o/(o+u);}
// Calibrated chance of the Over for a market, shrunk toward the market by 25% as a safety margin.
export function calibratedOver(p,market,cfg=PATTERN){
  const off=cfg.offsets[market];if(off==null||p==null||p<=.02||p>=.98)return p;
  const raw=expit(cfg.slope*logit(p)+off);
  return p+(raw-p)*cfg.shrink;
}
// rows: Kalshi prop rows {player,market,line,over,under,a,h,date}. One pick per player and market: the main line (closest to even).
// While the forward test is losing to the price, the plays stay on their own page (still logged) and off Best Bets and the builder.
export const patternBehind=record=>record?.n>=30&&record.edge<0;
export function patternPicks(rows,cfg=PATTERN){
  const groups=new Map();
  for(const r of rows){
    if(!(r.market in cfg.offsets))continue;
    const p=noVigOver(r.over,r.under);if(p==null)continue;
    const key=[r.date,r.a,r.h,r.player,r.market].join('|');
    const cur=groups.get(key);
    if(!cur||Math.abs(p-.5)<Math.abs(cur.p-.5))groups.set(key,{...r,p});
  }
  const picks=[];
  for(const r of groups.values()){
    const over=calibratedOver(r.p,r.market,cfg),sides=[['Over',over,r.p,r.over],['Under',1-over,1-r.p,r.under]];
    const [side,chance,fair,price]=sides.sort((a,b)=>(b[1]-b[2])-(a[1]-a[2]))[0];
    const edge=chance-fair,p=implied(price);
    if(edge<cfg.minEdge||p==null)continue;
    const n=Number(String(price).replace('+',''));if(n<cfg.minPrice||n>cfg.maxPrice)continue;
    const paid=p+kalshiFee(p);
    picks.push({player:r.player,team:r.team??null,market:r.market==='Passing'?'Passing yards':'Rush attempts',key:r.market,line:r.line,side,price:String(price),game:r.a+'@'+r.h,date:r.date,
      fair,chance,edge,breakeven:p,paid,after:chance-paid,capturedAt:r.capturedAt||null});
  }
  return picks.sort((a,b)=>b.after-a.after);
}
