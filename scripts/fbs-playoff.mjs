import {cfpBrackets} from './cfp-brackets.mjs';
import {fbsPlayoffModel} from './fbs-playoff-model.mjs';

const known=id=>({possible:new Set([id]),probabilities:new Map([[id,1]]),pick:id});
const pool=(a,b)=>new Set([...a,...b]);
const sum=(map,id,p)=>map.set(id,(map.get(id)??0)+p);
function propagate(a,h,predict){
  if(!a.probabilities||!h.probabilities)return null;
  const advanced=new Map();
  for(const [away,pAway] of a.probabilities)for(const [home,pHome] of h.probabilities){
    const p=predict(away,home)?.pHome;
    if(!Number.isFinite(p)||p<0||p>1)return null;
    sum(advanced,away,pAway*pHome*(1-p));
    sum(advanced,home,pAway*pHome*p);
  }
  return advanced;
}

export function projectPlayoff(bracket,events,predict){
  const seeds=new Map(bracket.teams.map(t=>[t.seed,t.id]));
  const seedById=new Map(bracket.teams.map(t=>[t.id,t.seed]));
  const slate=new Map(events.map(g=>[g.id,g]));
  const slots=new Map(), rounds=[];
  const get=source=>typeof source==='number'?{...known(seeds.get(source)),all:new Set([seeds.get(source)])}:slots.get(source);
  for(const round of bracket.rounds){
    const games=round.games.map(spec=>{
      const event=slate.get(spec.id),[a,h]=spec.sources.map(get);
      const possible=pool(a.possible,h.possible),all=pool(a.all,h.all);
      const actual=[event?.away?.id,event?.home?.id];
      const neutral=Boolean(spec.bowl);
      const match=(a.possible.has(actual[0])&&h.possible.has(actual[1]))||
        (neutral&&a.possible.has(actual[1])&&h.possible.has(actual[0]));
      const scores=[event?.aScore,event?.hScore];
      const final=match&&event.status==='final'&&scores.every(Number.isFinite)&&scores[0]!==scores[1];
      const forecast=(away,home)=>predict({id:spec.id,start:event?.start,away:{id:away},home:{id:home},neutral});
      const projected=match?actual:[a.pick,h.pick];
      const evidence=!final&&projected.every(Boolean)?forecast(...projected):null;
      const winner=final?actual[Number(scores[1]>scores[0])]:null;
      const pick=winner??(evidence?projected[evidence.pHome===.5?
        Number(seedById.get(projected[1])<seedById.get(projected[0])):Number(evidence.pHome>.5)]:null);
      const state=winner?known(winner):{possible,probabilities:propagate(a,h,forecast),pick};
      slots.set(spec.key,{...state,all});
      return {key:spec.key,bowl:spec.bowl,start:event?.start??null,teams:projected,pick,evidence,
        result:final?scores:null,confirmed:match||spec.sources.every(Number.isInteger),live:match&&event.status==='live',neutral,
        sources:spec.sources.map(src=>typeof src==='number'?null:src)};
    });
    rounds.push({name:round.name,games});
  }
  const teams=bracket.teams.map(team=>({...team,advance:rounds.map((round,i)=>{
    const slot=round.games.map(g=>slots.get(g.key)).find(g=>g.all.has(team.id));
    if(!slot)return i===0?1:null;
    if(!slot.possible.has(team.id))return 0;
    return slot.probabilities?.get(team.id)??null;
  })}));
  return {rounds,teams,champion:rounds.at(-1)?.games[0]?.pick??null};
}

export function makeFbsPlayoff(season,finals,form,events,updated){
  const bracket=cfpBrackets[season];
  if(!bracket)return null;
  const model=fbsPlayoffModel(finals,form,season,Date.parse(updated));
  return {...projectPlayoff(bracket,events,model.predict),source:bracket.source,schedule:bracket.schedule,
    season,updated,version:model.version,validation:model.validation};
}
