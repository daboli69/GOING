import {collegeForecast,collegeHistory} from '../site/college-core.mjs';
import {fitCollegeMargins} from './cbb-margin.mjs';

const direction=({away,home})=>[away,home];
const logistic=x=>1/(1+Math.exp(-x));
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const coefficientsPrior=[Math.LN10/4,.45*Math.LN10/4,0,0,0];
const featureNames=['Season Elo','Home field','Schedule-adjusted margin','Passing matchup','Rushing matchup'];
const hasEfficiency=f=>f&&[f.pass,f.rush,f.defPass,f.defRush].every(Number.isFinite);
const exactForm=(form,team,game)=>form[team.id]?.find(f=>f.game===game.id&&f.start===Date.parse(game.start));
function features(g,history,form,marginFor){
  const base=collegeForecast(g,history);
  if(!base)return null;
  const elo=direction(g).map(t=>history.teams[t.id].elo);
  const margin=marginFor({...g,neutral:true});
  const result={base,elo,margin};
  if(!form.every(hasEfficiency)||!Number.isFinite(margin))return result;
  const [a,h]=form;
  // EPA allowed is measured for the opponent's offense. Higher allowed EPA favors the attack.
  const unit=(off,def)=>[(a[off]+h[def])/2,(h[off]+a[def])/2];
  const pass=unit('pass','defPass'),rush=unit('rush','defRush');
  return {...result,x:[(elo[1]-elo[0])/100,g.neutral?0:1,margin/14,(pass[1]-pass[0])/.3,(rush[1]-rush[0])/.3]};
}

function fit(rows){
  // Ridge logistic regression, with the current Elo formula as the prior and no seed or market input.
  const ridge=6, b=coefficientsPrior.slice();
  const step=1/(ridge+.25*rows.reduce((sum,r)=>sum+dot(r.x,r.x),0));
  for(let i=0;i<500;i++){
    const gradient=b.map((v,j)=>ridge*(v-coefficientsPrior[j]));
    for(const {x,y} of rows){
      const error=logistic(dot(b,x))-y;
      for(let j=0;j<b.length;j++)gradient[j]+=error*x[j];
    }
    for(let j=0;j<b.length;j++)b[j]-=step*gradient[j];
    if(Math.max(...gradient.map(Math.abs))*step<1e-7)break;
  }
  return b;
}

const losses=(rows,predict)=>{
  let brier=0,logLoss=0;
  for(const row of rows){
    const p=predict(row);
    brier+=(p-row.y)**2;
    logLoss-=Math.log(Math.max(1e-12,row.y?p:1-p));
  }
  return {brier:brier/rows.length,logLoss:logLoss/rows.length};
};

export function fbsPlayoffModel(finals,form,season,asOf){
  const games=[...finals].filter(g=>g.status==='final'&&Number.isFinite(g.aScore)&&Number.isFinite(g.hScore)&&Date.parse(g.start)<asOf)
    .sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
  const history=collegeHistory(games),marginFor=fitCollegeMargins(games),rows=[],prior=[];
  const days=Map.groupBy(games,g=>g.date);
  for(const [date,slate] of days){
    // Freeze Elo at the start of each slate so a same-day final cannot leak into another game.
    const pregame=collegeHistory(prior), pregameMargin=fitCollegeMargins(prior);
    for(const g of slate){
      if(g.aScore===g.hScore)continue;
      const f=features(g,pregame,direction(g).map(t=>exactForm(form,t,g)),pregameMargin);
      if(f?.x)rows.push({date,x:f.x,y:Number(g.hScore>g.aScore),baseline:f.base.pHome});
    }
    prior.push(...slate);
  }
  const cutoff=season+'-11-01';
  const training=rows.filter(r=>r.date<cutoff),holdout=rows.filter(r=>r.date>=cutoff&&r.date<=season+'-12-06');
  let validation=null, coefficients=null;
  if(training.length>=80&&holdout.length>=60){
    const b=fit(training);
    const baseline=losses(holdout,r=>r.baseline);
    const matchup=losses(holdout,r=>logistic(dot(b,r.x)));
    const selected=matchup.brier<baseline.brier&&matchup.logLoss<baseline.logLoss;
    validation={training:training.length,games:holdout.length,start:holdout[0].date,end:holdout.at(-1).date,baseline,matchup,selected};
    if(selected)coefficients=fit(rows);
  }
  const predict=g=>{
    const profiles=direction(g).map(t=>exactForm(form,t,g)??
      form[t.id]?.find(f=>f.start<=asOf&&hasEfficiency(f))??null);
    const f=features(g,history,profiles,marginFor);
    if(!f)return null;
    const matched=Boolean(coefficients&&f.x);
    const drivers=matched?f.x.map((value,i)=>({label:featureNames[i],weight:value*coefficients[i]}))
      .filter(d=>Math.abs(d.weight)>1e-6).sort((a,b)=>Math.abs(b.weight)-Math.abs(a.weight)).slice(0,2)
      .map(d=>({label:d.label,side:Number(d.weight>0)})):[];
    return {pHome:matched?logistic(dot(coefficients,f.x)):f.base.pHome,baseline:f.base.pHome,
      method:matched?'matchup':'elo',elo:f.elo,margin:f.margin,drivers,games:[f.base.aN,f.base.hN],
      units:profiles.map(p=>hasEfficiency(p)?{start:new Date(p.start).toISOString(),pass:p.pass,rush:p.rush,
        defPass:p.defPass,defRush:p.defRush}:null)};
  };
  return {predict,validation,version:coefficients?'fbs-cfp-matchup-v1':'college-v1'};
}
