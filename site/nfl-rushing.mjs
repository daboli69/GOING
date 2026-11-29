import {mean} from './math.mjs';

export const rushingProp=stat=>stat==='Rushing'||stat==='Rush Attempts';

export function neutralEarlyDowns(games){
  const counts=games.slice(-8).map(plays=>plays.filter(p=>['run','pass'].includes(p[1])&&
    (p[24]===1||p[24]===2)&&Number.isFinite(p[27])&&p[27]>=.35&&p[27]<=.65).length);
  return counts.length>=4?mean(counts):null;
}

export function rainCarryBudget(weather,neutralPlays,script,now){
  const captured=Date.parse(weather?.checked);
  if(!['open','outdoors','outdoor'].includes(weather?.roof)||!(weather.temp>32)||!(weather.rain>=.1)||
    !Number.isFinite(weather.rainChance)||!Number.isFinite(neutralPlays)||!Number.isFinite(script)||
    !(captured<=now&&now-captured<2*3600000))return 0;
  // A bounded scenario based on the observed difference in neutral early-down dropback rate.
  // https://4downlabs.com/research/how-rain-changes-nfl-playcalling
  const forecastWeight=Math.max(0,Math.min(weather.rainChance,100))/100;
  const neutralWeight=Math.max(0,1-Math.abs(script)/14);
  return neutralPlays*.016*forecastWeight*neutralWeight;
}

export function rainRushingProjection(stat,baseline,carryBudget,share,efficiency,localWeight=1){
  if(!rushingProp(stat)||!Number.isFinite(baseline)||!(carryBudget>0)||!(share>0&&share<=1))return {value:baseline};
  const extra=carryBudget*share*localWeight;
  const value=stat==='Rush Attempts'?extra:Number.isFinite(efficiency)?extra*efficiency:0;
  return value>0?{value:baseline+value,baseline,extraCarries:extra,adjustment:value}: {value:baseline};
}
