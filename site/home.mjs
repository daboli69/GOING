// GOING landing: one door per sport, each carrying today's real slate and model numbers.
import {nflWeekName} from './season.mjs';
import {whatsNew} from './updates.mjs';
import {ESPN,scoreboard,sportPath} from './feeds.mjs';
import {arena,tickArena} from './arena.mjs';
import {sections,menus,href,christmasLadder,christmasOpen,inSeason} from './config.mjs';
import {logo,color,esc,get,dataURL,pct,dateKey,dateLabel,today} from './ui.mjs';

let summary={},nextCheck=0,loading=null;
export async function homeLoad(){
  if(loading)return loading;
  const feeds={live:'live/manifest.json',models:'models/summary.json',market:'models/market-compare.json',yard:'yard/summary.json',
    college:'college/summary.json',ufc:'fights/summary.json',best:'best-bets.json'};
  const day=dateKey(new Date());
  Object.assign(feeds,{nflGames:'nfl-schedule.json',nbaGames:'live/slate-nba-'+day+'.json',nhlGames:'live/slate-nhl-'+day+'.json'});
  nextCheck=(Math.floor(Date.now()/60000)+5)*60000;
  loading=Promise.all(Object.entries(feeds).map(async ([key,path])=>{
    if(!key.endsWith('Games'))return [key,await get(dataURL(path),null)];
    try{
      const res=await fetch(dataURL(path),{signal:AbortSignal.timeout(3500)});
      const rows=res.ok?await res.json():null;
      return [key,Array.isArray(rows)?rows:null];
    }catch{return [key,null];}
  }))
    .then(rows=>{
      const changed=rows.filter(([key,value])=>value&&JSON.stringify(value)!==JSON.stringify(summary[key]));
      Object.assign(summary,Object.fromEntries(changed));
      return changed.length>0;
    }).finally(()=>{loading=null;});
  return loading;
}
// The red LIVE banner. Scores come straight from ESPN when the page opens and every minute after, so it shows within a minute of tip and
// goes away after the last game. A failed check keeps the last answer for ten minutes.
let liveNow={games:[],at:0};
export function liveBanner(games){
  const on=(games||[]).filter(g=>g.status==='LIVE');
  if(!on.length)return '';
  const scores=on.slice(0,3).map(g=>`${esc(g.a)} ${g.sa??0}–${g.sh??0} ${esc(g.h)}`).join(' · ')+(on.length>3?` · +${on.length-3} more`:'');
  return `<a class="live-now" href="${href('up/live.html')}"><i class="rec" aria-hidden="true"></i><span><strong>LIVE: ${on.length} NBA game${on.length===1?'':'s'}</strong><span>${scores}</span></span><b>Open <span aria-hidden="true">→</span></b></a>`;
}
export async function refreshLiveNow(read=fetch,now=Date.now()){
  const day=dateKey(new Date(now-6*36e5)).replaceAll('-','');   // after midnight, still last night's games
  try{
    const r=await read(`${ESPN}/${sportPath.nba}/scoreboard?dates=${day}`,{signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw 0;
    liveNow={games:scoreboard(await r.json(),'nba'),at:now};
  }catch{if(now-liveNow.at>10*60000)liveNow={games:[],at:0};}
  const place=globalThis.document?.querySelector('[data-live-now]'), html=liveBanner(liveNow.games);
  if(place&&place.innerHTML!==html)place.innerHTML=html;
  return html;
}
const eastern={timeZone:'America/New_York'};
const clockTime=new Intl.DateTimeFormat('en-US',{...eastern,hour:'numeric',minute:'2-digit'});
const clockDate=new Intl.DateTimeFormat('en-US',{...eastern,month:'short',day:'numeric'});
const fullDate=new Intl.DateTimeFormat('en-US',{...eastern,year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const dayKey=new Intl.DateTimeFormat('en-CA',{...eastern,year:'numeric',month:'2-digit',day:'2-digit'});
const minutesFormat=new Intl.NumberFormat('en-US');
const elapsed=(ms,now)=>minutesFormat.format(Math.max(0,Math.floor((now-ms)/60000)))+' min ago';
const clockLabel=(ms,now)=>(dayKey.format(ms)===dayKey.format(now)?'':clockDate.format(ms)+' · ')+clockTime.format(ms)+' ET';
const clockIcon='<span class="update-clock-icon" aria-hidden="true"></span>';
export function snapshotNotice(live,now=Date.now()){
  const stamp=Date.parse(live?.updated);
  if(!Number.isFinite(stamp))return 'Live snapshot unavailable';
  const problems=new Set(Array.isArray(live.missing)?live.missing:[]);
  const parts=[];
  if(now-stamp>=30*60000)parts.push('Live snapshot delayed');
  if(problems.size)parts.push(problems.size===1?'1 feed reported a problem':problems.size+' feeds reported problems');
  return parts.join(' · ');
}

function clock(label,iso,now){
  const ms=Date.parse(iso);
  const value=Number.isFinite(ms)?
    `<time datetime="${new Date(ms).toISOString()}" title="${esc(fullDate.format(ms))}" data-update-clock>${esc(clockLabel(ms,now))}</time><span class="update-age">${elapsed(ms,now)}</span>`:
    '<span class="muted">Timestamp unavailable</span>';
  return `<div class="update-clock">${clockIcon}<div class="update-clock-body"><span class="update-label">${esc(label)}</span><span class="update-value">${value}</span></div></div>`;
}
export function tickHomeClocks(){
  const now=Date.now();
  tickArena(now);
  if(navigator.onLine)void refreshLiveNow();
  for(const time of document.querySelectorAll('[data-update-clock]')){
    const ms=Date.parse(time.dateTime);
    time.textContent=clockLabel(ms,now);
    time.nextElementSibling.textContent=elapsed(ms,now);
  }
  const stamp=document.querySelector('[data-board-date]');
  if(stamp)stamp.textContent=boardDate(now);
  const status=document.querySelector('[data-snapshot-status]');
  const message=snapshotNotice(summary.live,now);
  if(status&&status.textContent!==message){status.textContent=message;status.hidden=!message;}
  return navigator.onLine&&now>=nextCheck?homeLoad():false;
}

function updates(s){
  const slate=summary.live?.updated;
  if(s==='nba'||s==='nfl')return [['Live snapshot',slate],['Ensemble forecast',summary.models?.[s]?.generated_at]];
  if(s==='nhl')return [['Live snapshot',slate]];
  if(s==='mlb')return [['Board generated',summary.yard?.generated_at]];
  if(s==='ufc')return [['Card snapshot',summary.ufc?.updated]];
  return [['Schedule checked',summary.college?.[s]?.updated]];
}
const fact=(k,v)=>v==null||v===''?'':`<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const pickLine=p=>p?`${esc(p.team)} ${pct(p.p)} <span class="muted">vs ${esc(p.opp)}</span>`:null;
// Only the published top forecast belongs here. Team order denotes the pick, never home/away.
export function matchupCard(s,model,now){
  const p=model?.top;
  if(!['nba','nfl'].includes(s)||!Number.isFinite(p?.p)||p.p<0||p.p>1||
    ![p.team,p.opp].every(t=>typeof t==='string'&&/^[A-Z0-9]{2,4}$/.test(t))||p.team===p.opp)return '';
  const field=s==='nba'?'<circle cx="150" cy="70" r="27"/><path d="M150 0v140M0 10H31a65 65 0 0 1 0 120H0M300 10h-31a65 65 0 0 0 0 120h31M0 47h58v46H0M300 47h-58v46h58"/><circle cx="58" cy="70" r="17"/><circle cx="242" cy="70" r="17"/>':
    '<path d="M30 0v140M60 0v140M90 0v140M120 0v140M150 0v140M180 0v140M210 0v140M240 0v140M270 0v140"/><path stroke-width="6" stroke-dasharray="1 5" d="M0 52h300M0 88h300"/>';
  const side=t=>`<span class="club"><span aria-hidden="true">${logo(t,s)}</span>${esc(t)}</span>`;
  const params=new URLSearchParams({match:p.team+'-'+p.opp,issued:model.generated_at||''});
  if(s==='nba'&&model.date)params.set('day',model.date);
  return `<a class="match-print" href="${href(sections[s].home)}?${esc(params.toString())}" style="--pick:${color(p.team,s)};--other:${color(p.opp,s)}">
    <svg viewBox="0 0 300 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="currentColor">${field}</svg>
    <span class="print-label">${s.toUpperCase()} · ${s==='nba'?'Top frozen pick':'Top champion pick'} <span aria-hidden="true">↗</span></span>
    <span class="print-teams">${side(p.team)}<span class="print-prob"><strong>${pct(p.p,1)}</strong>${esc(p.team)} win</span>${side(p.opp)}</span>
    ${clock('Forecast',model.generated_at,now)}</a>`;
}

export function accuracyBoard(report){
  const rows=['nba','nfl'].map(s=>{
    const r=report?.[s];
    if(!Number.isInteger(r?.games)||r.games<30||![r.modelAccuracy,r.marketAccuracy].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return '';
    const cell=v=>`<td style="--rate:${v*100}%">${pct(v,1)}</td>`;
    return `<tr><th scope="row">${s.toUpperCase()} <small>${plural(r.games,'game')}</small></th>${cell(r.modelAccuracy)}${cell(r.marketAccuracy)}</tr>`;
  }).join('');
  return rows?`<table class="accuracy-board"><caption>Winner accuracy <span>Matched games only</span></caption>
    <thead><tr><th scope="col">League</th><th scope="col">GOING</th><th scope="col">Betting favorite</th></tr></thead>
    <tbody>${rows}</tbody></table>`:'';
}
const record=r=>r?.games?`${pct(r.accuracy,1)} <span class="muted">of ${r.games} graded${r.games<30?' · small sample, not a verdict':''}</span>`:null;
const quick={nba:['Ensemble Forecasts','Slate Standouts','All Props','Shot Charts','Suggested Parlays','Parlay Leg Tracker'],nfl:['Ensemble Forecasts','Game Previews','TD Data','Best Plays','Suggested Parlays','NFL Leg Tracker'],nhl:['Game Previews','Line Matchups','Best Plays','Shots'],mlb:['HR Board','Top Plays','Game Scan','Model Record'],
  cbb:['Slate Standouts','Team Stats','Player Leaders'],cwb:['Slate Standouts','Team Stats','Player Leaders'],fbs:['Game Previews','Game Lines','Team Stats'],
  ufc:['Fight Cards','Ensemble Forecasts','Fighter Stats','Fight Lines']};
const link=(s,t)=>{const r=Object.values(menus[s]).flat().find(x=>x[0]===t);return r?`<a class="pill" href="${href(r[1])}">${esc(t)}</a>`:'';};

function facts(s){
  const L=summary.live?.[s]||{},M=summary.models?.[s]||{};
  if(s==='nba')return fact(L.date===today?'Tonight':L.date?dateLabel(L.date,true):'Slate',L.games==null?null:plural(L.games,'game'))+fact('Strongest model pick',pickLine(M.top))+fact('All graded games',record(M.record));
  if(s==='nfl')return fact(L.week?nflWeekName(L.week):'Schedule',L.week==null?'No games on the schedule yet':L.games==null?null:L.left!=null&&L.left<L.games?L.left+' of '+plural(L.games,'game')+' left':plural(L.games,'game'))+fact('Strongest model pick',pickLine(M.top))+fact('All graded games this season',record(M.record));
  if(s==='nhl')return fact(L.date===today?'Tonight':L.date?dateLabel(L.date,true):'Slate',L.games==null?null:plural(L.games,'game'))+fact('Projected lineups posted',L.lineups==null?null:L.lineups+' of '+(L.games*2)+' teams');
  if(s==='ufc'){
    const U=summary.ufc||{};
    return U.event?fact(U.status==='live'?'Live card':U.status==='final'?'Latest result':'Next card',esc(U.event))+
      fact(dateLabel(U.date,true),plural(U.bouts,'bout')):'';
  }
  if(s==='mlb'){
    const Y=summary.yard||{};
    return fact(Y.last_slate?'Last slate':Y.slate_date===today?'Today':'Slate',Y.games==null?null:plural(Y.games,'game')+(Y.last_slate&&Y.slate_date?` <span class="muted">${esc(dateLabel(Y.slate_date,true))}</span>`:''))+
      fact('Hottest bat',Y.top?`${esc(Y.top.name)} <span class="muted">${esc(Y.top.team)} · Heat ${esc(Y.top.heat)}</span>`:null)+
      fact('Heat top 10, season',Y.record?`${pct(Y.record.hr/Y.record.n,1)} <span class="muted">homered (${Y.record.hr} of ${Y.record.n})</span>`:null);
  }
  const C=summary.college?.[s];
  return C?.available?fact(C.date===today?'Today':dateLabel(C.date,true),plural(C.games,'game')):'';
}
const boardDate=now=>new Intl.DateTimeFormat('en-US',{...eastern,weekday:'long',month:'long',day:'numeric'}).format(now);

// Angles still being tested, from the Best Bets board (scripts/best-bets.mjs), each with its evidence level.
export function testingStrip(best){
  if(!best?.counts)return '';
  const kind=k=>(best.tierB||[]).filter(x=>x.kind===k).length;
  const items=[['Book Lag',kind('Book Lag'),2,'up/book-lag.html'],['FBS early lines',kind('Spread')+kind('Total'),1,'fbs/models.html'],
    ...(best.held?.includes('Prop pattern')?[]:[['NFL Prop Pattern',kind('Prop pattern'),1,'long/prop-pattern.html']]),['NFL teaser legs',kind('Teaser leg'),1,'long/teasers.html']];
  return `<section class="testing-strip" aria-labelledby="testing-title"><div class="league-heading"><h2 id="testing-title">Being tested</h2><a class="pill outline" href="${href('best-bets.html')}">See every play and its evidence</a></div>`+
    `<p class="subtle">None of these has beaten the market by more than luck could explain yet.</p><div class="tools">${items.map(([t,c,level,p])=>`<a class="pill outline" href="${href(p)}">${esc(t)}: ${c} open (evidence ${level} of 4)</a>`).join('')}</div></section>`;
}
export function homePage(){
  const now=Date.now();
  const status=snapshotNotice(summary.live,now);
  const doors=Object.entries(sections).filter(([,x])=>inSeason(x)).map(([s,x])=>{
    const name=esc(x.league);
    if(!x.home)return `<article class="door soon" data-door="${s}"><h2 class="door-name">${name}</h2><p class="door-sport">${esc(x.name)} · ${esc(x.sport)}</p><p class="door-soon">Coming soon. Baseball dashboards and models are not built yet.</p></article>`;
    return `<article class="door" data-door="${s}"><h2 class="door-name"><a href="${href(x.home)}">${name}</a></h2><p class="door-sport">${esc(x.name)} · ${esc(x.sport)}</p>`+
      `<dl class="door-facts">${facts(s)||'<div><dt>Today</dt><dd class="muted">No snapshot yet</dd></div>'}</dl><nav class="door-links" aria-label="${esc(x.name)} shortcuts">${quick[s].map(t=>link(s,t)).join('')}</nav>`+
      `<div class="door-updates">${updates(s).map(([label,iso])=>clock(label,iso,now)).join('')}</div></article>`;
  }).join('');
  const introClock=clock('Live snapshot',summary.live?.updated,now);
  const day=dateKey(new Date(now));
  return `<div data-live-now>${liveBanner(liveNow.games)}</div><section class="going-intro desk"><div class="board-intro"><div class="day-stamp" data-board-date>${boardDate(now)}</div>
      <div><h1 class="going-title">The <span>Playbook</span></h1>
      <p class="going-lede">Sports forecasts and prop research, each graded in public against the betting price.</p></div></div>${arena(summary,day)}<div class="desk-tools">
      <div class="board-actions"><button type="button" class="pill primary prop-launch" data-act="explore" data-v="props">Player props <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg></button><a class="pill" href="${href('up/suggested-parlays.html')}">NBA parlays</a><a class="pill" href="${href('long/suggested-parlays.html')}">NFL parlays</a><a class="pill" href="${href('tracker.html')}">Pick tracker</a></div><div class="going-update">${introClock}<p class="tiny" data-snapshot-status ${status?'':'hidden'}>${esc(status)}</p></div></div></section>`+
    testingStrip(summary.best)+`<div class="league-heading"><h2>Sports</h2><button type="button" data-act="explore" class="pill outline">Find any tool ↗</button></div><div class="doors">${doors}</div>`+
    `<div class="match-prints">${['nba','nfl'].map(s=>matchupCard(s,summary.models?.[s],now)).join('')}</div>`+
    `<div class="home-actions"><a class="going-ladders-home" href="${href('ladders/')}"><span><strong>GOING Ladders</strong><span>Custom cash goals, deadlines, and wager tracking</span></span><b>Open ladders <span aria-hidden="true">↗</span></b></a>`+
    (christmasOpen(day)?`<a class="christmas-home" href="${href(christmasLadder.path)}"><span><strong>Christmas Ladder</strong><span>Daily singles and parlays through Dec. 25</span></span><b>Starts at $40 <span aria-hidden="true">↗</span></b></a>`:'')+
    '</div>'+
    accuracyBoard(summary.market)+whatsNew();
}
