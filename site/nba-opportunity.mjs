// GOING UP opportunity projections (model C1-D). The state file (data/models/nba-opportunity.json, schema
// going.nba.opportunity-state/1) holds each player's projected minutes, per-minute rates and shrunk make rates,
// built from box scores before today's games by scripts/nba-opportunity-state.py.
// Validation: research/nba-opportunity/RESULTS.md. Better than season and last-10 averages at predicting points,
// rebounds, assists and threes (tested on 2026 and 2027 games); NOT better than DraftKings' no-vig price, so these
// numbers are an independent projection, never a betting edge. All probabilities are 0..1 and assume the player plays.

export const opportunityStats=['pts','reb','ast','tpm'];
export const opportunityMarkets={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'tpm'};

// Stat means from minutes and rates. scenario.minutes replaces the projected minutes (Decision Lab).
export function opportunityMeans(player,scenario={}){
  if(!player?.perMinute||!player?.makes)return null;
  const minutes=Number.isFinite(scenario.minutes)?Math.max(0,scenario.minutes):player.minutes;
  const r=player.perMinute,k=player.makes;
  return {minutes,
    pts:minutes*(2*r.p2a*k.p2+3*r.p3a*k.p3+r.fta*k.ft),
    reb:minutes*(r.oreb+r.dreb),
    ast:minutes*r.ast,
    tpm:minutes*r.p3a*k.p3};
}

export function nbSize(stat,mean,params){
  const c=params?.nbSizeByMean?.[stat];
  return c?Math.exp(c.c0+c.c1*Math.log(Math.max(mean,.05))):null;
}

// Negative binomial probabilities 0..upto, by recurrence (stable for the means seen in the NBA).
export function nbPmf(mean,size,upto){
  const q=mean/(size+mean),out=[Math.exp(size*Math.log(size/(size+mean)))];
  for(let y=0;y<upto;y++)out.push(out[y]*(y+size)/(y+1)*q);
  return out;
}

// Over, Under and Push for one line. Half-point lines have no push; whole lines push at exactly the line.
export function lineProbabilities(stat,mean,line,params){
  const size=nbSize(stat,mean,params);
  if(!Number.isFinite(mean)||!Number.isFinite(line)||!size||line<0)return null;
  const whole=Number.isInteger(line), top=Math.floor(line);
  const pmf=nbPmf(mean,size,top);
  const atOrBelow=pmf.reduce((s,p)=>s+p,0);
  const push=whole?pmf[top]:0;
  const under=whole?atOrBelow-push:atOrBelow;
  return {over:Math.max(0,1-atOrBelow),under,push,mean,size};
}

// Smallest count whose cumulative probability reaches q, for each q.
export function quantiles(stat,mean,params,qs=[.1,.25,.5,.75,.9]){
  const size=nbSize(stat,mean,params);if(!size)return null;
  const pmf=nbPmf(mean,size,Math.ceil(mean*6+30));
  let cum=0,y=0;const out={};
  for(const q of [...qs].sort((a,b)=>a-b)){
    while(cum+pmf[y]<q&&y<pmf.length-1){cum+=pmf[y];y++;}
    out[q]=y;
  }
  return out;
}

// Reality Check for points: recent production against what the same opportunities usually produce.
// Evidence (research/nba-opportunity/RESULTS.md): shooting above or below expectation over 3 to 5 games did not
// predict the next game beyond the projection in 2025 or 2026, so a short hot or cold stretch is reported as variance.
export function realityCheck(player,games=5){
  const recent=(player?.recent||[]).slice(-games);
  if(recent.length<games)return {available:false,reason:'fewer_recent_games',games:recent.length};
  const avg=key=>recent.reduce((s,g)=>s+g[key],0)/recent.length;
  const actual=avg('points'),expected=avg('pointsFromOpportunities');
  const minutes=avg('minutes'),projectedMinutes=avg('minutesProjected');
  return {available:true,games:recent.length,
    pointsActual:actual,pointsFromOpportunities:expected,shootingDifference:actual-expected,
    minutesActual:minutes,minutesProjectedBefore:projectedMinutes,minutesDifference:minutes-projectedMinutes,
    evidence:'short_shooting_stretch_not_predictive',
    note:'Points above or below what these shots usually produce over a few games have not carried into the next game.'};
}

// Decision Lab: the projection and line probability under a different minutes assumption. The frozen projection is
// returned unchanged as the baseline; scenarios are hypothetical and not causal estimates.
export function minutesScenario(player,stat,line,minutes,params){
  const base=opportunityMeans(player),alt=opportunityMeans(player,{minutes});
  if(!base||!alt)return null;
  const seen=(player.recent||[]).map(g=>g.minutes);
  const lo=seen.length?Math.min(...seen):null,hi=seen.length?Math.max(...seen):null;
  return {baseline:{minutes:base.minutes,mean:base[stat],line:lineProbabilities(stat,base[stat],line,params)},
    scenario:{minutes:alt.minutes,mean:alt[stat],line:lineProbabilities(stat,alt[stat],line,params)},
    withinRecentRange:lo!=null&&minutes>=lo&&minutes<=hi,recentMinutesRange:lo==null?null:[lo,hi]};
}
