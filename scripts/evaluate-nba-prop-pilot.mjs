import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const cutoff='2026-11-16';
const markets={
  points_rebounds_assists:'PRA',steals:'Steals',blocks:'Blocks',double_double:'Double-doubles',
  points_1q:'First-quarter points',rebounds_1q:'First-quarter rebounds',assists_1q:'First-quarter assists'
};
const limited={points_first3min:'First-three-minute points',rebounds_first3min:'First-three-minute rebounds',
  assists_first3min:'First-three-minute assists',triple_double:'Triple-doubles',
  points_assists:'Points + assists',points_rebounds:'Points + rebounds',rebounds_assists:'Rebounds + assists'};
const minSlates=8, minCases=60, hours=3600000;
const key=(game,player)=>game+'|'+player;
const avg=values=>values.reduce((a,b)=>a+b,0)/values.length;
const prob=price=>price>0?100/(100+price):-price/(100-price);
const clip=p=>Math.min(.99,Math.max(.01,p));
const actual=(m,n)=>m==='points_rebounds_assists'?(Number.isFinite(n.pts)&&Number.isFinite(n.reb)&&Number.isFinite(n.ast)?n.pts+n.reb+n.ast:null):
  m==='double_double'?(['pts','reb','ast','stl','blk'].every(k=>Number.isFinite(n[k]))?
    Number(['pts','reb','ast','stl','blk'].filter(k=>n[k]>=10).length>=2):null):
  n[{points_1q:'pts',rebounds_1q:'reb',assists_1q:'ast',steals:'stl',blocks:'blk'}[m]];

function minutes(value){
  if(typeof value==='number')return Number.isFinite(value)?value:0;
  const parts=String(value??'').match(/^(\d+)(?::([0-5]\d))?$/);
  return parts?Number(parts[1])+Number(parts[2]||0)/60:0;
}

function history(rows,games,market){
  const byPlayer=new Map(), seen=new Set();
  for(const row of rows){
    const game=games.get(row.game), min=minutes(row.minutes), value=actual(market,row);
    const id=key(row.game,row.player), tip=Date.parse(game?.tip);
    if(!game?.final||!Number.isFinite(tip)||!Number.isFinite(value)||!row.player||min<=0||seen.has(id))continue;
    seen.add(id);
    if(!byPlayer.has(row.player))byPlayer.set(row.player,[]);
    byPlayer.get(row.player).push({id,tip,min,value});
  }
  for(const player of byPlayer.values())player.sort((a,b)=>b.tip-a.tip);
  return byPlayer;
}

function selectProps(rows){
  const quotes=rows.filter(q=>q.player&&q.opening&&q.updatedAt&&Date.parse(q.updatedAt)<Date.parse(q.tip));
  const counterpart=new Map(quotes.filter(q=>q.kind==='over_under'&&q.side==='under'&&q.offerId!=null)
    .map(q=>[q.book+'|'+q.offerId,q]));
  const picks=new Map(), kinds=new Map();
  for(const q of quotes){
    if(!Object.hasOwn(markets,q.market)||q.side!==(q.kind==='over_under'?'over':'yes'))continue;
    const pair=counterpart.get(q.book+'|'+q.offerId);
    const paired=pair?.line===q.line&&pair?.gameId===q.gameId&&pair?.playerId===q.playerId&&
      pair?.market===q.market&&pair?.updatedAt===q.updatedAt;
    if(q.kind==='over_under'&&!paired)continue;
    const marketProb=paired?prob(q.price)/(prob(q.price)+prob(pair.price)):null;
    const distance=Math.abs((marketProb??prob(q.price))-.5);
    const cell=[q.providerGameId,q.playerId,q.market].join('|'), prev=picks.get(cell);
    // Selection is entirely pregame. Missing outcomes cannot make a different offer eligible.
    const type=paired?0:1;
    if(!prev||type<kinds.get(cell)||type===kinds.get(cell)&&distance<prev.distance){
      picks.set(cell,{...q,marketProb,distance});
      kinds.set(cell,type);
    }
  }
  return [...picks.values()];
}

function predicts(q,past,tracking){
  const at=Date.parse(q.updatedAt);
  const available=(past||[]).filter(x=>x.tip<=at-30*hours&&x.id!==key(q.providerGameId,q.playerId)).slice(0,20);
  if(available.length<5)return null;
  const hit=x=>Number(q.kind==='milestone'?(q.market==='double_double'?x.value===1:x.value>=q.line):x.value>q.line);
  const predictedMinutes=.55*avg(available.slice(0,5).map(x=>x.min))+.45*avg(available.map(x=>x.min));
  const weight=x=>.35+.65*Math.exp(-Math.abs(x.min-predictedMinutes)/(q.period==='1q'?2.5:7));
  const smooth=(pool,w)=>{
    const weights=pool.map(w);
    const weightedRate=pool.reduce((sum,x,i)=>sum+weights[i]*hit(x),0)/weights.reduce((a,b)=>a+b,0);
    return clip((pool.length*weightedRate+2.5)/(pool.length+5));
  };
  const baseline=smooth(available,()=>1);
  const role=smooth(available,weight);
  let usage=null;
  if(q.market==='points_rebounds_assists'){
    const known=available.filter(x=>x.tip<=at-60*hours&&tracking.has(x.id));
    if(known.length>=5){
      const recent=avg(known.slice(0,5).map(x=>tracking.get(x.id)));
      const prior=avg(known.map(x=>tracking.get(x.id)));
      const expected=.55*recent+.45*prior;
      usage=smooth(available,x=>x.tip<=at-60*hours&&tracking.has(x.id)?
        weight(x)*(.6+.4*Math.exp(-Math.abs(tracking.get(x.id)-expected)/8)):weight(x));
    }
  }
  return {baseline,role,usage,history:available.length};
}

const brier=(p,y)=>(p-y)**2;
const log=(p,y)=>-(y*Math.log(clip(p))+(1-y)*Math.log1p(-clip(p)));
const fixed=n=>n==null?'—':n.toFixed(4);

function summarize(rows,model){
  if(!rows.length)return null;
  const score=(field,fn)=>avg(rows.map(r=>fn(r[field],r.hit)));
  const byDay=new Map();
  for(const r of rows){
    const entry=byDay.get(r.date)||{n:0,brier:0,log:0};
    entry.n++;
    entry.brier+=brier(r[model],r.hit)-brier(r.baseline,r.hit);
    entry.log+=log(r[model],r.hit)-log(r.baseline,r.hit);
    byDay.set(r.date,entry);
  }
  const slates=[...byDay.values()];
  let rng=80411;
  const deltas=[], logs=[];
  if(slates.length>=5){
    for(let i=0;i<4000;i++){
      let sum=0, logSum=0, n=0;
      for(let j=0;j<slates.length;j++){
        rng=(Math.imul(rng,1664525)+1013904223)>>>0;
        const d=slates[Math.floor(rng*slates.length/4294967296)];
        sum+=d.brier;logSum+=d.log;n+=d.n;
      }
      deltas.push(sum/n);logs.push(logSum/n);
    }
    deltas.sort((a,b)=>a-b);logs.sort((a,b)=>a-b);
  }
  const paired=rows.filter(r=>r.marketProb!=null);
  return {
    n:rows.length,slates:slates.length,games:new Set(rows.map(r=>r.gameId)).size,hits:rows.filter(r=>r.hit).length,
    baselineBrier:score('baseline',brier),modelBrier:score(model,brier),
    baselineLog:score('baseline',log),modelLog:score(model,log),
    market:paired.length?{n:paired.length,brier:avg(paired.map(r=>brier(r.marketProb,r.hit))),
      baselineBrier:avg(paired.map(r=>brier(r.baseline,r.hit))),modelBrier:avg(paired.map(r=>brier(r[model],r.hit))),
      log:avg(paired.map(r=>log(r.marketProb,r.hit))),modelLog:avg(paired.map(r=>log(r[model],r.hit)))}:null,
    interval:deltas.length?[deltas[100],deltas[3899]]:null,
    logInterval:logs.length?[logs[100],logs[3899]]:null,
    familyUpper:deltas.length?deltas[3985]:null,
    mean:avg(rows.map(r=>r[model])),observed:avg(rows.map(r=>r.hit))
  };
}

const [input,out='.cache/nba-prop-results']=process.argv.slice(2);
if(!input)throw new Error('Pass the saved NBA research sample.');
const sample=JSON.parse(await readFile(input,'utf8')), games=new Map(sample.games.map(g=>[g.id,g]));
const passing=new Map(sample.passing.filter(r=>Number.isFinite(r.value)).map(r=>[key(r.game,r.player),r.value]));
const tracking=new Map(sample.rebounding.flatMap(r=>{
  const id=key(r.game,r.player);
  return Number.isFinite(r.value)&&passing.has(id)?[[id,passing.get(id)+r.value]]:[];
}));
const historyByMarket=Object.fromEntries(Object.keys(markets).map(m=>[m,history(m.endsWith('_1q')?sample.quarters:sample.boxes,games,m)]));
const byMarket={}, cases=[];
const picks=selectProps(sample.rows);
for(const q of picks){
  if(!['hit','miss'].includes(q.status))continue;
  const model=predicts(q,historyByMarket[q.market].get(q.playerId),tracking);
  if(model)cases.push({date:q.date,gameId:q.gameId,playerId:q.playerId,player:q.player,book:q.book,
    market:q.market,period:q.period,line:q.line,side:q.side,price:q.price,offerId:q.offerId,openingAt:q.updatedAt,
    hit:Number(q.status==='hit'),marketProb:q.marketProb,...model});
}
for(const [market,label] of Object.entries({...markets,...limited})){
  const offers=sample.rows.filter(q=>q.market===market);
  const settled=offers.filter(q=>['hit','miss'].includes(q.status));
  const chosen=picks.filter(q=>q.market===market);
  const rows=cases.filter(r=>r.market===market);
  const earlier=summarize(rows.filter(r=>r.date<cutoff),'role'), later=summarize(rows.filter(r=>r.date>=cutoff),'role');
  const qualifies=earlier&&later&&later.n>=minCases&&later.slates>=minSlates&&later.familyUpper<0&&
    later.modelLog<later.baselineLog&&earlier.modelBrier<earlier.baselineBrier;
  byMarket[market]={label,offered:offers.length,settled:settled.length,
    examined:chosen.length,earlier,later,qualifies,
    bookSides:Object.fromEntries(Object.entries(Object.groupBy(offers,q=>q.book)).map(([k,v])=>[k,v.length]))};
}
const usageRows=cases.filter(r=>r.usage!=null&&r.date>=cutoff);
const usage=summarize(usageRows,'usage'), matchingRole=summarize(usageRows,'role');
const report={cutoff,sourceCapturedAt:sample.capturedAt,dataPages:sample.pages,
  sampledSlates:sample.dates.length,games:sample.snapshots.length,officialChecks:sample.spotChecks.length,
  officialAgree:sample.spotChecks.filter(x=>x.match).length,byMarket,usage,matchingRole};

const lines=['# NBA player prop pilot','',
  'Earlier slates precede '+cutoff+'. Later slates form the holdout. Scores are paired on the same offer and outcome. Lower is better.',
  '',sample.snapshots.length+' sampled games across '+sample.dates.length+' requested slates. Official NBA checks agreed for '+
    report.officialAgree+' of '+report.officialChecks+' stat values.',
  '', '| Market | Earlier n | Later n | Later slates | Baseline Brier | Minutes Brier | Δ Brier, 95% slate interval | Baseline log loss | Minutes log loss |',
  '|---|---:|---:|---:|---:|---:|---|---:|---:|'];
for(const row of Object.values(byMarket)){
  const {earlier:e,later:l}=row;
  lines.push('| '+[row.label,e?.n??0,l?.n??0,l?.slates??0,fixed(l?.baselineBrier),fixed(l?.modelBrier),
    l?fixed(l.modelBrier-l.baselineBrier)+(l.interval?' ['+l.interval.map(fixed).join(', ')+']':''):'—',
    fixed(l?.baselineLog),fixed(l?.modelLog)].join(' | ')+' |');
}
lines.push('', 'A candidate needs at least '+minCases+' holdout cases and '+minSlates+' slates, improvement on both holdout metrics, '+
  'earlier Brier improvement and a family-adjusted upper Brier confidence bound below zero. '+Object.values(byMarket).filter(m=>m.qualifies).length+' passed.',
  '', '| Coverage | All opening sides | Gradeable sides | Selected pregame prop cases before history requirements |',
  '|---|---:|---:|---:|');
for(const row of Object.values(byMarket))lines.push('| '+[row.label,row.offered,row.settled,row.examined].join(' | ')+' |');
if(usage)lines.push('','On '+usage.n+' held-out PRA cases with tracking, historical form scored '+fixed(usage.baselineBrier)+
  ', the minutes candidate scored '+fixed(matchingRole.modelBrier)+', and adding potential assists and rebound chances scored '+
  fixed(usage.modelBrier)+' Brier on those same cases.');
await mkdir(out,{recursive:true});
await writeFile(join(out,'results.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(join(out,'paired-cases.ndjson'),cases.map(r=>JSON.stringify(r)).join('\n')+'\n');
await writeFile(join(out,'results.md'),lines.join('\n')+'\n');
console.log(lines.join('\n'));
