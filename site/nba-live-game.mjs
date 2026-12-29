// NBA Live, one game: the box score, the plays and the team totals, read from ESPN by the page itself every few seconds. Prices still come from
// GOING's live file. ESPN is usually 5 to 25 seconds behind the court (measured Dec 28), and its answers are kept for ten seconds (espnReader).
import {ESPN,scoreboard,sportPath} from './feeds.mjs';
import {gameClock} from './nba-live-core.mjs';
import {teamCode} from './market-watch-data.mjs';
import {badge,box,cell,dateKey,empty,esc,table,team,tile} from './ui.mjs';

const code=t=>teamCode('nba',t);
// ESPN's box score of one game -> the clock and what every player has. scripts/nba-live.mjs reads it too.
export function boxOf(summary){
  const comp=summary?.header?.competitions?.[0], status=comp?.status, side=x=>comp?.competitors?.find(c=>c.homeAway===x);
  const out={status:status?.type?.completed?'FINAL':status?.type?.state==='in'?'LIVE':'FUT',period:status?.period??null,clock:status?.displayClock??null,detail:status?.type?.shortDetail??null,
    sa:Number(side('away')?.score??NaN),sh:Number(side('home')?.score??NaN),players:[]};
  for(const t of summary?.boxscore?.players||[]){
    const s=t.statistics?.[0], at=k=>s?.keys?.indexOf(k);
    for(const p of s?.athletes||[]){
      const raw=k=>p.stats?.[at(k)]??null, get=k=>parseInt(raw(k),10)||0;
      out.players.push({id:String(p.athlete?.id??''),name:p.athlete?.displayName??'',team:code(t.team?.abbreviation),starter:!!p.starter,on:!!p.active,min:get('minutes'),pf:get('fouls'),
        to:get('turnovers'),plus:get('plusMinus'),fg:raw('fieldGoalsMade-fieldGoalsAttempted'),ft:raw('freeThrowsMade-freeThrowsAttempted'),
        have:{Points:get('points'),Rebounds:get('rebounds'),Assists:get('assists'),Threes:get('threePointFieldGoalsMade-threePointFieldGoalsAttempted'),Steals:get('steals'),Blocks:get('blocks'),'Pts+Reb+Ast':get('points')+get('rebounds')+get('assists')}});
    }
  }
  return out;
}
const playedAt=x=>gameClock(x?.period??1,x?.clock??'12:00').played;
// The same with the plays, quarter scores and team totals.
export function gameOf(summary,id){
  const b=boxOf(summary), comp=summary?.header?.competitions?.[0], side=x=>comp?.competitors?.find(c=>c.homeAway===x), home=side('home')?.team?.id;
  const chance=summary?.winprobability?.at(-1)?.homeWinPercentage;
  const totals=x=>Object.fromEntries((summary?.boxscore?.teams?.find(t=>String(t.team?.id)===String(side(x)?.team?.id))?.statistics||[]).map(s=>[s.name,s.displayValue]));
  return {...b,id,a:code(side('away')?.team?.abbreviation),h:code(side('home')?.team?.abbreviation),quarters:['away','home'].map(x=>(side(x)?.linescores||[]).map(q=>q.displayValue??q.value)),
    chance:Number.isFinite(chance)?chance:null,totals:[totals('away'),totals('home')],
    plays:(summary?.plays||[]).map(p=>({id:p.id,q:p.period?.number,clock:p.clock?.displayValue,text:p.text??'',sa:p.awayScore,sh:p.homeScore,points:p.scoringPlay?p.scoreValue||0:0,side:p.team?.id==null?null:String(p.team.id)===String(home)?'h':'a'}))};
}
// Points of each side over the last minutes of play: "GS 9, PHX 2".
export function lately(g,seconds=180){
  const last=g.plays.at(-1);if(!last)return null;
  const from=playedAt({period:last.q,clock:last.clock})-seconds, out={a:0,h:0};
  if(from<0)return null;
  for(const p of g.plays)if(p.side&&p.points&&playedAt({period:p.q,clock:p.clock})>from)out[p.side]+=p.points;
  return out;
}

// ESPN keeps each answer for about ten seconds and says how many are left (cache-control: max-age). Asking sooner returns the same copy, so the next
// read is just after that. `wait()` is how long, in milliseconds. A slow answer is given up on after four seconds; after that it gets longer.
export function espnReader(get=(...x)=>fetch(...x)){
  let next=4000, patience=4000, fails=0;
  const read=async url=>{
    try{
      const r=await get(url,{cache:'no-cache',signal:AbortSignal.timeout(patience)});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const left=Number(/max-age=(\d+)/.exec(r.headers.get('cache-control')??'')?.[1]??NaN), j=await r.json();
      next=Number.isFinite(left)?Math.min(15000,Math.max(1,left)*1000+300):4000;patience=4000;fails=0;
      return j;
    }catch{next=Math.min(60000,1000*2**fails++);patience=Math.min(12000,patience*1.5);return null;}
  };
  return {read,wait:()=>next};
}
// Scores of the day and the opened game, straight from ESPN. A read that fails keeps the last answer.
const seen={day:null,games:[],at:0,last:null,open:new Map()};
export async function readScores(read,now=Date.now()){
  const url=d=>`${ESPN}/${sportPath.nba}/scoreboard?dates=${d.replaceAll('-','')}`, rows=j=>{
    const raw=new Map((j?.events||[]).map(e=>[e.id,e.status]));
    return j?.events?scoreboard(j,'nba').map(g=>{const s=raw.get(g.id);return {id:g.id,a:code(g.a),h:code(g.h),iso:g.iso,status:g.status,sa:g.sa,sh:g.sh,period:s?.period??null,clock:s?.displayClock??null,detail:s?.type?.shortDetail??null};}):null;
  };
  const day=dateKey(new Date(now-6*36e5));   // after midnight, still last night's games
  const games=rows(await read(url(day)));
  if(games)Object.assign(seen,{day,games,at:now});
  // Before the first tip, last night's games are still worth opening.
  if(games&&!games.some(g=>g.status==='LIVE'||g.status==='FINAL')&&seen.last?.day!==day){
    const before=rows(await read(url(dateKey(new Date(now-30*36e5)))));
    if(before)seen.last={day,games:before.filter(g=>g.status==='FINAL')};
  }
  return {games:seen.games,earlier:seen.last?.day===day&&!seen.games.some(g=>g.status!=='FUT')?seen.last.games:[],at:seen.at};
}
export async function readGame(read,id,now=Date.now()){
  const was=seen.open.get(id);
  if(was?.status==='FINAL'&&now-was.at<10*60000)return was;
  const j=await read(`${ESPN}/${sportPath.nba}/summary?event=${id}`), g=j?.header?gameOf(j,id):null;
  if(g)seen.open.set(id,{...g,at:now});
  return seen.open.get(id)??null;
}
// At the same clock the higher score is the newer one: points come in while the clock stands still.
const newer=(y,x)=>y.status==='FINAL'||x.status!=='FINAL'&&(playedAt(y)>playedAt(x)||playedAt(y)===playedAt(x)&&!(y.sa+y.sh<x.sa+x.sh));
// Puts the newer of the two on each game of the live file: score and clock from the scoreboard, player stats from the opened box score.
// A line he has passed in the meantime is closed: its last price is no longer there.
export function freshen(games,{scores=[],open=null}={}){
  const out=games.map(g=>{
    const s=scores.find(x=>x.id===g.id), b=open?.id===g.id?open:null, best=[g,s,b].filter(Boolean).filter(x=>x.status!=='FUT').reduce((x,y)=>newer(y,x)?y:x,g);
    const next=best===g?g:{...g,status:best.status,period:best.period,clock:best.clock,detail:best.detail,sa:best.sa,sh:best.sh};
    if(!b||b.status!=='FINAL'&&playedAt(b)<playedAt(g))return next;
    const by=new Map(b.players.map(p=>[p.name+'|'+p.team,p])), dead=(l,have)=>l.line<have;
    return {...next,players:g.players.map(p=>{
      const x=by.get(p.name+'|'+p.team), have=x?.have[p.stat];
      if(!x)return p;
      return {...p,have,min:x.min,pf:x.pf,on:x.on,heading:p.heading==null?null:Math.max(p.heading,have),at:p.at&&dead(p.at,have)?null:p.at,now:p.now.filter(l=>!dead(l,have)),target:p.target&&dead(p.target,have)?undefined:p.target};
    })};
  });
  // A game that has just started, or every game when the live file is not there.
  for(const s of scores)if(s.status==='LIVE'&&!out.some(g=>g.id===s.id))out.push({...s,lines:[],players:[]});
  return out;
}

const on='<i class="on-court" title="On the court now"></i>', signed=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
const heat={Points:30,Rebounds:12,Assists:10,'Pts+Reb+Ast':45,Threes:5,Steals:3,Blocks:3};
function boxTable(g,t){
  const rows=g.players.filter(p=>p.team===t&&p.min>0).sort((a,b)=>b.min-a.min||b.have.Points-a.have.Points), stats=['Points','Rebounds','Assists','Pts+Reb+Ast','Threes','Steals','Blocks'];
  const live=g.status==='LIVE';
  return `<h3>${team(t)}</h3>`+table(['Player','Min','PTS','REB','AST','PRA','3PM','STL','BLK','FG','FT','TO','PF','+/−'],rows.map(p=>[cell((live&&p.on?on:'')+esc(p.name),'left player-cell'),p.min,
    ...stats.map(s=>tile(p.have[s],p.have[s],p.have[s]/heat[s])),esc(p.fg??'—'),esc(p.ft??'—'),p.to,p.pf>=4?cell(p.pf,'bad'):p.pf,signed(p.plus)]),{cls:'compact tiles live-box board-teams',empty:'No player has checked in yet.'});
}
function playList(g,plays){
  return `<ol class="live-plays">${plays.map(p=>`<li class="${p.points?'score':''}"><small>Q${p.q>4?'OT'+(p.q>5?p.q-4:''):p.q} ${esc(p.clock)}</small><span>${p.side?`<b>${esc(p.side==='h'?g.h:g.a)}</b> `:''}${esc(p.text)}</span>${p.points?`<strong>${p.sa}–${p.sh}</strong>`:''}</li>`).join('')}</ol>`.replaceAll('QOT','OT');
}
const compare=[['Field goals','fieldGoalsMade-fieldGoalsAttempted'],['Threes','threePointFieldGoalsMade-threePointFieldGoalsAttempted'],['Free throws','freeThrowsMade-freeThrowsAttempted'],['Rebounds','totalRebounds'],['Offensive rebounds','offensiveRebounds'],['Assists','assists'],['Turnovers','totalTurnovers'],['Points in the paint','pointsInPaint'],['Fast break points','fastBreakPoints'],['Largest lead','largestLead']];
export function gamePanel(g){
  if(!g)return box('Box Score',empty('Loading the box score.'));
  const n=Math.max(4,g.quarters[0].length,g.quarters[1].length), head=[...Array(n)].map((_,i)=>i<4?'Q'+(i+1):'OT'+(i>4?i-3:'')), run=g.status==='LIVE'?lately(g):null;
  const plays=[...g.plays].reverse().filter(p=>p.text), most=8, home=g.chance==null?null:Math.round(100*g.chance);
  const score=table(['Team',...head,'Total'],[[g.a,g.quarters[0],g.sa],[g.h,g.quarters[1],g.sh]].map(([t,q,s])=>[cell(team(t),'left player-cell'),...head.map((_,i)=>esc(q[i]??'—')),cell(`<strong>${s}</strong>`)]),{cls:'compact',wrap:'box'});
  const facts=[run&&run.a+run.h?`Last 3 minutes of play: <b>${esc(g.a)} ${run.a}, ${esc(g.h)} ${run.h}</b>`:'',home==null||g.status!=='LIVE'?'':`ESPN’s win chance: <b>${home>=50?esc(g.h)+' '+home:esc(g.a)+' '+(100-home)}%</b>`].filter(Boolean);
  return box(`${esc(g.a)} at ${esc(g.h)} · ${esc(g.detail??'')}`,score+(facts.length?`<p class="live-facts">${facts.join(' · ')}</p>`:''))+
    box('Box Score',boxTable(g,g.a)+boxTable(g,g.h),'A green dot means he is on the court now. PRA is points plus rebounds plus assists. Four or more fouls are red. Swipe the table for shooting, turnovers, fouls and plus/minus.')+
    box('Play by Play',plays.length?playList(g,plays.slice(0,most))+(plays.length>most?`<details class="live-more"><summary>Earlier plays</summary>${playList(g,plays.slice(most,most+60))}</details>`:''):empty('No plays yet.'))+
    box('Team Totals',table([esc(g.a),'',esc(g.h)],compare.filter(([,k])=>g.totals[0][k]!=null).map(([t,k])=>[esc(g.totals[0][k]),esc(t),esc(g.totals[1][k]??'—')]),{cls:'compact live-totals',wrap:'box'}));
}
// King of the Court while the games are on: everyone's points, rebounds and assists tonight, finished games included.
export function racePanel(race){
  if(!race?.rows?.length)return '';
  return box('King of the Court: Live Race',table(['#','Player','PRA','Projected','PTS','REB','AST','Min','Game'],race.rows.map((p,i)=>[i+1,cell(`${esc(p.name)} <small class="muted">${esc(p.team)}</small>`,'player-cell'),tile(p.pra,p.pra,p.pra/50),p.done?badge('Final'):p.heading==null?'—':tile(p.heading,p.heading,p.heading/50),p.pts,p.reb,p.ast,p.min,esc(p.detail??'')]),{cls:'compact tiles'})+
    (race.left?`<p class="tiny">${race.left} game${race.left===1?' has':'s have'} not started yet.</p>`:''),'The most points plus rebounds plus assists of the night so far. Projected is where he may finish, from his pregame line, tonight’s stats, the minutes we expected, the score and fouls.');
}
