import {defaults,nbaLegChance} from '../site/nba-parlay-engine.mjs';
import {withoutLineup} from './nba-joint-rotation.mjs';

// The first ten prospective dates are reserved for pipeline diagnostics. This version's constants
// are fixed before capture. A new candidate or tuned constants need fresh holdout dates.
export const protocol={diagnosticSlates:10,holdoutSlates:20,multiSlates:12,multiGames:30,multiLegs:100,
  maxFullPoolBrierHarm:.002,maxMultiLogLossHarm:.005,maxMultiCalibrationHarm:.015};
const decided=l=>l.result==='won'||l.result==='lost';
const pregame=l=>Date.parse(l.capturedAt)<=Date.parse(l.observedAt)&&Date.parse(l.observedAt)<Date.parse(l.tip);
const sum=(xs,fn)=>xs.reduce((n,x)=>n+fn(x),0);
const limits=x=>Math.max(.001,Math.min(.999,x));

function losses(row,key){
  const p=row.probability[key], y=Number(row.result==='won');
  return {brier:(p-y)**2,logLoss:-Math.log(limits(y?p:1-p)),gap:p-y};
}

function results(rows,arms){
  const slates=Map.groupBy(rows,l=>l.date), n=rows.length;
  const counts={legs:n,games:new Set(rows.map(r=>r.game)).size,slates:slates.size,
    from:[...slates.keys()].sort()[0]??null,to:[...slates.keys()].sort().at(-1)??null};
  if(!n)return {...counts,models:null,paired:null};
  const totals=(group,key)=>{
    const scores=group.map(row=>losses(row,key));
    return {n:group.length,brier:sum(scores,r=>r.brier),logLoss:sum(scores,r=>r.logLoss),gap:sum(scores,r=>r.gap)};
  };
  const actual=sum(rows,r=>Number(r.result==='won'))/n;
  const models=Object.fromEntries(arms.map(key=>{
    const overall=totals(rows,key);
    const bins=Map.groupBy(rows,r=>Math.min(9,Math.floor(r.probability[key]*10)));
    return [key,{brier:overall.brier/n,logLoss:overall.logLoss/n,meanProbability:actual+overall.gap/n,actual,
      calibrationGap:overall.gap/n,bins:[...bins].sort(([a],[b])=>a-b).map(([bin,group])=>({
        lower:bin/10,n:group.length,meanProbability:sum(group,l=>l.probability[key])/group.length,
        actual:sum(group,l=>Number(l.result==='won'))/group.length
      }))}];
  }));
  const daily=[...slates.values()].map(group=>Object.fromEntries(arms.map(key=>[key,totals(group,key)])));
  const compare=(a,b)=>{
    const draw=(records,key)=>records.reduce((s,day)=>({
      n:s.n+day[key].n,brier:s.brier+day[key].brier,logLoss:s.logLoss+day[key].logLoss,gap:s.gap+day[key].gap
    }),{n:0,brier:0,logLoss:0,gap:0});
    const difference=records=>{
      const candidate=draw(records,a), control=draw(records,b), n=candidate.n;
      return {brier:(candidate.brier-control.brier)/n,logLoss:(candidate.logLoss-control.logLoss)/n,
        absoluteCalibrationGap:(Math.abs(candidate.gap)-Math.abs(control.gap))/n};
    };
    const point=difference(daily);
    if(daily.length<2)return {point,interval:null};
    let seed=20261130;
    const boot=Array.from({length:2000},()=>difference(Array.from({length:daily.length},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return daily[Math.floor(seed/4294967296*daily.length)];
    })));
    const interval=Object.fromEntries(Object.keys(point).map(metric=>{
      const sorted=boot.map(sample=>sample[metric]).sort((x,y)=>x-y);
      return [metric,[sorted[50],sorted[1949]]];
    }));
    return {point,interval};
  };
  const paired={currentVsBase:compare('current','base')};
  if(arms.includes('joint'))Object.assign(paired,{jointVsCurrent:compare('joint','current'),jointVsBase:compare('joint','base')});
  return {...counts,models,paired};
}

function windows(rows,arms,isMulti){
  return {full:results(rows,arms),multi:results(rows.filter(isMulti),arms)};
}

export function legacyEvidence(source){
  const measured=source.filter(l=>l.provider==='DraftKings'&&['Eligible','Selected'].includes(l.decision)&&
    !l.alternate&&decided(l)&&pregame(l)&&Date.parse(l.graded)>=Date.parse(l.tip))
    .map(l=>({...l,probability:{base:withoutLineup(l),current:l.chance??nbaLegChance(l)}}));
  const dates=[...new Set(measured.map(l=>l.date))].sort();
  const cut=dates[Math.floor(dates.length*.6)];
  const analyze=rows=>windows(rows,['base','current'],l=>(l.context?.absences?.length??0)>=2);
  return {description:'Archived eligible main-line legs. Team statuses are a recorded partial list. The joint forecast cannot be reconstructed.',
    cut,all:analyze(measured),earlier:analyze(measured.filter(l=>l.date<cut)),later:analyze(measured.filter(l=>l.date>=cut))};
}

export function reproduceRanking(source,observedAt){
  const pool=source.filter(l=>l.observedAt===observedAt&&l.provider==='DraftKings'&&
    ['Eligible','Selected'].includes(l.decision)&&!l.alternate&&pregame(l));
  const tie=(a,b)=>b.form.season.n-a.form.season.n;
  const removeImpact=l=>l.score-8*defaults.weights.context*(l.context?.lineup?.adjustment??0);
  const before=[...pool].sort((a,b)=>withoutLineup(b)-withoutLineup(a)||tie(a,b)||removeImpact(b)-removeImpact(a));
  const after=[...pool].sort((a,b)=>nbaLegChance(b)-nbaLegChance(a)||tie(a,b)||b.score-a.score);
  return {observedAt,count:pool.length,rows:after.filter(l=>l.context?.absences?.length>=2).map(l=>{
    const chosen=l.context?.lineup;
    return {name:l.name,team:l.team,side:l.side,line:l.line,stat:l.stat,
      base:withoutLineup(l),current:nbaLegChance(l),priorRank:before.indexOf(l)+1,newRank:after.indexOf(l)+1,
      chosen:chosen?{name:chosen.name,status:chosen.current}:null,
      explanationOnly:l.context.absences.filter(a=>a.name!==chosen?.name).map(a=>a.name)};
  })};
}

export function shadowEvidence(rows,dates){
  const scored=rows.filter(l=>decided(l)&&pregame(l)&&Date.parse(l.graded)>=Date.parse(l.tip)&&
    ['base','current','joint'].every(key=>Number.isFinite(l.probability?.[key])&&l.probability[key]>=0&&l.probability[key]<=1));
  const arms=['base','current','joint'], multi=l=>l.probability.out.length>=2;
  const earlyDates=new Set(dates.slice(0,protocol.diagnosticSlates));
  const early=scored.filter(l=>earlyDates.has(l.date)), holdout=scored.filter(l=>!earlyDates.has(l.date));
  const test=windows(holdout,arms,multi);
  const canJudge=test.full.slates>=protocol.holdoutSlates&&test.multi.slates>=protocol.multiSlates&&
    test.multi.games>=protocol.multiGames&&test.multi.legs>=protocol.multiLegs;
  const qualifies=canJudge&&['jointVsCurrent','jointVsBase'].every(key=>
    test.multi.paired[key].interval.brier[1]<0&&
    test.multi.paired[key].interval.logLoss[1]<=protocol.maxMultiLogLossHarm&&
    test.multi.paired[key].interval.absoluteCalibrationGap[1]<=protocol.maxMultiCalibrationHarm&&
    test.full.paired[key].interval.brier[1]<=protocol.maxFullPoolBrierHarm);
  return {protocol,frozen:{dates:dates.length,legs:rows.length,games:new Set(rows.map(l=>l.game)).size,
    pending:rows.filter(l=>!l.result).length,pushes:rows.filter(l=>l.result==='push').length,voids:rows.filter(l=>l.result==='void').length},
    diagnostics:windows(early,arms,multi),holdout:test,
    decision:!canJudge?'collect more untouched slates':qualifies?'candidate clears preregistered gate':'candidate does not clear preregistered gate'};
}
