// Player side of the Fanatics NBA Jackpot: GOING's modeled odds for each prop, studs, data criteria, schedule and
// teammate-out effects, and Fanatics price estimates for legs priced elsewhere. Evidence: research/jackpot-players.
//
// - The projection is model C1-D (data/models/nba-opportunity.json): projected minutes x per-minute shots,
//   rebounds and assists x shrunk make rates, with a negative binomial at the exact line.
// - Teammates listed out and home or away, fit on 2024-25 seasons and tested on 2026, improved the projection for
//   all four stats. Back-to-back and rest effects are included as fit; on their own they were small.
// - Blended with the sharp price on the log-odds scale (fit Nov 13-30 2026, tested Dec 1-16 on 16,423 Kalshi Overs),
//   the model earned a weight of 0.16 against the price's 0.86 and improved log loss by 0.0005 (interval below 0).
//   Alone it was worse than the price. So the price leads; the model nudges and is always shown beside it.
// - Studs and legs meeting the data criteria hit exactly as often as their prices said (no edge, no cost), so they
//   are always shown and preferred in near-ties, never ranked above a clearly likelier ticket.
import {opportunityMeans,lineProbabilities} from './nba-opportunity.mjs';
import {scheduleSpot,spotMultiplier,daysBetween} from './nba-schedule-spots.mjs';

export const statKey={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'tpm'};
// Multipliers per stat (research/jackpot-players/effects.json, "both"): per 48 missing teammate minutes, per 10 of
// the teammates' projected stat (points for threes), home, back-to-back, 3+ days of rest.
const effects={
  pts:{c:.9782,b2b:1.0206,rest3:.9922,home:1.0122,missMin:1.1364,missStat:.9979},
  reb:{c:.9874,b2b:1.0208,rest3:1.0007,home:1.0099,missMin:1.0914,missStat:1.0243},
  ast:{c:.9873,b2b:1.0094,rest3:.9976,home:1.0271,missMin:1.0631,missStat:1.1665},
  tpm:{c:.9856,b2b:1.0095,rest3:.989,home:1.0336,missMin:1.0763,missStat:1.0141}
};
export const blendWeights={intercept:.00915,price:.86188,model:.16045};
const logit=p=>Math.log(p/(1-p)), sigmoid=x=>1/(1+Math.exp(-x)), clip=p=>Math.min(.995,Math.max(.005,p));
const norm=s=>String(s||'').normalize('NFKD').replace(/[^\w ]/g,'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim();

// Regular = projected 24+ minutes with 5+ games this season (the definition the effects were fit on).
const regular=p=>p&&p.minutes>=24&&p.gamesThisSeason>=5;
const regularsCache=new WeakMap();
function regularsByTeam(state){
  if(!regularsCache.has(state)){
    const by=new Map();
    for(const p of Object.values(state.players||{})){
      if(!regular(p))continue;
      const m=opportunityMeans(p);
      if(!m)continue;
      if(!by.has(p.team))by.set(p.team,[]);
      by.get(p.team).push({key:norm(p.name),name:p.name,minutes:p.minutes,pts:m.pts,reb:m.reb,ast:m.ast});
    }
    regularsCache.set(state,by);
  }
  return regularsCache.get(state);
}
export function teamOuts(state,team,absences=[]){
  const out={minutes:0,pts:0,reb:0,ast:0,players:[]};
  if(!state?.players||!absences.length)return out;
  const names=new Set(absences.map(a=>norm(a.name)));
  for(const p of regularsByTeam(state).get(team)||[]){
    if(!names.has(p.key))continue;
    out.minutes+=p.minutes;out.pts+=p.pts;out.reb+=p.reb;out.ast+=p.ast;out.players.push(p.name);
  }
  return out;
}

// Rest from game logs: days since the team's latest game before this date. teamDates: team -> sorted game dates.
export function teamGameDates(logs){
  const by=new Map();
  for(const rows of Object.values(logs||{}))for(const r of rows||[]){
    if(!r?.[2]||!r[1])continue;
    if(!by.has(r[2]))by.set(r[2],new Set());
    by.get(r[2]).add(String(r[1]).slice(0,10));
  }
  return new Map([...by].map(([t,set])=>[t,[...set].sort()]));
}
export function schedule(team,date,home,teamDates){
  const last=(teamDates?.get(team)||[]).filter(d=>d<date).at(-1)||null;
  const rest=last?Math.round((Date.parse(date+'T12:00Z')-Date.parse(last+'T12:00Z'))/86400000):null;
  return {home:!!home,rest,b2b:rest===1,rest3:rest!=null&&rest>=3};
}

// How much more (or less) of a stat a player gets when these teammates are out.
export function absenceFactor(stat,outs){
  const e=effects[stat];
  return e?e.missMin**(outs.minutes/48)*e.missStat**((stat==='tpm'?outs.pts:outs[stat])/10):1;
}
export function adjustedMean(player,stat,sched,outs,spot=null){
  const base=opportunityMeans(player);
  if(!base)return null;
  const e=effects[stat];
  // Travel, time zones, altitude and back-to-back order: points and assists only (TRAVEL_RESULTS.md).
  return base[stat]*e.c*(sched.b2b?e.b2b:1)*(sched.rest3?e.rest3:1)*(sched.home?e.home:1)*
    absenceFactor(stat,outs)*spotMultiplier(stat,spot);
}

// Data criteria (research/jackpot-players/PREREG.md), from the projection: role and opportunity, not recent results.
export function criteria(player,stat){
  const m=opportunityMeans(player);
  if(!m)return null;
  const r=player.perMinute, per36=v=>v/Math.max(m.minutes,1)*36;
  const shots=m.minutes*(r.p2a+r.p3a+.44*r.fta), tpa=m.minutes*r.p3a;
  const facts={minutes:m.minutes,shots,rebPer36:per36(m.reb),astPer36:per36(m.ast),tpa};
  const met={pts:m.minutes>=30&&shots>=15,reb:m.minutes>=26&&facts.rebPer36>=9,ast:m.minutes>=28&&facts.astPer36>=6,tpm:m.minutes>=26&&tpa>=6}[stat];
  const text={pts:`${shots.toFixed(1)} shots in ${m.minutes.toFixed(0)} min`,reb:`${facts.rebPer36.toFixed(1)} reb per 36 in ${m.minutes.toFixed(0)} min`,
    ast:`${facts.astPer36.toFixed(1)} ast per 36 in ${m.minutes.toFixed(0)} min`,tpm:`${tpa.toFixed(1)} three-point attempts in ${m.minutes.toFixed(0)} min`}[stat];
  return {met:!!met,text,facts};
}

// Studs: each team's top two by projected usage (points + 1.5 x assists), 5+ games, plus anyone projected for 24+.
const studCache=new WeakMap();
export function studIds(state){
  if(!state)return new Set();
  if(studCache.has(state))return studCache.get(state);
  const ids=new Set(), byTeam=new Map();
  for(const [id,p] of Object.entries(state?.players||{})){
    if(p.gamesThisSeason<5)continue;
    const m=opportunityMeans(p);
    if(!m)continue;
    if(m.pts>=24)ids.add(id);
    if(!byTeam.has(p.team))byTeam.set(p.team,[]);
    byTeam.get(p.team).push([id,m.pts+1.5*m.ast]);
  }
  for(const list of byTeam.values())list.sort((a,b)=>b[1]-a[1]).slice(0,2).forEach(([id])=>ids.add(id));
  studCache.set(state,ids);
  return ids;
}

// The modeled chance of an Over at this exact line, and the blend with the price-based chance.
export function modeledLeg(leg,state,{teamDates,homeTeam,schedules}={}){
  const player=state?.players?.[String(leg.player)], stat=statKey[leg.stat];
  const under=leg.side==='Under';
  // Unders: the chance of finishing below a half-point line, from the same projection (1 minus the Over).
  if(!player||!stat||!['Over','Under'].includes(leg.side)||under&&leg.line%1!==.5)return null;
  const sched=schedule(leg.team,leg.date,homeTeam===leg.team,teamDates), outs=teamOuts(state,leg.team,leg.context?.absences||[]);
  const spot=schedules?scheduleSpot(leg.team,leg.date,homeTeam===leg.team,leg.opp,schedules):null;
  const mean=adjustedMean(player,stat,sched,outs,spot), p=lineProbabilities(stat,mean,leg.line,state.params);
  if(!p)return null;
  return {chance:clip(under?p.under:p.over),mean,sched,spot,outs:outs.players,criteria:under?null:criteria(player,stat)};
}
export const blend=(priceChance,modelChance)=>sigmoid(blendWeights.intercept+blendWeights.price*logit(clip(priceChance))+blendWeights.model*logit(clip(modelChance)));

// Jackpot leg chance: the price, pulled a little toward GOING's own projection (weight from research/jackpot-v2). Until
// December 29, 2026 it also moved for the spread, the total and back-to-backs. On all games to December 27 none of the three
// beat the price (research/jackpot-trends), so they are gone, with the intercept and slope that were fit beside them.
export const legWeights={projection:.18428};
export function legChance(priceChance,modelChance){
  if(!Number.isFinite(modelChance))return priceChance;
  const lp=logit(clip(priceChance));
  return sigmoid(lp+legWeights.projection*(logit(clip(modelChance))-lp));
}
// The chance a player sits after his props are posted, by hours to tip (research/jackpot-trends: 4,395 player-games, Nov 13 to
// Dec 27, 2026). A leg on a player who sits is voided, and a voided leg disqualifies the Jackpot entry.
export const sitRates=[[.4,.013,.003],[.75,.018,.007],[1.5,.045,.015],[3,.062,.023],[5,.073,.025],[8,.128,.031]];
export function sitChance(hours,b2b=false){
  const col=b2b?1:2, h=Number.isFinite(hours)?hours:8, next=sitRates.findIndex(r=>h<=r[0]);
  if(next===0)return sitRates[0][col];
  if(next<0)return sitRates.at(-1)[col];
  const a=sitRates[next-1], b=sitRates[next];
  return a[col]+(b[col]-a[col])*(h-a[0])/(b[0]-a[0]);
}

// Fanatics price estimate for a leg priced at Kalshi or DraftKings: Fanatics' implied chance is the fair chance
// times its markup in that fair-chance band (its board against tight Kalshi quotes, 2026-12-16, 1,352 offers).
const fanaticsMarkup=[[.05,1.664],[.1,1.405],[.2,1.216],[.3,1.126],[.4,1.085],[.5,1.067],[.6,1.073],[.7,1.07],[.8,1.075],[.9,1.065],[1,1.047]];
export function estimatedFanaticsDecimal(fair){
  const k=(fanaticsMarkup.find(([hi])=>fair<hi)||fanaticsMarkup.at(-1))[1];
  return 1/Math.min(.99,fair*k);
}

// Situational history at tonight's exact line (data/models/nba-situations.json, last two seasons): when tonight is
// the second night of a back-to-back for him (he played yesterday), how his past second nights went against his
// other games; when he has had 2+ days off, how games after rest went. Shown in "Why this leg"; not used to rank,
// because back-to-back effects for players who play were small across the league (research/jackpot-players).
const col={Points:2,Rebounds:3,Assists:4,Threes:5};
// The same for every line of one player tonight, so it is worked out once for each list of his games.
const daysOff=new WeakMap();
function restBefore(date,rows,currentLogs){
  const old=daysOff.get(currentLogs);
  if(old&&old.date===date&&old.rows===rows)return old.value;
  const past=(rows||[]).filter(r=>r[0]<date);
  const dates=[...new Set([...past.map(r=>r[0]),...currentLogs.map(r=>String(r[1]).slice(0,10))])].filter(d=>d<date).sort(), last=dates.at(-1);
  const value={past,rest:last?daysBetween(date,last):null,restOf:past.map((r,i)=>i?daysBetween(r[0],past[i-1][0]):null)};
  daysOff.set(currentLogs,{date,rows,value});
  return value;
}
export function situation(leg,situations,currentLogs=[]){
  const c=col[leg.stat], games=situations?.players?.[String(leg.player)];
  if(!games?.length||c==null)return null;
  const {past:rows,rest,restOf}=restBefore(leg.date,games,currentLogs);
  if(!rows.length)return null;
  const hit=r=>leg.side==='Under'?r[c]<leg.line:r[c]>leg.line;
  const sum=list=>({n:list.length,hits:list.filter(hit).length,avg:list.reduce((a,r)=>a+r[c],0)/(list.length||1),min:list.reduce((a,r)=>a+r[1],0)/(list.length||1)});
  let kind,a,b;
  if(rest===1){kind='b2b';a=sum(rows.filter(r=>r[7]===1));b=sum(rows.filter(r=>r[7]!==1));}
  else if(rest!=null&&rest>=3){kind='rest';a=sum(rows.filter((r,i)=>restOf[i]>=3));b=sum(rows.filter((r,i)=>restOf[i]!=null&&restOf[i]<3));}
  else return null;
  if(!a.n)return {kind,rest,a,b,text:(kind==='b2b'?'Second night of a back-to-back (played yesterday); no earlier second nights in the last two seasons':'')||null};
  const side=leg.side==='Under'?'under':'over', rate=x=>x.n?x.hits/x.n:null, d=rate(a)-rate(b);
  const label=kind==='b2b'?'past second nights of back-to-backs':'past games after 2+ days off';
  const read=a.n<5?'small sample':Math.abs(d)<.12?'no clear difference':d<0?(leg.side==='Under'?'tends to go over this line in this spot':'tends to fall below this line in this spot'):'has held up in this spot';
  const text=(kind==='b2b'?'Second night of a back-to-back (played yesterday). ':(rest-1)+' days off since his last game. ')+
    `Last two seasons, ${label}: ${side} ${leg.line} in ${a.hits} of ${a.n} (avg ${a.avg.toFixed(1)} in ${Math.round(a.min)} min) · other games ${b.hits} of ${b.n} (avg ${b.avg.toFixed(1)} in ${Math.round(b.min)} min) · ${read}`;
  return {kind,rest,a,b,text};
}

// Played yesterday: the second night of a back-to-back for him tonight (two-season history or this season's logs).
export function playedYesterday(leg,situations,currentLogs=[]){
  const y=new Date(Date.parse(leg.date+'T12:00Z')-86400000).toISOString().slice(0,10);
  return (situations?.players?.[String(leg.player)]||[]).some(r=>r[0]===y)||currentLogs.some(r=>String(r[1]).slice(0,10)===y);
}

// How GOING's own odds have held up, by stat: graded Kalshi Overs, Nov 13 - Dec 16 2026 (games the model was not fit
// to). said = GOING's average chance in the band, hit = how often those legs hit.
export const goingAccuracy={period:'Nov 13 – Dec 16, 2026',
  Points:{legs:10241,bands:[[13,11],[29,27],[50,56],[70,78],[83,87]],note:'it runs too cautious on likely points Overs, so a high GOING percentage on points is, if anything, low',rank:'least accurate of the four stats'},
  Rebounds:{legs:11167,bands:[[11,11],[30,28],[50,51],[70,74],[88,89]],note:'close to right; slightly cautious on likely Overs',rank:'third of four stats'},
  Assists:{legs:8651,bands:[[9,9],[29,28],[51,53],[70,72],[88,91]],note:'close to right across the range',rank:'second of four stats'},
  Threes:{legs:11781,bands:[[9,9],[29,29],[49,49],[70,72],[86,87]],note:'close to right across the range',rank:'most accurate of the four stats'}};
export function accuracyNote(stat,chance,side='Over'){
  const a=goingAccuracy[stat];
  if(!a)return '';
  if(side==='Under')return `How accurate: measured on ${stat.toLowerCase()} Overs (${a.legs.toLocaleString('en-US')} graded legs, ${goingAccuracy.period}); an Under is 1 minus the Over from the same projection. ${a.note[0].toUpperCase()+a.note.slice(1)}.`;
  const band=a.bands[Math.min(4,Math.floor(chance*5))];
  return `How accurate: when GOING said about ${band[0]}% on ${stat.toLowerCase()} Overs, they hit ${band[1]}% (${a.legs.toLocaleString('en-US')} graded legs, ${goingAccuracy.period}). ${a.note[0].toUpperCase()+a.note.slice(1)}.`;
}
