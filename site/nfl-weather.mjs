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

// The game-total play for a forecast, from the published study and GOING's own check (research/nfl-weather).
// Only the rain-forecast Under has passed GOING's test; the others are leans from the published study.
export const TOTAL_PLAYS={
  rain:{side:'Under',strength:'Play',label:'Rain likely (50%+)',
    evidence:'Rain-forecast games went Under 58.2% in GOING’s backtest (209-150-4, 2010 to 2026) and 59.7% in the published study (281-190-7 since 2001, +15.7% ROI, profitable in 20 of 26 seasons). Totals have moved about 2.4 points too little for rain.'},
  wind20:{side:'Under',strength:'Lean',label:'Wind 20+ mph',
    evidence:'The published study’s 20+ mph games went Under 59.1% (119 games, +13.7% ROI). GOING’s forecast-wind games finished 1.2 points under the total, too few to be sure.'},
  cold20:{side:'Under',strength:'Lean',label:'20°F or colder',
    evidence:'In the published study, dry games at 20°F or colder went Under 60.4% (54 games): scoring fell 5.9 points while totals came down 2.4. GOING’s 62 forecast-cold games finished 1.6 under, too few to be sure.'},
  snow:{side:'Over',strength:'Lean',label:'Snow',
    evidence:'Snow does not cut scoring overall (runs get easier), but totals drop about 2 points for it. Snow-game Unders went 44.0% in the published study (130 games, −14.5% ROI); GOING’s snow games finished 0.2 over.'}
};
export function totalPlay(w){
  const r=totalResidual(w);
  if(!r)return null;
  const p=TOTAL_PLAYS[r.cond];
  return p?{...p,cond:r.cond,points:r.points}:null;
}
// Heavier precipitation than the study's thresholds (6 mm of rain, half an inch of snow) in the forecast window.
export const heavyRain=w=>rainUnder(w)&&(w.rain??0)>=.24;
export const heavySnow=w=>weatherConditions(w).includes('snow')&&(w.snow??0)>=.5;
