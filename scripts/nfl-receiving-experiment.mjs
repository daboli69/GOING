import {kickoff,nflName,nflTeamCode} from '../site/nfl-availability.mjs';
import {clamp} from '../site/parlay-core.mjs';
import {outcome} from '../site/track-core.mjs';

export const protocol={trainThrough:'2026-11-23',fitAsOf:'2026-11-25T17:00:00Z',testFrom:'2026-11-25',
  testThrough:'2026-11-29',archiveLagHours:36,minimumHoldoutWeeks:4,featureWindow:3,ridge:8,maxCoefficient:.25};
export const features=['targets','air'];
const team=nflTeamCode;
const roles=new Set(['WR','TE','RB']);
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
const hour=3600000;
const probability=p=>clamp(p,.005,.995);
const logit=p=>Math.log(p/(1-p));
const sigmoid=x=>1/(1+Math.exp(-x));

export function frozenReceiving(rows,schedule){
  const selected=new Map(), games=new Map(schedule.map(g=>[g.id,g]));
  const qualified=leg=>leg.decision==='Eligible'||leg.decision==='Selected';
  for(const l of rows){
    const quote=Date.parse(l.capturedAt), seen=Date.parse(l.observedAt), tip=Date.parse(l.tip), game=games.get(l.game);
    if(l.stat!=='Receiving'||!roles.has(l.pos)||l.alternate!==false||!l.player||!l.provider||!Number.isFinite(l.line)||l.line<0||
      !['Over','Under'].includes(l.side)||!Number.isFinite(l.chance)||l.chance<0||l.chance>1||
      !(quote<=seen&&seen<tip&&seen-quote<=2*hour)||!game||l.date!==game.date||
      Date.parse(kickoff(game.date,game.time))!==tip||![game.a,game.h].map(team).includes(team(l.team)))continue;
    const key=l.game+'|'+l.player, old=selected.get(key);
    // The newest pregame read wins. At one observation, preserve the recommended side if there is one.
    if(!old||seen>Date.parse(old.observedAt)||seen===Date.parse(old.observedAt)&&
      (quote>Date.parse(old.capturedAt)||quote===Date.parse(old.capturedAt)&&
        (Number(qualified(l))-Number(qualified(old))||Number(l.side==='Over')-Number(old.side==='Over')||
          String(old.k).localeCompare(String(l.k)))>0)){
      selected.set(key,{...l,week:game.week});
    }
  }
  return [...selected.values()].sort((a,b)=>a.tip.localeCompare(b.tip)||String(a.k).localeCompare(String(b.k)));
}

export function receivingHistory(schedule,archive,extra){
  const data=[];
  for(const g of schedule){
    const tip=Date.parse(kickoff(g.date,g.time)), plays=archive.events?.[g.id];
    if(g.sa==null||g.sh==null||!Number.isFinite(tip)||!plays?.length)continue;
    for(const code of [g.a,g.h]){
      const stats=new Map(), snaps=new Map(), club=team(code);
      let denominator=0;
      for(const [player,,offense] of extra.snaps?.[g.id]?.[code]||[]){
        const name=nflName(player);
        snaps.set(name,snaps.has(name)?null:Number.isFinite(offense)&&offense>0);
      }
      for(const play of plays){
        if(team(play[0])!==club||play[1]!=='pass'||play[28]||!play[11])continue;
        denominator++;
        const player=String(play[11]), role=stats.get(player)||{targets:0,air:0,known:0};
        role.targets++;
        if(Number.isFinite(play[13])){role.air+=play[13];role.known++;}
        stats.set(player,role);
      }
      if(denominator)data.push({id:g.id,tip,club,denominator,stats,snaps});
    }
  }
  return data.sort((a,b)=>a.tip-b.tip||a.id.localeCompare(b.id));
}

export function pregameReceiving(leg,history){
  const cutoff=Date.parse(leg.observedAt)-protocol.archiveLagHours*hour, id=String(leg.player), name=nflName(leg.name);
  const season=leg.game.slice(0,4), club=team(leg.team);
  const completed=history.filter(g=>g.tip<=cutoff&&g.id.startsWith(season+'_')&&g.id!==leg.game);
  const lastOther=completed.findLast(g=>g.club!==club&&g.stats.has(id))?.tip??-Infinity;
  const appearances=completed.filter(g=>g.club===club&&g.tip>lastOther&&(g.stats.has(id)||g.snaps.get(name)===true));
  const n=protocol.featureWindow, recent=appearances.slice(-n), earlier=appearances.slice(0,-n);
  if(recent.length<n||earlier.length<n)return null;
  const rate=group=>{
    const target=sum(group,g=>g.stats.get(id)?.targets||0), known=sum(group,g=>g.stats.get(id)?.known||0);
    return {share:target/sum(group,g=>g.denominator),air:known===target?sum(group,g=>g.stats.get(id)?.air||0)/group.length:null};
  };
  const a=rate(recent), b=rate(earlier);
  if(a.air===null||b.air===null)return null;
  const direction=leg.side==='Over'?1:-1;
  return {recent:a,earlier:b,recentGames:recent.map(g=>g.id),earlierGames:earlier.map(g=>g.id),
    targets:direction*clamp((a.share-b.share)/.05,-2.5,2.5),air:direction*clamp((a.air-b.air)/20,-2.5,2.5)};
}

export function fitReceiving(rows,feature){
  const slope=beta=>protocol.ridge*beta+sum(rows,r=>{
    const x=r.signals[feature];
    return x*(sigmoid(logit(probability(r.chance))+beta*x)-Number(r.result==='won'));
  });
  if(slope(0)>=0)return 0;
  let lo=0,hi=protocol.maxCoefficient;
  for(let i=0;i<40;i++){
    const mid=(lo+hi)/2;
    if(slope(mid)>0)hi=mid;
    else lo=mid;
  }
  return (lo+hi)/2;
}

export function predictReceiving(leg,beta){
  const base=leg.chance;
  return {base,...Object.fromEntries(features.map(f=>{
    const change=beta[f]*leg.signals[f];
    return [f,change?sigmoid(logit(probability(base))+change):base];
  }))};
}

export function verifiedReceivingResult(leg){
  return ['won','lost'].includes(leg.result)&&Number.isFinite(leg.value)&&
    /^(ESPN final box score(?: · played with no recorded receiving)?|nflverse play-by-play)$/.test(leg.resultSource||'')&&
    Date.parse(leg.graded)>=Date.parse(leg.tip)&&outcome(leg.value,leg.line,leg.side)===leg.result;
}

export function contextFlags(leg){
  const ctx=leg.context||{}, qb=ctx.quarterback;
  const quarterback=!!(qb?.changed||ctx.qbOut);
  const exclude=new Set([ctx.qbOut,...(Array.isArray(qb?.out)?qb.out:[])].filter(Boolean).map(nflName));
  const names=[...(ctx.workload?.absences||[]),...(ctx.absences||[]).map(a=>a.name)].filter(Boolean);
  return {quarterback,teammate:names.some(name=>!exclude.has(nflName(name)))};
}
