// GOING landing: one door per sport, each carrying today's real slate and model numbers.
import {nflWeekName} from './season.mjs';
import {whatsNew} from './updates.mjs';
import {arena,slateRows,tickArena} from './arena.mjs';
import {homeParlay} from './home-parlay.mjs';
import {homePicks,loadPicks,picksLine,setPickGames,tickPicks} from './tonight-picks-view.mjs';
import {sections,menus,href,christmasLadder,christmasOpen,inSeason} from './config.mjs';
import {logo,color,esc,get,dataURL,pct,dateKey,dateLabel,today} from './ui.mjs';

let summary={},nextCheck=0,loading=null;
export async function homeLoad(){
  if(loading)return loading;
  const feeds={live:'live/manifest.json',models:'models/summary.json',market:'models/market-compare.json',yard:'yard/summary.json',
    college:'college/summary.json',ufc:'fights/summary.json',best:'best-bets.json'};
  void loadPicks().catch(()=>null);   // drawn when it arrives; the page never waits for it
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
const eastern={timeZone:'America/New_York'};
const clockTime=new Intl.DateTimeFormat('en-US',{...eastern,hour:'numeric',minute:'2-digit'});
const clockDate=new Intl.DateTimeFormat('en-US',{...eastern,month:'short',day:'numeric'});
const fullDate=new Intl.DateTimeFormat('en-US',{...eastern,year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortGeneric'});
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
  tickArena(now);tickPicks(now);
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
    <span class="print-label">${s.toUpperCase()} · Strongest model pick <span aria-hidden="true">→</span></span>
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
  return rows?`<table class="accuracy-board"><caption>Winner Accuracy <span>Only games with a saved betting price</span></caption>
    <thead><tr><th scope="col">League</th><th scope="col">GOING</th><th scope="col">Betting favorite</th></tr></thead>
    <tbody>${rows}</tbody></table>`:'';
}
const record=r=>r?.games?`${pct(r.accuracy,1)} <span class="muted">of ${r.games} graded${r.games<30?' · small sample, not a verdict':''}</span>`:null;
const doors={nba:['Ensemble Forecasts','Book Lag','All Props','Suggested Parlays','Trends','Fanatics NBA Jackpot'],nfl:['Ensemble Forecasts','Book Lag','Receiving','Suggested Parlays','Trends','Fanatics TD Jackpot'],nhl:['Game Previews','Line Matchups','Best Plays','Shots'],mlb:['HR Board','Top Plays','Game Scan','Model Record'],
  cbb:['Winner Forecasts','Ensemble Forecasts','Team Stats','Player Leaders'],cwb:['Slate Standouts','Team Stats','Player Leaders'],fbs:['Game Previews','Game Lines','Team Stats'],
  ufc:['Fight Cards','Ensemble Forecasts','Fighter Stats','Fight Lines']};
// The page's short name on a card, where the menu's own name is longer or one tab of several.
const short={'All Props':'Player Props',Receiving:'Player Props','Ensemble Forecasts':'Forecasts','Fanatics NBA Jackpot':'Jackpot','Fanatics TD Jackpot':'TD Jackpot'};
export const homeLinks=s=>doors[s].map(t=>[t,Object.values(menus[s]).flat().find(x=>x[0]===t)?.[1]]);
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

// Tonight's Book Lag picks, NBA and NFL, with how many are still open.
export function lagStrip(best,now=Date.now()){
  const one=(s,day,path)=>{
    const x=best?.lag?.[s];if(!x)return '';
    const open=x.open.filter(t=>Date.parse(t)>now).length, done=x.won+x.lost;
    return `<a class="lag-count" href="${href(path)}"><b>${s.toUpperCase()}</b><span><strong>${x.n}</strong> ${x.n===1?'pick':'picks'} ${day}</span><span>${open} open now${done?` · ${x.won} hit, ${x.lost} missed`:''}</span></a>`;
  };
  const html=one('nba','today','up/book-lag.html')+one('nfl','this week','long/book-lag.html');
  return html?`<section class="lag-strip" aria-labelledby="lag-title"><h2 id="lag-title">Book Lag picks</h2><div>${html}</div></section>`:'';
}
// Angles still being tested, from the Best Bets board (scripts/best-bets.mjs), each with its evidence level.
export function testingStrip(best){
  if(!best?.counts)return '';
  const kind=k=>(best.tierB||[]).filter(x=>x.kind===k).length;
  const items=[['Book Lag',kind('Book Lag'),2,'up/book-lag.html'],['FBS early lines',kind('Spread')+kind('Total'),1,'fbs/models.html'],
    ...(best.held?.includes('Prop pattern')?[]:[['NFL Prop Pattern',kind('Prop pattern'),1,'long/prop-pattern.html']]),['NFL teaser legs',kind('Teaser leg'),1,'long/teasers.html']];
  return `<section class="testing-strip" aria-labelledby="testing-title"><div class="league-heading"><h2 id="testing-title">Being tested</h2><a class="pill outline" href="${href('best-bets.html')}">See every play and its evidence</a></div>`+
    `<p class="subtle">None of these has shown a profit that luck could not explain. Book Lag has beaten the final price.</p><div class="tools">${items.map(([t,c,,p])=>`<a class="pill outline" href="${href(p)}">${esc(t)}: ${c} open</a>`).join('')}</div></section>`;
}
export function homePage(){
  const now=Date.now(), status=snapshotNotice(summary.live,now), day=dateKey(new Date(now));
  const links=s=>homeLinks(s).map(([title,path])=>`<a class="pill" href="${href(path)}">${esc(['nba','nfl'].includes(s)?short[title]??title:title)}</a>`).join('');
  const card=(s,x)=>`<article class="door" data-door="${s}"><h2 class="door-name"><a href="${href(x.home)}">${esc(x.league)}</a></h2><p class="door-sport">${esc(x.name)} · ${esc(x.sport)}</p>`+
    `<dl class="door-facts">${facts(s)||'<div><dt>Today</dt><dd class="muted">No snapshot yet</dd></div>'}</dl><nav class="door-links" aria-label="${esc(x.name)} shortcuts">${links(s)}</nav>`+
    `<div class="door-updates">${updates(s).map(([label,iso])=>clock(label,iso,now)).join('')}</div></article>`;
  const open=Object.entries(sections).filter(([,x])=>x.home&&inSeason(x)), main=open.filter(([s])=>s==='nba'||s==='nfl'), rest=open.filter(([s])=>s!=='nba'&&s!=='nfl');
  const go=(path,text,cls='')=>`<a class="pill ${cls}" href="${href(path)}">${text}</a>`;
  setPickGames(()=>summary.nbaGames&&summary.nflGames?slateRows({nbaGames:summary.nbaGames,nflGames:summary.nflGames},dateKey()):null);
  return `<section class="going-intro desk"><div class="board-intro"><div class="day-stamp" data-board-date>${boardDate(now)}</div>
      <div><h1 class="going-title">The <span>Playbook</span></h1>
      <p class="going-lede">Sports forecasts and prop research, graded in public, against the betting price when there is one.</p></div></div>${picksLine()}${arena(summary,day)}<div class="desk-tools">
      <div class="board-actions">${go('tonight.html','Tonight','primary')}<a class="pill" href="#build-parlay" data-act="safeGo">Build a parlay</a>${go('up/injury-news.html','Injury news')}${go('tracker.html?f.window=Today','Today’s results')}</div><div class="going-update">${clock('Live snapshot',summary.live?.updated,now)}<p class="tiny" data-snapshot-status ${status?'':'hidden'}>${esc(status)}</p></div></div></section>`+
    homePicks()+homeParlay()+lagStrip(summary.best,now)+
    `<div class="match-prints">${['nba','nfl'].map(s=>matchupCard(s,summary.models?.[s],now)).join('')}</div>`+
    `<div class="doors">${main.map(x=>card(...x)).join('')}</div>`+whatsNew(1)+
    `<div class="league-heading"><h2>More sports</h2><button type="button" data-act="explore" class="pill outline">Find any tool →</button></div><div class="doors">${rest.map(x=>card(...x)).join('')}</div>`+
    accuracyBoard(summary.market)+testingStrip(summary.best)+
    `<div class="home-actions"><a class="going-ladders-home" href="${href('ladders/')}"><span><strong>GOING Ladders</strong><span>Custom cash goals, deadlines, and wager tracking</span></span><b>Open ladders <span aria-hidden="true">→</span></b></a>`+
    (christmasOpen(day)?`<a class="christmas-home" href="${href(christmasLadder.path)}"><span><strong>Christmas Ladder</strong><span>Daily singles and parlays through Dec. 25</span></span><b>Starts at $40 <span aria-hidden="true">→</span></b></a>`:'')+
    '</div>';
}
