// GOING GOAL v2: NHL player model. Fitted on NHL game reports for 2022-23 through 2025-26; see README.
//
// A skater's expected goals and assists = expected ice time (even strength and power play, recent games weighted)
// x shrunk per-hour scoring rates, adjusted by both teams' scoring and shot rates through a Poisson regression.
// Each team's expected goals come from the same team rates; the skaters' expected goals are scaled to add up to
// it, so one game's props agree with each other. Saves = expected shots against x save rate, negative binomial.
// Shots on goal and hat tricks also use negative binomial curves, which allow more game-to-game spread than Poisson.
// Where Kalshi prices the same line, the shown chance blends the Kalshi midpoint with the model (weights fitted
// on 2026-27 games); elsewhere it is the model alone.
//
// State (built by scripts/nhl-model-data.mjs from NHL daily reports) holds decayed sums per skater, team and
// goalie plus rolling league levels. The same update code builds the seed and the live state.

export const nhlModelVersion='goal-v2';
export const nhlFit={
  decay:.99,carry:.6,toiWeight:.2,teamK:10,
  K:{g:3,a:3,pp:2},lg:3.07753,base:3.079,
  priors:{F:{ev_toi:12.84317,g:.87616,a:1.18978},D:{ev_toi:16.82456,g:.23223,a:.8358}},
  goal:[.41761,.41487,1.02471,.42706,.06984,-.72664,.10148,1.15086],
  assist:[.72621,.0603,.99409,.4106,.07333,-.0752,.07467,1.08967,.51328],
  team:[1.06063,.68988,.62497,.08371,.40725,.07011],
  saves:[-.03973,.78048,.73596,-.04222],svK:3000,nb:30,
  // Shots on goal: Poisson regression on ice time x shrunk shots per hour and both teams' shot rates; spread is negative binomial.
  sog:[.41435,.76939,1.08651,.04391,-.06167,.03307,.24771],sogPrior:{F:7.20717,D:4.24578},sogNb:20,
  hatNb:10,
  // Game winner: Elo (goal margin, overtime and shootout results count half, 40% regression between seasons).
  elo:{K:10,home:35,carry:.6,otWeight:.5},
  // Ensemble: logit(home win) = a + b*logit(Elo) + c*logit(GOING GOAL Poisson) + d*rest edge, fitted on 2022-23 to 2025-26.
  ensemble:[-.0371,.0983,1.0931,.3633],
  // logit(chance) = a + b*logit(Kalshi midpoint) + c*logit(model), fitted on 2026-27 games through Dec 8.
  blend:{goal:[-.012,.413,.551],goal2:[-.059,.561,.355],ast:[.092,.545,.508],pts:[.056,.638,.385],pts2:[.219,.512,.556],sv:[.039,1.131,.215],first:[.246,.383,.668]}
};

const keep=400;
export const emptyState=()=>({through:null,season:null,players:{},teams:{},goalies:{},league:{gf:[],sa:[],sv:[]},elo:{season:null,r:{}},last:{}});
const roll=(list,v)=>{list.push(v);if(list.length>keep)list.shift();};
const scale=(x,f,skip=[])=>{for(const k of Object.keys(x))if(typeof x[k]==='number'&&!skip.includes(k))x[k]*=f;};

// One day of NHL reports: skater summary, skater time on ice, goalie summary (stats API rows).
export function updateState(state,day,season){
  const {decay,carry,toiWeight}=nhlFit;
  const toi=new Map(day.toi.map(r=>[r.playerId+'|'+r.gameId,r]));
  const games=new Map();
  for(const r of [...day.sum].sort((a,b)=>a.gameId-b.gameId||a.playerId-b.playerId)){
    const t=toi.get(r.playerId+'|'+r.gameId)||{};
    const p=state.players[r.playerId]??={n:0,ev:0,pp:0,toi:0,g:0,a:0,ppg:0,ppp:0,sog:0,ewEv:null,ewPp:null};
    if(p.season&&p.season!==season)scale(p,carry,['ewEv','ewPp','season']);
    p.season=season;p.pos=r.positionCode;p.team=r.teamAbbrev;p.name=r.skaterFullName;
    const ev=(t.evTimeOnIce||0)/60,pp=(t.ppTimeOnIce||0)/60;
    p.sog??=0;for(const k of ['ev','pp','toi','g','a','ppg','ppp','sog'])p[k]*=decay;
    p.ev+=ev;p.pp+=pp;p.toi+=(r.timeOnIcePerGame||0)/60;p.g+=r.goals;p.a+=r.assists;p.ppg+=r.ppGoals;p.ppp+=r.ppPoints;p.sog+=r.shots||0;
    p.ewEv=p.n?(1-toiWeight)*p.ewEv+toiWeight*ev:ev;p.ewPp=p.n?(1-toiWeight)*p.ewPp+toiWeight*pp:pp;p.n+=1;
    const g=games.get(r.gameId)??new Map();games.set(r.gameId,g);
    const side=g.get(r.teamAbbrev)??{opp:r.opponentTeamAbbrev,gf:0,sf:0};g.set(r.teamAbbrev,side);
    side.gf+=r.goals;side.sf+=r.shots;
  }
  for(const g of games.values())for(const [abbr,side] of g){
    const opp=g.get(side.opp);if(!opp)continue;
    const t=state.teams[abbr]??={n:0,gf:0,ga:0,sf:0,sa:0};
    if(t.season&&t.season!==season)scale(t,carry,['season']);
    t.season=season;scale(t,decay,['season']);
    t.gf+=side.gf;t.ga+=opp.gf;t.sf+=side.sf;t.sa+=opp.sf;t.n+=1;
  }
  for(const g of games.values())for(const side of g.values())roll(state.league.gf,side.gf);
  updateElo(state,day,games,season);
  for(const r of [...day.goal].sort((a,b)=>a.gameId-b.gameId)){
    const x=state.goalies[r.playerId]??={n:0,sa:0,sv:0};
    scale(x,.995);x.sa+=r.shotsAgainst||0;x.sv+=r.saves||0;x.n+=1;x.name=r.goalieFullName;x.team=r.teamAbbrev;
    if(r.gamesStarted&&r.shotsAgainst>=10){roll(state.league.sa,r.shotsAgainst);roll(state.league.sv,[r.saves,r.shotsAgainst]);}
  }
  state.through=day.date;state.season=season;
  return state;
}

// Elo from the goalie rows (the winning team's goalie has the win; an overtime or shootout loss is an OT loss)
// and the skater goal totals for the margin.
function updateElo(state,day,games,season){
  const {K,home,carry,otWeight}=nhlFit.elo;
  state.elo??={season:null,r:{}};state.last??={};
  const E=state.elo.r;
  if(state.elo.season!==season){
    const v=Object.values(E),m=v.length?v.reduce((a,b)=>a+b,0)/v.length:1500;
    for(const t of Object.keys(E))E[t]=m+(E[t]-m)*carry;
    state.elo.season=season;
  }
  const res=new Map();
  for(const r of day.goal){const x=res.get(r.gameId)??new Map();res.set(r.gameId,x);const t=x.get(r.teamAbbrev)??{w:0,ot:0,home:r.homeRoad==='H'};x.set(r.teamAbbrev,t);t.w+=r.wins||0;t.ot+=r.otLosses||0;}
  for(const [gid,x] of [...res].sort((a,b)=>a[0]-b[0])){
    const sides=[...x];if(sides.length!==2)continue;
    const [h,hr]=sides.find(([,t])=>t.home)||[],[a,ar]=sides.find(([,t])=>!t.home)||[];
    if(!h||!a||hr.w+ar.w!==1)continue;
    const g=games.get(gid),margin=Math.max(1,Math.abs((g?.get(h)?.gf??0)-(g?.get(a)?.gf??0)));
    const rh=E[h]??1500,ra=E[a]??1500,d=rh+home-ra,p=1/(1+10**(-d/400)),y=hr.w;
    let k=K*Math.log(margin+1)*2.2/(Math.abs(d)*.001+2.2);if(hr.ot+ar.ot>0)k*=otWeight;
    E[h]=rh+k*(y-p);E[a]=ra-k*(y-p);
  }
  for(const g of games.values())for(const t of g.keys())state.last[t]=day.date;
}

// ---- predictions
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
export function leagueLevels(state){
  const {gf,sa,sv}=state.league;
  return {goals:gf.length>=100?mean(gf)/nhlFit.base:1,sa:sa.length>=50?mean(sa):30,
    sv:sv.length>=50?sv.reduce((s,x)=>s+x[0],0)/sv.reduce((s,x)=>s+x[1],0):.903};
}
const carried=(x,season)=>x&&x.season&&season&&x.season!==season?nhlFit.carry:1;
export function teamRates(state,team,opp){
  const K=nhlFit.teamK,a=state.teams[team],b=state.teams[opp],fa=carried(a,state.season),fb=carried(b,state.season);
  const f=(x,c,key,avg)=>((x?.[key]||0)*c+avg*K)/((x?.n||0)*c+K);
  return {off:f(a,fa,'gf',3),dfn:f(b,fb,'ga',3),soff:f(a,fa,'sf',30),sdfn:f(b,fb,'sa',30)};
}
const dot=(w,x)=>w.reduce((s,v,i)=>s+v*x[i],0);
export function teamMu(state,team,opp,home){
  const r=teamRates(state,team,opp);
  return Math.exp(dot(nhlFit.team,[1,Math.log(r.off/3),Math.log(r.dfn/3),Math.log(r.soff/30),Math.log(r.sdfn/30),home?1:0]))*leagueLevels(state).goals;
}
// Unscaled expected goals and assists for one skater in one game.
export function skaterRates(state,id,team,opp,home){
  const p=state.players[id];if(!p)return null;
  const c=carried(p,state.season),pr=nhlFit.priors[p.pos==='D'?'D':'F'],K=nhlFit.K,r=teamRates(state,team,opp);
  const ev=p.ewEv??pr.ev_toi*.7,pp=p.ewPp??0,h=(ev+pp)/60,hev=p.ev*c/60,hpp=p.pp*c/60;
  const gEv=(p.g-p.ppg)*c,gPp=p.ppg*c,aEv=(p.a-(p.ppp-p.ppg))*c,aPp=(p.ppp-p.ppg)*c;
  const g=ev/60*(gEv+K.g*pr.g*.8)/(hev+K.g)+pp/60*(gPp+K.pp*pr.g*3)/(hpp+K.pp);
  const a=ev/60*(aEv+K.a*pr.a*.8)/(hev+K.a)+pp/60*(aPp+K.pp*pr.a*3)/(hpp+K.pp);
  const ctx=Math.log(r.off*r.dfn/nhlFit.lg**2)/2,shots=Math.log(r.soff*r.sdfn/900)/2;
  const x=[1,Math.log(g+1e-4),ctx,shots,home?1:0,p.pos==='D'?1:0,Math.log(pp+.25),Math.log(h+.05)];
  return {goals:Math.exp(dot(nhlFit.goal,x)),assists:Math.exp(dot(nhlFit.assist,[...x,Math.log(a+1e-4)]))*leagueLevels(state).goals,ev,pp};
}
// Expected goals and assists for each skater of one team, goals scaled to the team's expected goals.
export function teamSkaters(state,ids,team,opp,home){
  const mu=teamMu(state,team,opp,home);
  const rows=ids.map(id=>({id,...skaterRates(state,id,team,opp,home)})).filter(r=>r.goals>0);
  const sum=rows.reduce((s,r)=>s+r.goals,0);
  return {mu,players:new Map(rows.map(r=>[String(r.id),{...r,goals:sum?r.goals*mu/sum:r.goals}]))};
}
// Expected shots on goal for one skater in one game.
export function skaterShots(state,id,team,opp,home){
  const p=state.players[id];if(!p)return null;
  const c=carried(p,state.season),D=p.pos==='D',pr=nhlFit.priors[D?'D':'F'],r=teamRates(state,team,opp);
  const ev=p.ewEv??pr.ev_toi*.7,pp=p.ewPp??0,h=(ev+pp)/60,s60=((p.sog||0)*c+nhlFit.sogPrior[D?'D':'F'])/(p.toi*c/60+1);
  return Math.exp(dot(nhlFit.sog,[1,Math.log(h*s60+1e-4),Math.log(r.soff*r.sdfn/900)/2,home?1:0,D?1:0,Math.log(pp+.25),Math.log(h+.05)]));
}
export function goalieSaves(state,id,team,opp,home){
  const L=leagueLevels(state),r=teamRates(state,opp,team),x=state.goalies[id]||{sa:0,sv:0};
  const sa=Math.exp(dot(nhlFit.saves,[1,Math.log(r.soff/L.sa),Math.log(r.sdfn/L.sa),home?1:0])+Math.log(L.sa));
  return sa*(x.sv+nhlFit.svK*L.sv)/(x.sa+nhlFit.svK);
}

// ---- game winner (home team's chance; overtime and shootout included)
const lgt=p=>Math.log(p/(1-p));
export function eloChance(state,home,away,season=state.season){
  const E=state.elo?.r||{},v=Object.values(E),m=v.length?v.reduce((a,b)=>a+b,0)/v.length:1500;
  const f=t=>{const r=E[t]??1500;return state.elo?.season!==season?m+(r-m)*nhlFit.elo.carry:r;};
  return 1/(1+10**(-(f(home)+nhlFit.elo.home-f(away))/400));
}
export function restDays(state,team,date){
  const last=state.last?.[team];return last?Math.max(0,Math.min(4,(Date.parse(date)-Date.parse(last))/864e5)):4;
}
// Members and the stacked ensemble. muHome and muAway default to the team model's expected goals.
export function gameMembers(state,home,away,date,{muHome,muAway,season=state.season}={}){
  const mh=muHome??teamMu(state,home,away,true),ma=muAway??teamMu(state,away,home,false);
  const elo=eloChance(state,home,away,season),goal=winChance(mh,ma),rh=restDays(state,home,date),ra=restDays(state,away,date);
  const w=nhlFit.ensemble,x=w[0]+w[1]*lgt(elo)+w[2]*lgt(goal)+w[3]*(Math.log(rh+.5)-Math.log(ra+.5));
  return {elo,goal,restHome:rh,restAway:ra,ensemble:1/(1+Math.exp(-x)),muHome:mh,muAway:ma};
}
// ---- probabilities
// Split a game's expected goals between the teams so the first team's win chance (regulation plus half of ties,
// since overtime is close to a coin flip) matches a market win chance. On 2026-27 games, splitting the model's total
// by the Kalshi moneyline predicted team goals better than the model alone (log loss 1.9193 vs 1.9283, 920 team-games).
export function winChance(m1,m2){
  const pmf=m=>{const out=[Math.exp(-m)];for(let k=1;k<=20;k++)out.push(out[k-1]*m/k);return out;};
  const a=pmf(m1),b=pmf(m2);let win=0,tie=0;
  for(let i=0;i<=20;i++)for(let j=0;j<=20;j++){if(i>j)win+=a[i]*b[j];else if(i===j)tie+=a[i]*b[j];}
  return win+tie/2;
}
export function splitByMoneyline(m1,m2,p){
  if(!(p>.02&&p<.98))return [m1,m2];
  const S=m1+m2;let lo=.05,hi=.95;
  for(let i=0;i<40;i++){const s=(lo+hi)/2;if(winChance(s*S,(1-s)*S)<p)lo=s;else hi=s;}
  const s=(lo+hi)/2;return [s*S,(1-s)*S];
}
export function poissonAtLeast(mu,k){
  if(k<=0)return 1;let term=Math.exp(-mu),cdf=term;
  for(let j=1;j<k;j++){term*=mu/j;cdf+=term;}
  return Math.max(0,1-cdf);
}
export function nbAtLeast(mu,k,size=nhlFit.nb){
  if(k<=0)return 1;const q=mu/(size+mu);let term=Math.exp(size*Math.log(size/(size+mu))),cdf=term;
  for(let j=0;j<k-1;j++){term*=(j+size)/(j+1)*q;cdf+=term;}
  return Math.max(0,1-cdf);
}
const logit=p=>Math.log(p/(1-p)),clamp=p=>Math.min(.995,Math.max(.005,p));
export function blendKey(market,line){
  if(market==='Anytime Goals'||market==='Goals')return line<1?'goal':'goal2';
  if(market==='Points')return line<1?'pts':'pts2';
  if(market==='Assists')return 'ast';
  if(market==='Saves')return 'sv';
  if(market==='First Goal')return 'first';
  return null;
}
// Kalshi midpoint from the Yes and No asks (probabilities). One side only: the ask less half a typical spread.
export function kalshiMid(yesAsk,noAsk){
  if(yesAsk>0&&yesAsk<1&&noAsk>0&&noAsk<1)return (yesAsk+1-noAsk)/2;
  if(yesAsk>0&&yesAsk<1)return Math.max(.005,yesAsk-.012);
  if(noAsk>0&&noAsk<1)return Math.min(.995,1-noAsk+.012);
  return null;
}
export function blendChance(key,model,mid){
  const w=nhlFit.blend[key];
  if(model==null||!w||mid==null)return model;
  return 1/(1+Math.exp(-(w[0]+w[1]*logit(clamp(mid))+w[2]*logit(clamp(model)))));
}
