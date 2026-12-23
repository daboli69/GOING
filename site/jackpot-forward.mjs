// Fanatics TD Jackpot forward tests, second round. Rules written on 2026-12-23 (research/td-jackpot-v2/PREREG.md), before any game they
// score. Only games on or after tdForwardStart count, and the pass rules below do not change after the fact.
//
//  1. Leg chances: the Kalshi Yes price as it is. Ready at 600 legs and 40 games. Pass when the average gap is within 2 points. Fail when it
//     is over 2 points and its 95% range, clustered by game, excludes zero. Otherwise Unclear.
//  2. Same-game scoring: the joint TD model (nfl-td-joint.mjs), after scaling the single chances to the hit rate so a high- or low-scoring
//     stretch is not counted twice. Ready at 600 teammate pairs and 40 games. Pass when the teammate and opponent ratios are each within
//     0.10 of the model's, or their 95% ranges (resampling games) contain it.
//  3. Four-ticket sets: pass when at least 12 Sundays are graded and the number of Sundays with a winning ticket is
//     inside the 95% range implied by the sets' own chances.
//  4. Price freshness: among legs priced both 2+ hours and within 30 minutes of kickoff, pass when the late price
//     has the lower Brier score once n ≥ 300. If it does, the jackpot's 2-hour quote limit should shrink.
//  5. Fanatics pricing: reported, no pass rule. Average gap between Fanatics' Anytime TD chance and Kalshi's
//     estimate for the same player and game, from the Fanatics price archive.
import {implied} from './math.mjs';
import {marketChance,marketMargin} from './market-chance.mjs';
import {sameGameChance} from './nfl-td-joint.mjs';

export const tdForwardStart='2026-12-24';
// The first round, kept as it ended. Both failures came from the single chances: scaled to match, teammates were 0.94 and opponents 1.03.
export const tdFirstRound={start:'2026-12-10',end:'2026-12-21',legs:590,stated:.189,actual:.225,teammates:1.34,opponents:1.47,scaledTeammates:.94,scaledOpponents:1.03};
const name=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'').replace(/(jr|sr|ii|iii|iv)$/,'');
const chanceOf=price=>marketChance(Number(price),marketMargin.nflTd);
const status=(ready,pass)=>!ready?'Collecting':pass?'Pass':'Fail';

// Latest pregame Kalshi Yes price per player and game, graded.
function pregameLegs(legs){
  const latest=new Map();
  for(const leg of legs){
    if(leg.stat!=='Anytime TD'||leg.side!=='Over'||leg.provider!=='Kalshi'||leg.date<tdForwardStart)continue;
    if(!(Date.parse(leg.capturedAt)<Date.parse(leg.tip))||!(implied(leg.price)>0&&implied(leg.price)<1))continue;
    const key=leg.game+'|'+leg.player,old=latest.get(key);
    if(!old||old.capturedAt<leg.capturedAt)latest.set(key,leg);
  }
  return [...latest.values()].filter(leg=>leg.result==='won'||leg.result==='lost')
    .map(leg=>({...leg,chance:chanceOf(leg.price),y:Number(leg.result==='won')}));
}

const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
export function legTest(rows){
  const n=rows.length,mean=n?sum(rows,r=>r.chance)/n:null,actual=n?sum(rows,r=>r.y)/n:null;
  const logLoss=n?-sum(rows,r=>r.y?Math.log(r.chance):Math.log(1-r.chance))/n:null;
  // Legs in one game rise and fall together, so the game is the unit of error.
  const games=[...Map.groupBy(rows,r=>r.game).values()].map(g=>sum(g,r=>r.y-r.chance)),k=games.length;
  const gap=n?actual-mean:null,center=k?sum(games,x=>x)/k:0,se=k>1?Math.sqrt(sum(games,x=>(x-center)**2)*k/(k-1))/n:null;
  const low=se==null?null:gap-1.96*se,high=se==null?null:gap+1.96*se,ready=n>=600&&k>=40;
  return {n,games:k,mean,actual,logLoss,gap,low,high,
    status:!ready?'Collecting':Math.abs(gap)<=.02?'Pass':low>0||high<0?'Fail':'Unclear'};
}

// One constant on the log-odds that makes the average chance equal the share that scored.
export function scaleToRate(rows){
  const rate=sum(rows,r=>r.y)/rows.length,move=(p,a)=>{const x=Math.log(p/(1-p))+a;return 1/(1+Math.exp(-x));};
  if(!(rate>0&&rate<1))return rows;
  let lo=-3,hi=3;
  for(let i=0;i<50;i++){const a=(lo+hi)/2;if(sum(rows,r=>move(r.chance,a))/rows.length<rate)lo=a;else hi=a;}
  return rows.map(r=>({...r,chance:move(r.chance,(lo+hi)/2)}));
}
const kinds=['teammates','opponents'];
export function sameGameTest(rows,{draws=1000}={}){
  const games=[];
  for(const game of Map.groupBy(rows.length?scaleToRate(rows):[],r=>r.game).values()){
    const teams=[...new Set(game.flatMap(r=>[r.team,r.opp]))].filter(Boolean);
    if(teams.length!==2)continue;
    const g={teammates:{n:0,observed:0,independent:0,model:0},opponents:{n:0,observed:0,independent:0,model:0}};
    for(let i=0;i<game.length;i++)for(let j=i+1;j<game.length;j++){
      const a=game[i],b=game[j],t=g[a.team===b.team?'teammates':'opponents'];
      // League-average implied points: the tracker does not keep each game's lines.
      const model=sameGameChance([{team:a.team,chance:a.chance},{team:b.team,chance:b.chance}],teams,{});
      if(model==null)continue;
      t.n++;t.observed+=a.y*b.y;t.independent+=a.chance*b.chance;t.model+=model;
    }
    games.push(g);
  }
  // A fixed seed, so the same games always give the same range.
  let seed=20261224;const next=()=>{seed=(seed*1664525+1013904223)%4294967296;return Math.floor(seed/4294967296*games.length);};
  const ratios={teammates:[],opponents:[]};
  if(games.length>1)for(let d=0;d<draws;d++){
    const pick=games.map(()=>games[next()]);
    for(const k of kinds){const e=sum(pick,g=>g[k].independent);if(e)ratios[k].push(sum(pick,g=>g[k].observed)/e);}
  }
  const out={games:games.length};let pass=true;
  for(const k of kinds){
    const t={n:0,observed:0,independent:0,model:0};
    for(const g of games)for(const f of Object.keys(t))t[f]+=g[k][f];
    const r=ratios[k].sort((a,b)=>a-b),ratio=t.independent?t.observed/t.independent:null,predicted=t.independent?t.model/t.independent:null;
    const low=r.length?r[Math.floor(.025*r.length)]:null,high=r.length?r[Math.min(r.length-1,Math.floor(.975*r.length))]:null;
    out[k]={...t,ratio,predicted,low,high};
    pass&&=ratio!=null&&(Math.abs(ratio-predicted)<=.1||low<=predicted&&predicted<=high);
  }
  return {...out,status:status(out.teammates.n>=600&&games.length>=40,pass)};
}

// Sundays with a winner against the 95% range from the sets' chances (normal approximation to the sum).
export function setTest(sundays){
  const rows=sundays.filter(s=>s.date>=tdForwardStart),n=rows.length;
  const expected=rows.reduce((s,r)=>s+r.chance,0),sd=Math.sqrt(rows.reduce((s,r)=>s+r.chance*(1-r.chance),0));
  const won=rows.filter(r=>r.won).length,low=Math.max(0,expected-1.96*sd),high=expected+1.96*sd;
  return {n,won,expected,low,high,status:status(n>=12,won>=Math.floor(low)&&won<=Math.ceil(high))};
}

export function freshnessTest(rows){
  const pairs=[];
  for(const row of rows){
    if(!Array.isArray(row.path))continue;
    const tip=Date.parse(row.tip)/60000;
    const early=row.path.filter(([m])=>m<=tip-120).at(-1)?.[1],late=row.path.filter(([m])=>m<tip&&m>=tip-30).at(-1)?.[1];
    if(early==null||late==null||!(implied(early)>0&&implied(early)<1&&implied(late)>0&&implied(late)<1))continue;
    pairs.push({y:row.y,early:chanceOf(early),late:chanceOf(late)});
  }
  const n=pairs.length,brier=k=>n?pairs.reduce((s,p)=>s+(p[k]-p.y)**2,0)/n:null;
  return {n,early:brier('early'),late:brier('late'),status:status(n>=300,brier('late')<=brier('early'))};
}

// Fanatics archive rows matched to Kalshi legs by date, team and player name.
export function fanaticsTest(archive,rows){
  const byKey=new Map(rows.map(r=>[r.date+'|'+r.team+'|'+name(r.name),r]));
  const gaps=[];
  for(const a of archive){
    const r=byKey.get(a.date+'|'+a.team+'|'+name(a.player)),last=a.path?.at(-1)?.[1];
    if(!r||last==null||!(implied(last)>0))continue;
    gaps.push(implied(last)-r.chance);
  }
  const n=gaps.length;
  return {n,gap:n?gaps.reduce((s,x)=>s+x,0)/n:null,status:n?'Reported':'Collecting'};
}

export function nflForwardTests(legs,{sundays=[],fanatics=[]}={}){
  const rows=pregameLegs(legs);
  return {start:tdForwardStart,legs:legTest(rows),sameGame:sameGameTest(rows),sets:setTest(sundays),
    freshness:freshnessTest(rows),fanatics:fanaticsTest(fanatics,rows)};
}
