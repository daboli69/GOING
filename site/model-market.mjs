// Model versus betting favorite on the same completed games, for the NFL feed and the home page.
import {logLoss} from './nba-calibration.mjs';

export function nflMarketRecord(feed){
  const r={games:0,modelHits:0,marketHits:0,modelLoss:0,marketLoss:0};
  for(const g of Object.values(feed?.games||{})){
    const home=g.final_score?.home,away=g.final_score?.away,p=g.forecast?.champion?.p_home,q=g.market?.at_forecast?.p_home_novig;
    if(g.status!=='final'||!Number.isFinite(home)||!Number.isFinite(away)||home===away||!Number.isFinite(p)||!Number.isFinite(q))continue;
    const y=home>away;
    r.games++;r.modelHits+=Number((p>=.5)===y);r.marketHits+=Number((q>=.5)===y);
    r.modelLoss+=logLoss(p,y);r.marketLoss+=logLoss(q,y);
  }
  const n=r.games;
  return {games:n,modelAccuracy:n?r.modelHits/n:null,marketAccuracy:n?r.marketHits/n:null,
    modelLogLoss:n?r.modelLoss/n:null,marketLogLoss:n?r.marketLoss/n:null};
}
