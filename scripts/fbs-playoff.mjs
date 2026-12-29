import {cfpBrackets} from './cfp-brackets.mjs';
import {fbsPlayoffModel} from './fbs-playoff-model.mjs';
import {phi} from './fbs-ensemble-core.mjs';
import {headline,MODEL_SD} from '../site/fbs-bowls.mjs';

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

export function projectPlayoff(bracket,events,predict,pathTeam=null){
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
      const scenario=Boolean(!winner&&evidence&&rounds.length<2&&projected.includes(pathTeam));
      const pick=winner??(scenario?pathTeam:evidence?projected[evidence.pHome===.5?
        Number(seedById.get(projected[1])<seedById.get(projected[0])):Number(evidence.pHome>.5)]:null);
      const state=winner?known(winner):{possible,probabilities:propagate(a,h,forecast),pick};
      slots.set(spec.key,{...state,all});
      return {key:spec.key,bowl:spec.bowl,start:event?.start??null,teams:projected,pick,evidence,scenario,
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

export function projectPlayoffViews(bracket,events,predict){
  const board=projectPlayoff(bracket,events,predict);
  const byes=board.teams.filter(t=>t.seed<=4),first=board.teams.filter(t=>t.seed>4);
  // Each quarterfinal has one bye slot and one first-round slot in this bracket.
  // Convolve their four independent paths to count first-round semifinalists.
  const counts=byes.length===4&&byes.every(t=>Number.isFinite(t.advance[1]))?byes.reduce((mass,t)=>{
    const bye=Math.min(1,Math.max(0,t.advance[1]));
    return Array.from({length:mass.length+1},(_,i)=>(mass[i]??0)*bye+(mass[i-1]??0)*(1-bye));
  },[1]):null;
  const title=first.every(t=>Number.isFinite(t.advance.at(-1)))?first.reduce((p,t)=>p+t.advance.at(-1),0):null;
  const ranked=first.filter(t=>Number.isFinite(t.advance[1])).sort((a,b)=>b.advance[1]-a.advance[1]||a.seed-b.seed);
  const contender=ranked.length===first.length&&ranked[0]?.advance[1]>0?ranked[0]:null;
  const allByePicks=board.rounds[1].games.every(g=>byes.some(t=>t.id===g.pick));
  let firstRoundRun=null;
  if(contender&&allByePicks){
    const path=projectPlayoff(bracket,events,predict,contender.id);
    if(path.rounds[1].games.some(g=>g.scenario&&g.pick===contender.id)){
      firstRoundRun={team:contender.id,rounds:path.rounds,champion:path.champion};
    }
  }
  return {...board,firstRoundRun,outlook:{counts,title,contender:contender?.id??null}};
}

// GOING FBS v2 for a bracket game: the published forecast when the two teams are set (missing players and the line counted),
// otherwise the model's neutral-field margin between them. The older matchup model fills in when v2 has neither.
export function withV2(predict,v2,ensemble){
  const games=new Map((ensemble?.games||[]).map(g=>[g.id,g]));
  return game=>{
    const base=predict(game);if(!base)return base;
    const {away:{id:a},home:{id:h}}=game,g=games.get(game.id),same=g&&g.a.id===a&&g.h.id===h,flip=g&&g.a.id===h&&g.h.id===a,f=same||flip?headline(g):null;
    let margin=f?(flip?-f.margin:f.margin):null,pHome=f?(flip?1-f.wpH:f.wpH):null;
    if(margin==null&&game.neutral){margin=v2?.pairs?.[a+'|'+h]??(v2?.pairs?.[h+'|'+a]!=null?-v2.pairs[h+'|'+a]:null);if(margin!=null)pHome=phi(margin/MODEL_SD);}
    return margin==null?base:{...base,pHome,margin,method:f&&f===g.best?'best':'v2',drivers:[]};
  };
}
export function makeFbsPlayoff(season,finals,form,events,updated,v2,ensemble){
  const bracket=cfpBrackets[season];
  if(!bracket)return null;
  const model=fbsPlayoffModel(finals,form,season,Date.parse(updated));
  return {...projectPlayoffViews(bracket,events,withV2(model.predict,v2,ensemble)),source:bracket.source,schedule:bracket.schedule,
    season,updated,version:v2?.pairs?'fbs-v2':model.version,validation:v2?.pairs?null:model.validation};
}
