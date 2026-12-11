// GOING LONG model accuracy: each ensemble member and the combined champion graded on the same finished games.
// Forecasts come from the published feed (frozen pregame stage) and, once games roll out of the feed, from the
// GOING tracker's pregame captures. Only games where every model has a pregame forecast are counted.

export const nflModels=[
  ['champion','Champion (combined)'],['logreg','Logistic regression'],['xgboost','XGBoost'],['random_forest','Random forest'],
  ['mlp','Neural network (MLP)'],['single_layer','Single-layer network'],['decision_tree','Decision tree']
];
const keys=nflModels.map(([key])=>key);
const label=new Map(nflModels);
const valid=p=>Number.isFinite(p)&&p>0&&p<1;
const easternDate=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
const before=(at,start)=>Number.isFinite(Date.parse(at))&&Date.parse(at)<Date.parse(start);

function feedGames(feed){
  const games=new Map();
  for(const g of feed?.games||[]){
    const fc=g?.forecast, score=g?.final_score;
    if(g?.status!=='final'||!fc?.champion||!score||!Number.isFinite(score.home)||!Number.isFinite(score.away)||score.home===score.away)continue;
    if(!before(fc.archived_at,g.kickoff_utc))continue;
    const forecasts=new Map([['champion',fc.champion.p_home],...(fc.models||[]).map(m=>[m?.key,m?.p_home])]);
    if(!keys.every(key=>valid(forecasts.get(key))))continue;
    const market=g.market?.at_forecast?.p_home_novig;
    games.set(String(g.game_id),{start:Date.parse(g.kickoff_utc),date:easternDate(g.kickoff_utc),homeWon:score.home>score.away,
      forecasts,market:valid(market)?market:null});
  }
  return games;
}

function trackerGames(picks){
  const games=new Map();
  for(const p of picks){
    if(p?.sport!=='nfl'||p.kind!=='model'||p.market!=='Winner'||!keys.includes(p.id)||!['won','lost'].includes(p.result)||
      !before(p.at,p.start)||!p.game||!p.a||!p.h||p.a===p.h||![p.a,p.h].includes(p.side))continue;
    const tool=p.id==='champion'?'nfl-model':'nfl-model:'+label.get(p.id);
    const prob=p.tools?.[tool]?.prob;
    if(!valid(prob))continue;
    const id=String(p.game), homeWon=(p.side===p.h)===(p.result==='won');
    const game=games.get(id)||{start:Date.parse(p.start),date:p.date,homeWon,forecasts:new Map(),market:null};
    if(game.homeWon!==homeWon)game.conflict=true;
    game.forecasts.set(p.id,p.side===p.h?prob:1-prob);
    games.set(id,game);
  }
  return games;
}

const logLoss=(p,won)=>-Math.log(Math.min(1-1e-6,Math.max(1e-6,won?p:1-p)));

function record(games){
  const n=games.length;
  const champion=games.map(g=>logLoss(g.forecasts.get('champion'),g.homeWon));
  const rows=nflModels.map(([key,name])=>{
    let won=0,ll=0,brier=0;
    const diffs=[];
    games.forEach((g,i)=>{
      const p=g.forecasts.get(key), loss=logLoss(p,g.homeWon);
      won+=(p>=.5)===g.homeWon;ll+=loss;brier+=(p-g.homeWon)**2;diffs.push(loss-champion[i]);
    });
    const mean=n?diffs.reduce((a,b)=>a+b,0)/n:0;
    const sd=n>1?Math.sqrt(diffs.reduce((a,d)=>a+(d-mean)**2,0)/(n-1)):0;
    const se=n>1?sd/Math.sqrt(n):null;
    return {key,name,combined:key==='champion',won,lost:n-won,accuracy:n?won/n:null,logLoss:n?ll/n:null,brier:n?brier/n:null,
      vsChampion:key==='champion'||!se?null:{diff:mean,se,clear:Math.abs(mean)>1.96*se}};
  }).sort((a,b)=>a.logLoss-b.logLoss||b.won-a.won||a.name.localeCompare(b.name));
  const priced=games.filter(g=>g.market!=null);
  const market=priced.length?{games:priced.length,won:priced.filter(g=>(g.market>=.5)===g.homeWon).length,
    logLoss:priced.reduce((a,g)=>a+logLoss(g.market,g.homeWon),0)/priced.length,
    championLogLoss:priced.reduce((a,g)=>a+logLoss(g.forecasts.get('champion'),g.homeWon),0)/priced.length}:null;
  return {games:n,from:games[0]?.date??null,through:games.at(-1)?.date??null,rows,market};
}

export function nflModelAccuracy(feed,picks=[]){
  const games=trackerGames(picks);
  for(const [id,g] of [...games])if(g.conflict||!keys.every(key=>valid(g.forecasts.get(key))))games.delete(id);
  // The feed's frozen pregame forecast and its market price take precedence for games it still holds.
  for(const [id,g] of feedGames(feed))games.set(id,g);
  const sorted=[...games].sort(([a,x],[b,y])=>x.start-y.start||a.localeCompare(b)).map(([,g])=>g);
  return {updated:new Date().toISOString(),all:record(sorted),recent:record(sorted.slice(-32))};
}
