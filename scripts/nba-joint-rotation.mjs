import {nbaLegChance} from '../site/nba-parlay-engine.mjs';
import {clamp} from '../site/parlay-core.mjs';

export const rotationVersion='joint-rotation-v2';
export const withoutLineup=leg=>nbaLegChance({...leg,context:{...leg.context,lineup:null}});

const stats={Points:'PTS',Assists:'AST',Rebounds:'REB',Threes:'3PT'};
const mean=(group,fn)=>group.reduce((sum,{row,w})=>sum+w*fn(row),0);
const effective=group=>group.length?mean(group,()=>1)**2/group.reduce((sum,{w})=>sum+w*w,0):0;

export function roleMinutes(raw){
  if(typeof raw!=='string'||!/^\d+(?::[0-5]\d)?$/.test(raw))return null;
  const [m,s='0']=raw.split(':');
  return Number(m)+Number(s)/60;
}

export function roleValues(labels,athlete){
  const at=label=>athlete.stats?.[labels.indexOf(label)];
  const values={};
  for(const [stat,label] of Object.entries(stats)){
    const raw=at(label);
    if(typeof raw==='string'&&(stat==='Threes'?/^\d+-\d+$/:/^\d+$/).test(raw))values[stat]=Number(raw.split('-')[0]);
  }
  return values;
}

function distribution(group){
  const weight=mean(group,()=>1), minutes=mean(group,r=>r.minutes);
  return {minutes:minutes/weight,rate:mean(group,r=>r.value)/minutes};
}

const decided=(group,leg,shift)=>{
  const value=row=>Math.max(0,Math.round(row.value+shift));
  const bets=mean(group,row=>Number(value(row)!==leg.line));
  return bets?mean(group,row=>Number(leg.side==='Over'?value(row)>leg.line:value(row)<leg.line))/bets:null;
};

// History rows contain one prior final per game, with explicitly known participation encoded as true/false.
export function jointRotation(leg,rotation,history,{asOf}){
  const base=withoutLineup(leg), current=nbaLegChance(leg);
  const out=rotation.filter(r=>r.state==='out'), provisional=rotation.filter(r=>r.state==='provisional'||r.state==='unknown');
  const fallback={base,current,joint:current,adjustment:current-base,method:'current',out:out.map(r=>r.name),
    provisional:provisional.map(r=>r.name),exact:0,comparable:0,effective:0,reference:0};
  if(out.length<2||!(Date.parse(asOf)<Date.parse(leg.tip)))return fallback;
  const known=rotation.filter(r=>r.state==='out'||r.state==='in');
  const totalWeight=known.reduce((n,r)=>n+r.weight,0), outWeight=out.reduce((n,r)=>n+r.weight,0);
  const selected=new Map();
  const cutoff=Date.parse(asOf);
  for(const row of history){
    if(!row.id||String(row.id)===String(leg.game)||row.team!==leg.team||!(row.date<leg.date)||
      !(Date.parse(row.tip)<cutoff&&Date.parse(row.observedAt)<=cutoff)||
      !(row.minutes>0)||!Number.isFinite(row.value))continue;
    // Identical copies cannot multiply evidence. Conflicting copies leave this game out.
    const prior=selected.get(row.id);
    if(prior===undefined)selected.set(row.id,row);
    else if(prior&&JSON.stringify(prior)!==JSON.stringify(row))selected.set(row.id,null);
  }
  const rows=[...selected.values()].filter(Boolean);
  const scored=rows.map(row=>{
    let seen=0, same=0, seenOut=0, absentOut=0;
    for(const mate of known){
      const played=row.played[mate.id];
      if(typeof played!=='boolean')continue;
      seen+=mate.weight;
      if(mate.state==='out'){
        seenOut+=mate.weight;
        if(!played)absentOut+=mate.weight;
      }
      if(played===(mate.state==='in'))same+=mate.weight;
    }
    return {row,seen:seen/totalWeight,same:same/totalWeight,absent:absentOut/outWeight,outCoverage:seenOut/outWeight};
  });
  const healthy=scored.filter(g=>g.outCoverage===1&&g.absent===0).map(({row})=>({row,w:1,absent:0}));
  const exact=scored.filter(g=>g.same===1).map(({row})=>({row,w:1}));
  const comparable=scored.filter(g=>g.outCoverage>=.8&&g.absent>=.5&&g.seen>=.65&&g.same>=.5)
    .map(({row,same,absent})=>({row,w:same**2,absent}));
  const sample=exact.length>=4?exact:comparable;
  const used=new Set(sample.map(({row})=>row.id));
  const reference=healthy.length>=5?healthy:scored.filter(g=>!used.has(g.row.id)&&g.outCoverage>=.8&&g.seen>=.65&&g.absent<.65)
    .map(({row,seen,absent})=>({row,w:seen**2,absent}));
  const evidence={...fallback,exact:exact.length,comparable:comparable.length,reference:reference.length};
  const n=effective(sample);
  if(reference.length<5||effective(reference)<4||sample.length<3||n<2.5)return evidence;
  const absence=(group,exactGroup=false)=>exactGroup?1:group.reduce((n,g)=>n+g.w*g.absent,0)/mean(group,()=>1);
  if(absence(sample,sample===exact)-absence(reference)<.2)return evidence;
  const reg=distribution(reference), altered=distribution(sample);
  const shift=altered.minutes*altered.rate-reg.minutes*reg.rate;
  const from=decided(reference,leg,0), to=decided(reference,leg,shift);
  if(from==null||to==null)return evidence;
  const support=Math.min(n,effective(reference));
  const credit=support/(support+12)*(sample===exact&&reference===healthy?1:.5);
  // Credit transfers weight from the original single-teammate estimate to the joint scenario.
  const adjustment=clamp((current-base)*(1-credit)+(to-from)*credit,-.05,.05);
  const joint=clamp(base+adjustment,0,1);
  return {...evidence,joint,adjustment:joint-base,method:sample===exact?'exact':'comparable',effective:n,
    baselineMinutes:reg.minutes,baselinePerMinute:reg.rate,
    minutes:reg.minutes+credit*(altered.minutes-reg.minutes),perMinute:reg.rate+credit*(altered.rate-reg.rate),
    sample:sample.map(({row})=>row.id),referenceGames:reference.map(({row})=>row.id),
    referenceMethod:reference===healthy?'healthy':'less depleted'};
}
