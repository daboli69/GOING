// NFL weather conditions and their effects (research/nfl-weather). Forecast fields come from scripts/weather.mjs.
// Effects combine GOING's own estimates with a published study (BLEND.md); conditions never stack (the largest one is
// used), and a retractable roof gets no outdoor effect because the roof call is made on game day.
import {WEATHER_EFFECTS,EFFECT_SOURCE,TOTAL_RESIDUALS} from './nfl-weather-effects.mjs';

export const CONDITION_LABEL={rain:'Rain likely',wind15:'Wind 15–19 mph',wind20:'Wind 20+ mph',cold20:'20°F or colder',snow:'Snow',dome:'Indoors'};
export const CONDITIONS=['rain','wind15','wind20','cold20','snow','dome'];

export function weatherConditions(w){
  if(!w)return [];
  if(w.roof==='dome')return ['dome'];
  if(w.roof==='retractable')return [];
  const pop=w.maxRainChance??w.rainChance, low=w.low??w.temp, wind=w.windAvg??w.wind, snow=(w.snow??0)>0;
  const out=[];
  if(snow)out.push('snow');
  if(!snow&&pop>=50&&low!=null&&low>34)out.push('rain');
  if(wind>=20)out.push('wind20');else if(wind>=15)out.push('wind15');
  if(!snow&&low!=null&&low<=20)out.push('cold20');
  return out;
}

const STAT={Passing:'passing_yards',Receiving:'receiving_yards',Receptions:'receptions',Rushing:'rushing_yards',
  'Anytime TD':'tds','Passing TDs':'passing_tds',Fantasy:'fantasy_points_ppr'};
export const statKey=m=>STAT[m]??m;

// The tested effect for one player stat, or null when no tested effect applies.
export function weatherEffect(w,pos,market){
  const stat=statKey(market), p=pos==='FB'?'RB':pos;
  let best=null;
  for(const c of weatherConditions(w)){
    const e=WEATHER_EFFECTS[c+'|'+p+'|'+stat];
    if(e!=null&&(!best||Math.abs(e)>Math.abs(best.effect)))best={cond:c,effect:e};
  }
  return best?{...best,mult:1+best.effect,label:CONDITION_LABEL[best.cond],source:EFFECT_SOURCE[best.cond+'|'+p+'|'+stat]}:null;
}

// The rain-forecast Under angle (W1): outdoors, a 50%+ chance of rain in the game window, no snow, above 34°F.
export const rainUnder=w=>weatherConditions(w).includes('rain');
// What the betting total has left out in games with this forecast (blended), for the largest applicable condition.
export function totalResidual(w){
  let best=null;
  for(const c of weatherConditions(w)){
    const x=TOTAL_RESIDUALS[c];
    if(x!=null&&(!best||Math.abs(x)>Math.abs(best.points)))best={cond:c,points:x,label:CONDITION_LABEL[c]};
  }
  return best;
}
// Points to move each team's implied total: half the game residual.
export const teamTotalShift=w=>(totalResidual(w)?.points??0)/2;

export function weatherText(w){
  if(!w)return 'No forecast';
  if(w.roof==='dome')return 'Indoors';
  const pop=w.maxRainChance??w.rainChance, wind=w.windAvg??w.wind;
  return [w.temp!=null?w.temp+'°F':'',wind!=null?wind+' mph wind':'',pop!=null?pop+'% rain':'',(w.snow??0)>0?w.snow+' in snow':'',
    w.roof==='retractable'?'retractable roof':''].filter(Boolean).join(' · ');
}
