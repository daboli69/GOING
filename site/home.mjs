// GOING landing: one door per sport, each carrying today's real slate and model numbers.
import {gtaVisible} from './gta-event.mjs';
import {sections,menus,href,christmasLadder} from './config.mjs';
import {esc,get,dataURL,pct,dateKey,dateLabel,today,sportWordmark} from './ui.mjs';

let summary={},nextCheck=0,loading=null;
export async function homeLoad(){
  if(loading)return loading;
  const feeds={live:'live/manifest.json',models:'models/summary.json',yard:'yard/summary.json',
    college:'college/summary.json',ufc:'fights/summary.json',tracker:'tracker/index.json',goal:'tracker/goal-record.json'};
  if(gtaVisible())feeds.gta='gta-special-status.json';
  nextCheck=(Math.floor(Date.now()/60000)+5)*60000;
  loading=Promise.all(Object.entries(feeds).map(async ([key,path])=>[key,await get(dataURL(path),null)]))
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
  for(const time of document.querySelectorAll('[data-update-clock]')){
    const ms=Date.parse(time.dateTime);
    time.textContent=clockLabel(ms,now);
    time.nextElementSibling.textContent=elapsed(ms,now);
  }
  const featured=document.querySelector('[data-gta-featured]');
  if(featured&&!gtaVisible(now,summary.gta))featured.hidden=true;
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
const record=r=>r?.games?`${pct(r.accuracy,1)} <span class="muted">of ${r.games} graded</span>`:null;
const quick={nba:['Ensemble Forecasts','Slate Standouts','All Props','Shot Charts','Suggested Parlays'],nfl:['Ensemble Forecasts','Game Previews','TD Data','Best Plays'],nhl:['Game Previews','Line Matchups','Best Plays','Shots'],mlb:['HR Board','Top Plays','Game Scan','Model Record'],
  cbb:['Slate Standouts','Team Stats','Player Leaders'],cwb:['Slate Standouts','Team Stats','Player Leaders'],fbs:['Game Previews','Game Lines','Team Stats'],
  ufc:['Fight Cards','Ensemble Forecasts','Fighter Stats','Fight Lines']};
const link=(s,t)=>{const r=Object.values(menus[s]).flat().find(x=>x[0]===t);return r?`<a class="pill" href="${href(r[1])}">${esc(t)}</a>`:'';};

function facts(s){
  const L=summary.live?.[s]||{},M=summary.models?.[s]||{};
  if(s==='nba')return fact(L.date===today?'Tonight':L.date?dateLabel(L.date,true):'Slate',L.games==null?null:plural(L.games,'game'))+fact('Strongest model pick',pickLine(M.top))+fact('Model record',record(M.record));
  if(s==='nfl')return fact(L.week?'Week '+L.week:'Week',L.games==null?null:plural(L.games,'game'))+fact('Strongest model pick',pickLine(M.top))+fact('Model record this season',record(M.record));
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
// What each part of the suite covers, in one line.
const blurbs={nba:'Ensemble forecasts, props, matchups and parlays',nfl:'Ensemble forecasts, previews, TD data and best plays',
  nhl:'Game forecasts, props, promos and line matchups',mlb:'HR board, top plays and game scans',cbb:'Slate standouts, team stats and leaders',
  cwb:'Slate standouts, team stats and leaders',fbs:'Game previews, lines and team stats',ufc:'Fight cards, ensemble forecasts and fighter stats'};
const tile=(value,label,note='')=>`<div class="stat-tile"><strong>${value}</strong><span>${esc(label)}</span>${note?`<small>${note}</small>`:''}</div>`;
const count=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—';
const chevron='<span class="chev" aria-hidden="true">›</span>';
function todayLine(s){
  const L=summary.live?.[s]||{};
  if(s==='nba'||s==='nhl')return L.games==null?'':(L.date===today?'Tonight':L.date?dateLabel(L.date,true):'Slate')+' · '+plural(L.games,'game');
  if(s==='nfl')return L.games==null?'':(L.week?'Week '+L.week:'This week')+' · '+plural(L.games,'game');
  if(s==='ufc'){const U=summary.ufc||{};return U.event?(U.status==='live'?'Live: ':'Next: ')+U.event:'';}
  if(s==='mlb'){const Y=summary.yard||{};return Y.games==null?'':(Y.last_slate?'Last slate':'Today')+' · '+plural(Y.games,'game');}
  const C=summary.college?.[s];return C?.available&&C.games?(C.date===today?'Today':dateLabel(C.date,true))+' · '+plural(C.games,'game'):C?.available?'No games today':'';
}
function recordRows(){
  const M=summary.models||{},Y=summary.yard||{},E=summary.goal?.ensemble;
  const rows=[];
  for(const [s,label] of [['nba','NBA'],['nfl','NFL']]){const r=M[s]?.record;if(r?.games)rows.push([s,label,'Ensemble · game winners',count(r.games),pct(r.accuracy,1)]);}
  if(E)rows.push(['nhl','NHL','Ensemble · game winners',count(E.games?.n),E.games?.n?pct(E.games.accuracy,1):'Collecting']);
  if(Y.record?.n)rows.push(['mlb','MLB','Heat top 10 · homered',count(Y.record.n),pct(Y.record.hr/Y.record.n,1)]);
  return rows;
}
export function homePage(){
  const now=Date.now(),day=dateKey(new Date(now));
  const status=snapshotNotice(summary.live,now),M=summary.models||{},T=summary.tracker||{};
  const ms=Date.parse(summary.live?.updated);
  const live=`<div class="live-chip"><span class="dot" aria-hidden="true"></span><span>Live snapshot</span>${Number.isFinite(ms)?`<time datetime="${new Date(ms).toISOString()}" title="${esc(fullDate.format(ms))}" data-update-clock>${esc(clockLabel(ms,now))}</time><span class="update-age">${elapsed(ms,now)}</span>`:'<span class="muted">unavailable</span>'}</div>`+
    `<p class="tiny" data-snapshot-status ${status?'':'hidden'}>${esc(status)}</p>`;
  const acc=s=>{const r=M[s]?.record;return r?.games?tile(pct(r.accuracy,1),s.toUpperCase()+' model accuracy',`${count(r.games)} graded games`):tile('—',s.toUpperCase()+' model accuracy','No graded games yet');};
  const tiles=`<section class="stat-row" aria-label="Record">${acc('nba')+acc('nfl')+tile(count(T.picks),'Tracked picks',T.graded!=null?count(T.graded)+' graded':'')+tile(count(T.pending),'Awaiting results',T.updated?'Tracker updated '+esc(clockLabel(Date.parse(T.updated),now)):'')}</section>`;
  const suite=Object.entries(sections).map(([s,x])=>{
    const line=todayLine(s);
    return x.home?`<a class="suite-card" data-door="${s}" href="${href(x.home)}"><span class="suite-text"><span class="suite-name">${sportWordmark(x)}</span><span class="suite-sub">${esc(x.league)} · ${esc(blurbs[s]||x.sport)}</span>${line?`<span class="suite-today">${esc(line)}</span>`:''}</span>${chevron}</a>`:
      `<div class="suite-card soon" data-door="${s}"><span class="suite-text"><span class="suite-name">${sportWordmark(x)}</span><span class="suite-sub">${esc(x.league)} · Coming soon</span></span></div>`;
  }).join('');
  const records=recordRows();
  const recordBox=`<section class="home-panel"><div class="home-panel-head"><h2>Model records</h2><a class="more" href="${href('tracker.html')}">Pick Tracker ${chevron}</a></div>`+
    (records.length?`<div class="tablewrap"><table class="board home-table"><thead><tr><th class="left">League</th><th class="left">Model</th><th>Graded</th><th>Record</th></tr></thead><tbody>${records.map(([s,l,m,n,a])=>`<tr><td><span class="league-tag" data-door="${s}">${esc(l)}</span></td><td class="left">${esc(m)}</td><td>${n}</td><td>${a}</td></tr>`).join('')}</tbody></table></div>`:'<p class="subtle">Records appear once games are graded.</p>')+
    `<p class="tiny">Accuracy is the share of graded games where the model’s favorite won. MLB counts how often a top-10 Heat bat homered.</p></section>`;
  const ladders=[];
  if(day>=christmasLadder.start&&day<=christmasLadder.end)ladders.push(`<a class="ladder-row" href="${href(christmasLadder.path)}"><span><strong>Christmas Ladder</strong><small>Daily singles and parlays through Dec. 25</small></span><b>From $40 ${chevron}</b></a>`);
  ladders.push(`<a class="ladder-row" href="${href('ladders/')}"><span><strong>GOING Ladders</strong><small>Custom cash goals, deadlines and wager tracking</small></span>${chevron}</a>`);
  if(gtaVisible(now,summary.gta))ladders.push(`<a class="ladder-row" href="${href('gta6-special.html')}" data-gta-featured><span><strong>GTA 6 Special</strong><small>Featured research</small></span>${chevron}</a>`);
  const ladderBox=`<section class="home-panel"><div class="home-panel-head"><h2>Ladders and specials</h2></div>${ladders.join('')}</section>`;
  return `<section class="home-hero"><div class="hero-copy"><p class="eyebrow">The GOING playbook</p><h1>Models, research and a public record for every pick.</h1>`+
    `<p class="lede">Forecasts and matchup research for the NBA, NFL, NHL, MLB, UFC and college sports. Every pick the site shows is recorded before the game and graded after it.</p>`+
    `<div class="hero-actions"><a class="pill primary" href="#suite">Explore the suite</a><a class="pill outline" href="${href('tracker.html')}">Pick Tracker</a></div></div><div class="hero-side">${live}</div></section>`+
    tiles+`<section class="suite" id="suite"><div class="home-panel-head"><h2>The GOING suite</h2></div><div class="suite-grid">${suite}</div></section>`+
    `<div class="home-split">${recordBox}${ladderBox}</div>`;
}
