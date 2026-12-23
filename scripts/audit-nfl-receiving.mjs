import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {clamp} from '../site/parlay-core.mjs';
import {protocol,features,frozenReceiving,receivingHistory,pregameReceiving,fitReceiving,predictReceiving,
  verifiedReceivingResult,contextFlags} from './nfl-receiving-experiment.mjs';

const arms=['base',...features];
const sum=(xs,fn)=>xs.reduce((n,x)=>n+fn(x),0);
const eligible=l=>l.decision==='Selected'||l.decision==='Eligible';
const mean=(xs,fn)=>sum(xs,fn)/xs.length;

function aggregate(rows,arm){
  const scores=rows.map(row=>{
    const y=Number(row.result==='won'), p=row.prediction[arm];
    return {brier:(p-y)**2,logLoss:-Math.log(clamp(y?p:1-p,.005,.995)),bias:p-y};
  });
  return {n:rows.length,brier:sum(scores,r=>r.brier),logLoss:sum(scores,r=>r.logLoss),bias:sum(scores,r=>r.bias)};
}

function intervals(rows,arm,key){
  const groups=[...Map.groupBy(rows,row=>row[key]).values()].map(group=>[aggregate(group,arm),aggregate(group,'base')]);
  const compare=sample=>{
    const n=sum(sample,([a])=>a.n);
    return {brier:sum(sample,([a,b])=>a.brier-b.brier)/n,logLoss:sum(sample,([a,b])=>a.logLoss-b.logLoss)/n,
      absoluteBias:(Math.abs(sum(sample,([a])=>a.bias))-Math.abs(sum(sample,([,b])=>b.bias)))/n};
  };
  const point=compare(groups);
  if(groups.length<2)return {point,interval:null};
  let seed=20261130;
  const draws=Array.from({length:2000},()=>compare(groups.map(()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return groups[Math.floor((seed/4294967296)*groups.length)];
  })));
  const interval=Object.fromEntries(Object.keys(point).map(metric=>{
    const sorted=draws.map(x=>x[metric]).sort((a,b)=>a-b);
    return [metric,[sorted[50],sorted[1949]]];
  }));
  return {point,interval};
}

export function evidence(rows){
  const n=rows.length, games=new Set(rows.map(l=>l.game)).size, dates=new Set(rows.map(l=>l.date)).size;
  const weeks=new Set(rows.map(l=>l.game.slice(0,4)+'-'+l.week)).size;
  if(!n)return {n,games,dates,weeks,models:null,paired:null};
  const actual=mean(rows,r=>Number(r.result==='won'));
  const bins=Map.groupBy(rows,r=>Math.min(9,Math.floor(r.prediction.base*10)));
  const models=Object.fromEntries(arms.map(arm=>{
    const stat=aggregate(rows,arm);
    return [arm,{brier:stat.brier/n,logLoss:stat.logLoss/n,meanProbability:actual+stat.bias/n,actual,bias:stat.bias/n,
      calibration:[...bins].sort(([a],[b])=>a-b).map(([bin,sample])=>({
        baselineBin:bin/10,n:sample.length,meanProbability:mean(sample,r=>r.prediction[arm]),
        actual:mean(sample,r=>Number(r.result==='won'))
      }))}];
  }));
  const paired=Object.fromEntries(features.map(arm=>[arm,{game:intervals(rows,arm,'game'),date:intervals(rows,arm,'date')}]));
  return {n,games,dates,weeks,models,paired};
}

export function runReceivingAudit(rows,schedule,archive,extra,{now=Date.now()}={}){
  const frozen=frozenReceiving(rows,schedule), history=receivingHistory(schedule,archive,extra);
  const enriched=frozen.map(l=>({...l,signals:pregameReceiving(l,history),flags:contextFlags(l)}));
  const all=enriched.filter(verifiedReceivingResult);
  const trainPool=all.filter(l=>l.date<=protocol.trainThrough&&Date.parse(l.graded)<=Date.parse(protocol.fitAsOf));
  const holdoutPool=all.filter(l=>l.date>=protocol.testFrom&&l.date<=protocol.testThrough&&
    Date.parse(l.observedAt)>=Date.parse(protocol.fitAsOf));
  const train=trainPool.filter(l=>l.signals), holdout=holdoutPool.filter(l=>l.signals);
  const beta=Object.fromEntries(features.map(feature=>[feature,fitReceiving(train,feature)]));
  const forecast=holdout.map(l=>({...l,prediction:predictReceiving(l,beta)}));
  const full=evidence(forecast);
  // After both trained slopes hit zero, show an exploratory fixed increase, without selecting a slope on the holdout.
  const fixedCoefficient=.10;
  const sensitivity=holdout.map(l=>({...l,prediction:predictReceiving(l,{targets:fixedCoefficient,air:fixedCoefficient})}));
  const decision=full.weeks<protocol.minimumHoldoutWeeks?'Insufficient independent holdout weeks':
    'Assess the paired metrics and role-change coverage before any production change';
  const armCoverage={frozen:frozen.length,verified:all.length,trainBeforeFeatures:trainPool.length,
    trainPaired:train.length,holdoutBeforeFeatures:holdoutPool.length,holdoutPaired:holdout.length};
  const upcoming=enriched.filter(l=>l.signals&&!l.result&&l.date>protocol.testThrough&&
    Date.parse(l.observedAt)<=now&&now<Date.parse(l.tip)&&now-Date.parse(l.capturedAt)<=7200000);
  return {
    protocol,beta,coverage:armCoverage,train:evidence(train.map(l=>({...l,prediction:predictReceiving(l,beta)}))),
    later:{full,qualifying:evidence(forecast.filter(eligible)),
      receiversAndTightEnds:evidence(forecast.filter(l=>l.pos!=='RB')),
      quarterbackChange:evidence(forecast.filter(l=>l.flags.quarterback)),
      teammateChange:evidence(forecast.filter(l=>l.flags.teammate)),
      noRecordedChange:evidence(forecast.filter(l=>!l.flags.quarterback&&!l.flags.teammate))},
    exploratoryFixedBoost:{coefficient:fixedCoefficient,full:evidence(sensitivity),qualifying:evidence(sensitivity.filter(eligible)),
      quarterbackChange:evidence(sensitivity.filter(l=>l.flags.quarterback)),
      teammateChange:evidence(sensitivity.filter(l=>l.flags.teammate))},
    decision,upcoming:upcoming.map(l=>({
      key:l.k,date:l.date,game:l.game,tip:l.tip,player:l.player,name:l.name,team:l.team,
      side:l.side,line:l.line,price:l.price,provider:l.provider,quoteAt:l.capturedAt,observedAt:l.observedAt,
      defaultDecision:l.decision,changes:l.flags,signals:l.signals,probability:predictReceiving(l,beta)
    }))
  };
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [tracker,schedule,archive,extra,freezeFile]=process.argv.slice(2);
  if(![tracker,schedule,archive,extra].every(Boolean))
    throw new Error('Use audit-nfl-receiving.mjs <tracker rows> <schedule> <NFL play-by-play> <NFL extras> [prospective output path]');
  const inputs=await Promise.all([tracker,schedule,archive,extra].map(path=>readFile(path,'utf8')));
  const report=runReceivingAudit(...inputs.map(input=>JSON.parse(input)));
  const sourceHashes=inputs.map(input=>createHash('sha256').update(input).digest('hex'));
  if(freezeFile){
    if(!report.upcoming.length)throw new Error('No ungraded, freshly quoted prospective legs before kickoff.');
    const writtenAt=new Date().toISOString(), predictions=report.upcoming.filter(l=>Date.parse(writtenAt)<Date.parse(l.tip));
    if(!predictions.length)throw new Error('Kickoff passed before the prospective capture could be written.');
    await writeFile(freezeFile,JSON.stringify({writtenAt,protocol,beta:report.beta,sourceHashes,predictions},null,2)+'\n',{flag:'wx'});
  }
  console.log(JSON.stringify({...report,sourceHashes},null,2));
}
