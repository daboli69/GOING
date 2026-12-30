// Walk-forward calibration and a sportsbook comparison for the NBA six-model forecast.
// The audit found the raw forecast overconfident (75%+ calls won 71%) and behind the closing moneyline.
const clip=p=>Math.min(.999,Math.max(.001,p));
const logit=p=>Math.log(clip(p)/(1-clip(p)));
const sigmoid=z=>1/(1+Math.exp(-z));
export const logLoss=(p,y)=>-(y?Math.log(clip(p)):Math.log(1-clip(p)));
export const minNbaCalibrationGames=60;

// Platt scaling with a light ridge pull toward the identity (a=0, b=1).
export function plattFit(rows,ridge=1){
  let a=0,b=1;
  for(let i=0;i<50;i++){
    let ga=ridge*a,gb=ridge*(b-1),haa=ridge,hab=0,hbb=ridge;
    for(const [x,y] of rows){const p=sigmoid(a+b*x),w=p*(1-p);ga+=p-y;gb+=(p-y)*x;haa+=w;hab+=w*x;hbb+=w*x*x;}
    const det=haa*hbb-hab*hab;
    a-=(hbb*ga-hab*gb)/det;b-=(haa*gb-hab*ga)/det;
  }
  return {a,b};
}
export const applyPlatt=(p,fit)=>fit&&Number.isFinite(p)?sigmoid(fit.a+fit.b*logit(p)):p;
export const americanProb=v=>{const n=Number(v);return !Number.isFinite(n)||Math.abs(n)<100?null:n<0?-n/(-n+100):100/(n+100);};
export function noVigHome(row){
  const h=americanProb(row?.hml),a=americanProb(row?.aml);
  return h&&a?h/(h+a):null;
}

// Completed games with a pregame forecast: the season export plus the persisted closing-line archive.
export function nbaGradedGames(feed,archive){
  const games=new Map();
  for(const row of archive?.games||[])if(row?.gid!=null)games.set(String(row.gid),{...row,gid:String(row.gid)});
  for(const g of Object.values(feed?.days||{}).flat()){
    if(!g?.completed||!Number.isFinite(g.p_home)||!Number.isFinite(g.home_score)||!Number.isFinite(g.away_score)||g.home_score===g.away_score)continue;
    const id=String(g.gid),old=games.get(id)||{};
    games.set(id,{...old,gid:id,iso:g.tipoff_utc,date:(g.tipoff_utc||'').slice(0,10),a:g.away,h:g.home,p:g.p_home,homeWon:g.home_score>g.away_score});
  }
  return [...games.values()].filter(g=>g.iso&&Number.isFinite(g.p)&&typeof g.homeWon==='boolean').sort((a,b)=>a.iso.localeCompare(b.iso)||a.gid.localeCompare(b.gid));
}

// Eastern date: a UTC date would put a late West Coast game on the next day and let the same night train its own test.
const eastern=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'});
const day=g=>eastern.format(new Date(g.iso));
export function nbaCalibrationReport(feed,archive){
  const games=nbaGradedGames(feed,archive);
  const fit=games.length>=minNbaCalibrationGames?plattFit(games.map(g=>[logit(g.p),Number(g.homeWon)])):null;
  // Walk-forward: each game is scored with a fit that saw only games from earlier days.
  let n=0,raw=0,cal=0;
  const m={games:0,modelHits:0,marketHits:0,modelLoss:0,calLoss:0,marketLoss:0};
  let start=0;
  for(let i=0;i<games.length;i++){
    while(start<i&&day(games[start])<day(games[i]))start++;
    const past=games.slice(0,start);
    if(past.length<minNbaCalibrationGames)continue;
    const f=plattFit(past.map(g=>[logit(g.p),Number(g.homeWon)]));
    const g=games[i],y=Number(g.homeWon),pc=applyPlatt(g.p,f);
    n++;raw+=logLoss(g.p,y);cal+=logLoss(pc,y);
    const pm=noVigHome(g);
    if(pm!=null){
      m.games++;m.modelLoss+=logLoss(g.p,y);m.calLoss+=logLoss(pc,y);m.marketLoss+=logLoss(pm,y);
      m.modelHits+=Number((g.p>=.5)===g.homeWon);m.marketHits+=Number((pm>=.5)===g.homeWon);
    }
  }
  // Every game with a closing line, for the plain head-to-head accuracy.
  const all={games:0,modelHits:0,marketHits:0,modelLoss:0,marketLoss:0};
  for(const g of games){
    const pm=noVigHome(g);if(pm==null)continue;const y=Number(g.homeWon);
    all.games++;all.modelHits+=Number((g.p>=.5)===g.homeWon);all.marketHits+=Number((pm>=.5)===g.homeWon);
    all.modelLoss+=logLoss(g.p,y);all.marketLoss+=logLoss(pm,y);
  }
  const avg=(x,k)=>k?x/k:null;
  return {games:games.length,through:games.at(-1)?.date??null,fit,
    walkForward:{games:n,raw:avg(raw,n),calibrated:avg(cal,n),
      withMarket:{games:m.games,raw:avg(m.modelLoss,m.games),calibrated:avg(m.calLoss,m.games),market:avg(m.marketLoss,m.games)}},
    market:{games:all.games,modelAccuracy:avg(all.modelHits,all.games),marketAccuracy:avg(all.marketHits,all.games),
      modelLogLoss:avg(all.modelLoss,all.games),marketLogLoss:avg(all.marketLoss,all.games)}};
}
