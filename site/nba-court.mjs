import {implied,leaderShares,mean} from './math.mjs';
import {courtMatchupBoost} from './nba-court-boost.mjs';

const positions=['PG','SG','SF','PF','C'];
export const courtThresholds=[40,45,50,55,60];
// Per-minute PRA times minutes over the last five games. Backtested on 2026-27 slates.
export const courtRecentGames=5;
// Of the opponent's record against his position only this much counts, and minutes are half the last five games, half the season. Fitted on six
// seasons (research/king-trends): the full opponent adjustment made players in "easy" matchups look too good.
export const courtOpponentWeight=.3;
// How far a night can land from the projection: mostly the same for everyone with that projection (1.65 times its square root), 10% the player's
// own ups and downs. Fitted on November games and checked on December's (research/king-of-the-court). His own history alone was too noisy.
export const courtSpread={scale:1.65,own:.1};
export const spreadOf=(projected,own)=>Math.max(4,Math.sqrt(courtSpread.own*own**2+(1-courtSpread.own)*courtSpread.scale**2*Math.max(4,projected)));
// The betting lines' PRA counts for this much of the projection when a player has points and rebounds lines.
export const courtMarketWeight=.75;
export const courtOut=status=>/^(out|inactive|injured reserve|suspended|suspension|not with team)$/i.test(String(status||'').trim());
export const pra=log=>[log[6],log[8],log[9]].every(Number.isFinite)?log[6]+log[8]+log[9]:null;

function positionStats(rows,pos){
  const sample=rows.filter(row=>row.pos===pos);
  const minutes=sample.reduce((sum,row)=>sum+row.minutes,0);
  if(!minutes)return null;
  const rate=key=>48*sample.reduce((sum,row)=>sum+row[key],0)/minutes;
  return {pra:rate('value'),rebounds:rate('rebounds'),assists:rate('assists'),games:new Set(sample.map(row=>row.game)).size};
}

// The line at which Kalshi's Over and Under are even, for points, rebounds and assists -> {player name: {Points,Rebounds,Assists}}.
// `quotes` are the day's rows: {player,market,line,over,under,provider}. A stat without a price on both sides of even is left out.
export function courtLines(quotes,key=name=>name){
  const by=new Map(), logit=p=>Math.log(p/(1-p));
  for(const q of quotes||[]){
    if(q.provider!=='Kalshi'||!['Points','Rebounds','Assists'].includes(q.market))continue;
    const a=implied(Number(q.over)), b=implied(Number(q.under)), chance=(a+1-b)/2;
    if(!(a>0&&b>0)||Math.abs(a+b-1)>.12||chance<.03||chance>.97)continue;
    const k=key(q.player), stats=by.get(k)??by.set(k,{}).get(k);
    (stats[q.market]??=new Map()).set(Number(q.line),chance);
  }
  const out={};
  for(const [k,stats] of by)for(const [stat,ladder] of Object.entries(stats)){
    const rungs=[...ladder].sort((x,y)=>x[0]-y[0]), under=rungs.findIndex(([,p])=>p<.5);
    if(under<1)continue;
    const [lo,hi]=[rungs[under-1],rungs[under]];
    (out[k]??={})[stat]=lo[0]+(hi[0]-lo[0])*logit(lo[1])/(logit(lo[1])-logit(hi[1]));
  }
  return out;
}

export function courtDefense(players){
  const rows=[], opponents=new Map();
  for(const player of players)for(const log of player.logs){
    const value=pra(log);
    if(value==null||!(log[5]>0))continue;
    const row={value,minutes:log[5],pos:player.pos,game:log[0],assists:log[8],rebounds:log[9]};
    rows.push(row);
    if(!opponents.has(log[3]))opponents.set(log[3],[]);
    opponents.get(log[3]).push(row);
  }
  const rates=sample=>Object.fromEntries(positions.map(pos=>[pos,positionStats(sample,pos)]));
  const teams=new Map([...opponents].map(([team,sample])=>{
    const highs=new Map();
    for(const row of sample)highs.set(row.game,Math.max(highs.get(row.game)??0,row.value));
    const top=[...highs.values()];
    return [team,{gp:top.length,top:mean(top),rates:rates(sample),
      counts:courtThresholds.map(n=>top.filter(value=>value>=n).length)}];
  }));
  return {teams,league:rates(rows)};
}

export function courtField(players,games,defense,{statusFor=()=>null,scoringType=()=>null,linesFor=()=>null,runs=10000}={}){
  const matchups=new Map(games.flatMap(g=>[[g.a,g],[g.h,g]]));
  const excluded=[], rows=[];
  for(const player of players){
    const g=matchups.get(player.team);
    if(!g||!(player.min>=12))continue;
    const status=statusFor(player);
    if(courtOut(status)){excluded.push(player.name);continue;}
    const logs=player.logs.filter(log=>log[5]>0&&pra(log)!=null);
    if(!logs.length)continue;
    const values=logs.map(pra);
    const opp=g.a===player.team?g.h:g.a;
    const board=defense.teams.get(opp), opponent=board?.rates[player.pos], league=defense.league[player.pos];
    const mod=opponent&&league?.pra?Math.min(1.15,Math.max(.85,opponent.pra/league.pra)):1;
    const av=mean(values), sd=Math.sqrt(mean(values,value=>(value-av)**2));
    const minutes=logs.reduce((sum,log)=>sum+log[5],0), perMinute=values.reduce((sum,value)=>sum+value,0)/minutes;
    const recentMinutes=mean(logs.slice(-courtRecentGames),log=>log[5]);
    const base=perMinute*(recentMinutes+minutes/logs.length)/2*(1+courtOpponentWeight*(mod-1)), profile=scoringType(player,opp);
    const matchup=courtMatchupBoost(base,{...profile,position:player.pos,opponent,league,
      own:{rebounds:mean(logs,log=>log[9]),assists:mean(logs,log=>log[8])}});
    const line=linesFor(player), lines=line?.Points!=null&&line.Rebounds!=null?line.Points+line.Rebounds+(line.Assists??mean(logs,log=>log[8])):null;
    const ours=base+matchup.boost, projected=lines==null?ours:courtMarketWeight*lines+(1-courtMarketWeight)*ours;
    rows.push({...player,g,opp,av,base,type:profile?.type,matchup,ours,lines,projected,sd:spreadOf(projected,sd*mod),perMinute,recentMinutes,seasonMinutes:minutes/logs.length,oppTop:board?.top,mod,status,
      counts:courtThresholds.map(n=>values.filter(value=>value>=n).length)});
  }
  const shares=leaderShares(rows,row=>row.projected,row=>row.sd,runs);
  for(const row of rows)row.lead=shares.get(row.id);
  // The book's "Most PRA" bet is for one game, not the whole night.
  if(runs>=10000)for(const g of new Set(rows.map(row=>row.g))){
    const field=rows.filter(row=>row.g===g), own=leaderShares(field,row=>row.projected,row=>row.sd,runs);
    for(const row of field)row.gameLead=own.get(row.id);
  }
  rows.sort((a,b)=>b.lead-a.lead||b.av-a.av);
  return {rows,excluded};
}

// Replays recent slates as the model would have seen them: logs before each date, the same defense
// board, and the players who actually took the floor. The small scoring-type boost is left out.
export function courtRecord(players,{before,slates=10,runs=2000}={}){
  const dates=[...new Set(players.flatMap(player=>player.logs.map(log=>log[1])))].filter(date=>!before||date<before).sort().slice(-slates);
  return dates.map(date=>{
    const asOf=players.map(player=>{
      const logs=player.logs.filter(log=>log[1]<date&&log[5]>0);
      return logs.length?{...player,logs,team:logs.at(-1)[2],gp:logs.length,min:mean(logs,log=>log[5])}:null;
    }).filter(Boolean);
    const games=new Map(), played=new Set(), finals=new Map();
    for(const player of players)for(const log of player.logs){
      if(log[1]!==date)continue;
      const home=log[4]==='home';
      games.set(log[0],{id:log[0],h:home?log[2]:log[3],a:home?log[3]:log[2]});
      if(log[5]>0)played.add(player.id);
      if(pra(log)!=null)finals.set(player.id,{name:player.name,team:log[2],value:pra(log)});
    }
    const {rows}=courtField(asOf,[...games.values()],courtDefense(asOf),{statusFor:player=>played.has(player.id)?null:'Out',runs});
    const best=Math.max(...[...finals.values()].map(row=>row.value));
    const leaders=[...finals].filter(([,row])=>row.value===best).map(([id,row])=>{
      const at=rows.findIndex(candidate=>candidate.id===id);
      return {...row,id,rank:at<0?null:at+1,lead:at<0?0:rows[at].lead};
    });
    const pick=rows[0]&&{id:rows[0].id,name:rows[0].name,team:rows[0].team,lead:rows[0].lead,projected:rows[0].projected,value:finals.get(rows[0].id)?.value??null};
    return {date,games:games.size,field:rows.length,pick,leaders,won:!!pick&&leaders.some(row=>row.id===pick.id),
      top5:leaders.some(row=>row.rank&&row.rank<=5)};
  }).filter(day=>day.pick&&day.leaders.length);
}
