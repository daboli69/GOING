// Every feature is computed before its card. Current ESPN career stats never enter training.
import {ufcModelVersion,ufcMembers} from '/home/user/GOING/site/fights-core.mjs';
import {archiveHistory,normalize} from '/home/user/GOING/scripts/ufc-model-data.mjs';

const recentLimit=8;
const day=86400000;
const sum=(rows,fn)=>rows.reduce((total,row)=>total+fn(row),0);
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const sigmoid=v=>1/(1+Math.exp(-v));
const elo=(a,b)=>sigmoid((a-b)*Math.log(10)/400);
const logit=p=>Math.log(p/(1-p));
const diff=(a,b,scale)=>clamp((a-b)/scale,-4,4);

function profile(fighter){
  const rows=fighter.bouts.filter(r=>r.stats).slice(0,recentLimit);
  if(rows.length<2)return null;
  const total=(side,k)=>sum(rows,r=>r.stats.stats[side][k]);
  const time=sum(rows,r=>r.stats.minutes),att=total(0,'att'),tdAtt=total(0,'tdAtt');
  const sig=total(0,'sig'),tdAgainst=total(1,'tdAtt');
  return {n:rows.length,strikes:(sig+7)/(time+2),absorbed:(total(1,'sig')+7)/(time+2),
    accuracy:(sig+5)/(att+12),defense:1-(total(1,'sig')+5)/(total(1,'att')+12),
    close:(total(0,'close')+2)/(sig+8),td:(tdAtt+0.4)*15/(time+3),
    tdAcc:(total(0,'td')+1)/(tdAtt+3),tdDef:1-(total(1,'td')+1)/(tdAgainst+3),
    sub:(total(0,'sub')+0.1)*15/(time+3),control:(total(0,'control')+30)/(60*time+180),
    allowedControl:(total(1,'control')+30)/(60*time+180),kd:(total(0,'kd')+0.1)*15/(time+3)};
}

function similarity(a,b){
  return Math.hypot((a.strikes-b.strikes)/2,(a.td-b.td)/3,(a.close-b.close)/0.25,(a.sub-b.sub)/1.5);
}
function styleHistory(fighter,opponentStyle,opponentId){
  if(!opponentStyle)return null;
  const matches=fighter.bouts.filter(r=>r.oppId!==opponentId.id&&r.oppId!==opponentId.legacy&&r.oppStyle&&similarity(r.oppStyle,opponentStyle)<=1.75);
  const weight=r=>1/(1+similarity(r.oppStyle,opponentStyle)**2);
  const w=sum(matches,weight),wins=matches.filter(r=>r.score===1).length,draws=matches.filter(r=>r.score===0.5).length;
  return {n:matches.length,wins,draws,losses:matches.length-wins-draws,adjusted:sum(matches,r=>weight(r)*(r.score-r.expected))/(w+3)};
}
const headToHead=(a,opponent)=>a.bouts.filter(r=>r.oppId===opponent.id||opponent.legacy&&r.oppId===opponent.legacy);
const residual=(f,count)=>{
  const rows=f.bouts.slice(0,count);
  return sum(rows,r=>r.score-r.expected)/(rows.length+2);
};
const classify=p=>!p?null:p.td>=4&&p.close>=0.31?'Grappling-heavy':p.td<2.7&&p.close<0.26?'Distance striking':'Mixed';


const year=365.25*day;
const ratingK=32,finishBoost=1.25,rowsFrom='2001-01-01',oofFrom='2008',testFrom='2024';
const isFinish=method=>/KO|TKO|Submission|\bSUB\b/i.test(method||'');
const age=(f,date)=>{const t=Date.parse(f.bio?.dob);return Number.isFinite(t)?(date-t)/year:null;};
const gap=(x,y,scale)=>x==null||y==null?0:diff(x,y,scale);

function physical(a,b,date){
  const [x,y]=[age(a,date),age(b,date)],[p,q]=[a.bio||{},b.bio||{}];
  const late=v=>v==null?null:Math.max(0,v-32);
  const southpaw=f=>/southpaw|switch/i.test(f.bio?.stance||'')?1:0;
  return {values:[gap(x,y,5),gap(late(x),late(y),3),gap(p.reach,q.reach,4),gap(p.height,q.height,4),southpaw(a)-southpaw(b)],
    shown:[a,b].map((f,i)=>({age:[x,y][i],reach:f.bio?.reach??null,height:f.bio?.height??null,stance:f.bio?.stance??null}))};
}

function matchup(a,b,first,second,date){
  const n=[a.bouts.length,b.bouts.length];
  const [p,q]=[first,second],rating=elo(a.rating,b.rating),prior=logit(rating);
  const layoff=f=>f.bouts.length?clamp((date-f.bouts[0].time)/day,0,1000):365;
  const direct=headToHead(a,b);
  const form=[prior,diff(residual(a,5),residual(b,5),0.25),diff(Math.log1p(n[0]),Math.log1p(n[1]),1),
    diff(layoff(b),layoff(a),365),sum(direct,r=>r.score-r.expected)/(direct.length+3)];
  const body=physical(a,b,date);
  const similar=[styleHistory(a,q,b),styleHistory(b,p,a)];
  const style=similar.every(x=>x)&&similar.some(x=>x.n>=2)?[prior,
    diff(similar[0].adjusted,similar[1].adjusted,0.25)]:null;
  const strike=p&&q?[prior,diff(p.strikes-p.absorbed,q.strikes-q.absorbed,2),
    diff(p.accuracy*(1-q.defense),q.accuracy*(1-p.defense),0.12),diff(p.kd,q.kd,0.6)]:null;
  const grappling=p&&q?[prior,diff(p.td*p.tdAcc*(1-q.tdDef),q.td*q.tdAcc*(1-p.tdDef),1),
    diff(p.control+q.allowedControl,q.control+p.allowedControl,0.25),diff(p.sub,q.sub,1.5)]:null;
  // Missing groups enter the joint model as zeros: no evidence either way.
  const joint=[...form,...body.values,...(strike?.slice(1)??[0,0,0]),...(grappling?.slice(1)??[0,0,0]),style?.[1]??0];
  return {n,rating,vectors:{form,physical:[prior,...body.values],striking:strike,grappling,styles:style,joint},similar,body:body.shown,
    direct:{wins:direct.filter(r=>r.score===1).length,losses:direct.filter(r=>r.score===0).length,draws:direct.filter(r=>r.score===0.5).length},
    profiles:[p,q].map(x=>x?{...x,style:classify(x)}:null)};
}

function archiveRows(cards,priors={}){
  const fighters=new Map(),rows=[],claimed=new Set();
  const {archive={},details={},bios={},markets={}}=priors;
  const legacyKey=name=>'n:'+normalize(name||'');
  const fighter=(id,name)=>{
    if(!fighters.has(id)){
      const key=legacyKey(name),old=id.startsWith('n:')?null:fighters.get(key);
      // A pre-ESPN archive record carries over once, by exact normalized name.
      const adopt=old&&!claimed.has(key);
      if(adopt)claimed.add(key);
      fighters.set(id,{id,name,rating:adopt?old.rating:1500,bouts:adopt?[...old.bouts]:[],legacy:adopt?key:null,
        bio:bios[id]??details[normalize(name||'')]??null});
    }
    return fighters.get(id);
  };
  const ordered=[...cards].sort((a,b)=>a.start.localeCompare(b.start));
  const espnFrom=ordered[0]?.date??'9999';
  const early=archiveHistory(archive,espnFrom).map(r=>({date:r.date,time:Date.parse(r.date+'T23:00:00Z'),
    names:r.names,score:r.result==='W'?1:r.result==='L'?0:0.5,method:r.method,stats:r.stats?{minutes:r.minutes,stats:r.stats}:null,market:null}));
  const late=ordered.flatMap(card=>card.bouts.flatMap(bout=>{
    if(bout.status!=='final'||bout.outcome==='no-contest'||(!bout.winner&&bout.outcome!=='draw'))return [];
    const [a,b]=bout.fighters;
    return [{date:card.date,time:Date.parse(card.start),ids:[a.id,b.id],names:[a.name,b.name],score:bout.outcome==='draw'?0.5:Number(a.id===bout.winner),
      method:bout.modelStats?.method??bout.method,stats:bout.modelStats,market:markets[bout.id]?.prob?.[a.id]??null}];
  }));
  for(const sameDay of Map.groupBy([...early,...late],r=>r.date).values()){
    const updates=[];
    for(const r of sameDay){
      const [a,b]=r.ids?r.ids.map((id,i)=>fighter(id,r.names[i])):r.names.map(n=>fighter(legacyKey(n),n));
      if(a===b)continue;
      const pa=profile(a),pb=profile(b),expected=elo(a.rating,b.rating);
      if(r.score!==0.5&&r.date>=rowsFrom)rows.push({date:r.date,time:r.time,ids:r.ids??null,names:r.names,y:r.score,market:r.market,input:matchup(a,b,pa,pb,r.time)});
      updates.push(()=>{
        const change=ratingK*(isFinish(r.method)&&r.score!==0.5?finishBoost:1)*(r.score-expected);
        a.rating+=change;b.rating-=change;
        const stats=r.stats;
        a.bouts.unshift({score:r.score,expected,time:r.time,oppId:b.id,oppStyle:pb,stats});
        b.bouts.unshift({score:1-r.score,expected:1-expected,time:r.time,oppId:a.id,oppStyle:pa,
          stats:stats?{minutes:stats.minutes,stats:[stats.stats[1],stats.stats[0]]}:null});
      });
    }
    for(const update of updates)update();
  }
  return {fighters,rows};
}

// Zero intercept keeps the forecast symmetric when the fighters are swapped. Inputs are scaled, then L2 shrinks unstable slopes.
function fitLogistic(samples,vector,{steps=300,lr=0.5,l2=0.02}={}){
  if(samples.length<100)return null;
  const X=samples.map(vector),dim=X[0].length,scale=Array(dim).fill(0),coef=Array(dim).fill(0);
  for(const x of X)x.forEach((v,i)=>scale[i]+=v*v);
  for(let i=0;i<dim;i++)scale[i]=Math.sqrt(scale[i]/X.length)||1;
  const Z=X.map(x=>x.map((v,i)=>v/scale[i]));
  for(let step=0;step<steps;step++){
    const gradient=Array(dim).fill(0);
    Z.forEach((z,n)=>{
      const error=sigmoid(z.reduce((s,v,i)=>s+v*coef[i],0))-samples[n].y;
      for(let i=0;i<dim;i++)gradient[i]+=error*z[i];
    });
    for(let i=0;i<dim;i++)coef[i]-=lr*(gradient[i]/Z.length+l2*coef[i]);
  }
  const weights=coef.map((c,i)=>c/scale[i]);
  return {weights,n:samples.length,score:x=>x.reduce((s,v,i)=>s+v*weights[i],0)};
}
const groups=['form','physical','striking','grappling','styles'];
const fitGroup=(rows,key,options)=>fitLogistic(rows.filter(r=>r.input.vectors[key]),r=>r.input.vectors[key],options);
const fitMembers=rows=>Object.fromEntries(groups.map(k=>[k,fitGroup(rows,k)]));
const fitJoint=rows=>fitGroup(rows,'joint',{steps:400,l2:0.02});
// Calibration maps out-of-sample logits to outcomes: a slope above 1 undoes shrinkage, below 1 tempers overconfidence.
function fitCalibration(rows){
  const plain=fitLogistic(rows,r=>[r.statsLogit],{steps:800,lr:0.5,l2:0.001});
  const priced=rows.filter(r=>r.market!=null);
  const market=fitLogistic(priced,r=>[logit(clamp(r.market,0.01,0.99)),r.statsLogit],{steps:1500,lr:0.5,l2:0.001});
  return {plain,market};
}
function finalChance(statsLogit,market,cal){
  if(market!=null&&cal.market)return sigmoid(cal.market.score([logit(clamp(market,0.01,0.99)),statsLogit]));
  return sigmoid(cal.plain?cal.plain.score([statsLogit]):statsLogit);
}

function metrics(rows,key){
  const p=r=>clamp(r[key],0.00001,0.99999);
  const n=rows.length;
  if(!n)return {n};
  return {n,accuracy:sum(rows,r=>p(r)===0.5?0.5:Number((p(r)>0.5)===Boolean(r.y)))/n,
    brier:sum(rows,r=>(p(r)-r.y)**2)/n,logLoss:-sum(rows,r=>r.y?Math.log(p(r)):Math.log1p(-p(r)))/n};
}
function reliability(rows){
  const bands=[[0.5,0.6],[0.6,0.7],[0.7,0.8],[0.8,0.9],[0.9,1.01]];
  return bands.map(([lo,hi])=>{
    const side=rows.map(r=>r.final>=0.5?{p:r.final,y:r.y}:{p:1-r.final,y:1-r.y}).filter(r=>r.p>=lo&&r.p<hi);
    return {from:lo,to:Math.min(hi,1),n:side.length,forecast:side.length?sum(side,r=>r.p)/side.length:null,won:side.length?sum(side,r=>r.y)/side.length:null};
  });
}

export function buildUfcEnsemble(cards,priors={}){
  const {fighters,rows}=archiveRows(cards,priors);
  const years=[...new Set(rows.map(r=>r.date.slice(0,4)))].sort();
  // Each year is scored by a joint model fitted only on earlier years.
  const oof=[];
  for(const y of years.filter(y=>y>=oofFrom)){
    const joint=fitJoint(rows.filter(r=>r.date.slice(0,4)<y));
    if(!joint)continue;
    for(const r of rows.filter(r=>r.date.startsWith(y)))oof.push({...r,year:y,statsLogit:joint.score(r.input.vectors.joint)});
  }
  const folds=[],graded=[];
  for(const y of years.filter(y=>y>=testFrom)){
    const cal=fitCalibration(oof.filter(r=>r.year<y));
    const test=oof.filter(r=>r.year===y).map(r=>({date:r.date,time:r.time,ids:r.ids,names:r.names,y:r.y,year:y,elo:r.input.rating,market:r.market,
      stats:finalChance(r.statsLogit,null,cal),final:finalChance(r.statsLogit,r.market,cal)}));
    graded.push(...test);
    const priced=test.filter(r=>r.market!=null);
    folds.push({year:y,final:metrics(test,'final'),stats:metrics(test,'stats'),elo:metrics(test,'elo'),
      priced:{final:metrics(priced,'final'),stats:metrics(priced,'stats'),market:metrics(priced,'market')}});
  }
  const models=fitMembers(rows),joint=fitJoint(rows),cal=fitCalibration(oof);
  const priced=graded.filter(r=>r.market!=null);
  const report={version:ufcModelVersion,training:rows.length,members:Object.fromEntries(Object.entries(models).map(([k,v])=>[k,v?.n??0])),
    first:rows[0]?.date??null,last:rows.at(-1)?.date??null,folds,final:metrics(graded,'final'),stats:metrics(graded,'stats'),elo:metrics(graded,'elo'),
    priced:{final:metrics(priced,'final'),stats:metrics(priced,'stats'),market:metrics(priced,'market')},
    reliability:reliability(graded),
    calibration:{statsSlope:cal.plain?.weights[0]??null,marketWeight:cal.market?.weights[0]??null,statsWeight:cal.market?.weights[1]??null,priced:cal.market?.n??0},
    marketRows:rows.filter(r=>r.market!=null).length};
  return {graded,report,forecast(bout,card){
    const [a,b]=bout.fighters.map(f=>fighters.get(f.id)??{id:f.id,name:f.name,rating:1500,bouts:[],legacy:null,
      bio:priors.bios?.[f.id]??priors.details?.[normalize(f.name||'')]??null});
    if(!joint)return null;
    const input=matchup(a,b,profile(a),profile(b),Date.parse(card.start));
    const consensus=bout.market?.consensus?.prob?.[a.id]??null;
    const statsLogit=joint.score(input.vectors.joint),prob=finalChance(statsLogit,consensus,cal);
    const members=groups.flatMap(key=>{
      const vector=input.vectors[key],model=models[key];
      return vector&&model?[{key,prob:sigmoid(model.score(vector))}]:[];
    });
    return {prob:[prob,1-prob],n:input.n,version:ufcModelVersion,members,stats:finalChance(statsLogit,null,cal),market:consensus,
      similar:input.similar,direct:input.direct,profiles:input.profiles,body:input.body};
  }};
}
