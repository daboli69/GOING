import {add,blank,brier,rate,roi} from './track-core.mjs';

const dateKey=/^\d{4}-\d{2}-\d{2}$/;
const decided=leg=>leg.result==='won'||leg.result==='lost';
const eligible=leg=>leg.decision==='Selected'||leg.decision==='Eligible';

export function evidenceLeg(leg){
  const quote=Date.parse(leg.capturedAt), observed=Date.parse(leg.observedAt), start=Date.parse(leg.tip);
  return eligible(leg)&&decided(leg)&&dateKey.test(leg.date)&&!!leg.game&&quote<=observed&&observed<start&&
    Date.parse(leg.graded)>=start;
}

export function evidenceCohorts(markets,alternates){
  return [
    {id:'selected',label:'Suggested',matches:l=>l.decision==='Selected'},
    {id:'eligible',label:'Other eligible',matches:l=>l.decision==='Eligible'},
    ...(alternates?[{id:'standard',label:'Standard lines',matches:l=>l.alternate===false},
      {id:'alt',label:'Alternate lines',matches:l=>l.alternate===true}]:[]),
    ...markets.flatMap((market,i)=>['Over','Under'].map(side=>({
      id:i+'-'+side,label:market+' · '+side,matches:l=>l.stat===market&&l.side===side
    })))
  ];
}

function evidenceSplit(rows){
  const dates=[...new Set(rows.map(l=>l.date))].sort();
  return dates[Math.floor(dates.length*.6)];
}

function summarize(rows,chance){
  const stats=blank(), days=new Map(), games=new Set();
  let expected=0;
  for(const leg of rows){
    const estimate=chance(leg), probability=Number.isFinite(estimate)&&estimate>=0&&estimate<=1?estimate:null;
    add(stats,leg,probability);
    const slate=days.get(leg.date)||{n:0,delta:0};
    days.set(leg.date,slate);
    games.add(leg.game);
    if(probability===null)continue;
    expected+=probability;
    slate.n++;
    slate.delta+=Number(leg.result==='won')-probability;
  }
  const n=stats.brierN, slates=[...days.values()].filter(s=>s.n);
  const gap=n?slates.reduce((sum,s)=>sum+s.delta,0)/n:null;
  const enough=n>=50&&slates.length>=8&&games.size>=20;
  // Cluster residuals by slate so two sides, related stats, and multiple thresholds on a game
  // contribute to one cluster. Use a conservative t multiplier for at least eight dated slates.
  const variance=enough?slates.reduce((sum,s)=>sum+(s.delta-s.n*gap)**2,0)*slates.length/(slates.length-1)/n**2:null;
  const margin=variance===null?null:2.365*Math.sqrt(variance);
  const dates=[...days.keys()].sort();
  return {n:rows.length,forecastN:n,slates:days.size,games:games.size,from:dates[0],to:dates.at(-1),
    hit:rate(stats),chance:n?expected/n:null,brier:brier(stats),roi:roi(stats),priced:stats.stake,gap,
    interval:margin===null?null:[Math.max(-1,gap-margin),Math.min(1,gap+margin)]};
}

const tolerance=.05;
function finding(before,after){
  if(!before.interval||!after.interval)return 'Too little data';
  const both=fn=>[before.interval,after.interval].every(fn);
  if(both(([low,high])=>low>=-tolerance&&high<=tolerance))return 'Calibrated within 5 pp';
  if(both(([,high])=>high<-tolerance))return 'Overconfident';
  if(both(([low])=>low>tolerance))return 'Underconfident';
  return 'Inconclusive';
}

export function trackerEvidence(source,cohorts,chance,include=()=>true){
  const rows=source.filter(l=>evidenceLeg(l)&&include(l));
  const split=evidenceSplit(rows);
  return {split,rows,groups:cohorts.map(cohort=>{
    const matched=rows.filter(cohort.matches);
    const earlier=summarize(matched.filter(l=>l.date<split),chance);
    const later=summarize(matched.filter(l=>l.date>=split),chance);
    return {...cohort,earlier,later,status:finding(earlier,later)};
  })};
}
