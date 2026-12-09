// Fanatics TD Jackpot forward tests. Written on 2026-12-09, before any game they score. Only games on or after
// tdForwardStart count, and the pass rules below do not change after the fact.
//
//  1. Leg chances: Kalshi Yes price less 0.10 log-odds. Pass when n ≥ 400 and the mean estimate is within
//     2 points of the hit rate.
//  2. Same-game scoring: the joint TD model (nfl-td-joint.mjs). Pass when n ≥ 300 teammate pairs and the observed
//     teammate ratio (both scored ÷ independent chances) is between 0.80 and 0.98, and the opponent ratio is between
//     0.95 and 1.12. The model predicts about 0.90 and 1.03.
//  3. Four-ticket sets: pass when at least 12 Sundays are graded and the number of Sundays with a winning ticket is
//     inside the 95% range implied by the sets' own chances.
//  4. Price freshness: among legs priced both 2+ hours and within 30 minutes of kickoff, pass when the late price
//     has the lower Brier score once n ≥ 300. If it does, the jackpot's 2-hour quote limit should shrink.
//  5. Fanatics pricing: reported, no pass rule. Average gap between Fanatics' Anytime TD chance and Kalshi's
//     estimate for the same player and game, from the Fanatics price archive.
import {implied} from './math.mjs';
import {marketChance,marketMargin} from './market-chance.mjs';
import {sameGameChance} from './nfl-td-joint.mjs';

export const tdForwardStart='2026-12-10';
const name=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'').replace(/(jr|sr|ii|iii|iv)$/,'');
const chanceOf=price=>marketChance(Number(price),marketMargin.nfl);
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

export function legTest(rows){
  const n=rows.length,mean=n?rows.reduce((s,r)=>s+r.chance,0)/n:null,actual=n?rows.reduce((s,r)=>s+r.y,0)/n:null;
  const logLoss=n?-rows.reduce((s,r)=>s+(r.y?Math.log(r.chance):Math.log(1-r.chance)),0)/n:null;
  return {n,mean,actual,logLoss,status:status(n>=400,Math.abs(mean-actual)<=.02)};
}

export function sameGameTest(rows){
  const out={teammates:{n:0,observed:0,independent:0,model:0},opponents:{n:0,observed:0,independent:0,model:0}};
  for(const game of Map.groupBy(rows,r=>r.game).values()){
    const teams=[...new Set(game.flatMap(r=>[r.team,r.opp]))].filter(Boolean);
    if(teams.length!==2)continue;
    for(let i=0;i<game.length;i++)for(let j=i+1;j<game.length;j++){
      const a=game[i],b=game[j],kind=a.team===b.team?'teammates':'opponents',t=out[kind];
      // League-average implied points: the tracker does not keep each game's lines.
      const model=sameGameChance([{team:a.team,chance:a.chance},{team:b.team,chance:b.chance}],teams,{});
      if(model==null)continue;
      t.n++;t.observed+=a.y*b.y;t.independent+=a.chance*b.chance;t.model+=model;
    }
  }
  const ratio=t=>t.independent?t.observed/t.independent:null,predicted=t=>t.independent?t.model/t.independent:null;
  const mates=out.teammates,rivals=out.opponents;
  return {teammates:{...mates,ratio:ratio(mates),predicted:predicted(mates)},opponents:{...rivals,ratio:ratio(rivals),predicted:predicted(rivals)},
    status:status(mates.n>=300,ratio(mates)>=.8&&ratio(mates)<=.98&&ratio(rivals)>=.95&&ratio(rivals)<=1.12)};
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
