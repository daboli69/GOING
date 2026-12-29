import {esc,logo,logoURL,color,dateKey,teamName} from './ui.mjs';
import {href} from './config.mjs';
import {kickoff} from './nfl-availability.mjs';
import {liveScore} from './live-now.mjs';

const paths={nfl:'long/game-previews.html',nba:'up/matchup-keys.html',nhl:'goal/'};
const time=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
let selected='',league='';
export function slateRows(feeds,day){
  const unique=new Map();
  for(const sport of Object.keys(paths)){
    const rows=feeds[sport+'Games'];
    if(!Array.isArray(rows))continue;
    for(const g of rows){
      if(!g||!g.id||![g.a,g.h].every(t=>typeof t==='string'&&/^[A-Z0-9]{2,4}$/.test(t))||g.a===g.h)continue;
      if(sport==='nfl'&&g.date!==day)continue;
      const start=Date.parse(sport==='nfl'?kickoff(g.date,g.time):g.iso);
      if(!Number.isFinite(start)||dateKey(new Date(start))!==day)continue;
      const key=sport+'-'+g.id;
      unique.set(key,{...g,sport,start,key});
    }
  }
  return [...unique.values()].sort((a,b)=>a.start-b.start);
}
const lamps=Array.from({length:26},(_,i)=>`<rect x="${i*48}" y="${Math.round(103-60*((i-12.5)/12.5)**2)}" width="12" height="3" rx="1"/>`).join('');
const stadium=`<svg class="stadium" viewBox="0 0 1200 350" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <pattern id="crowd" width="23" height="10" patternUnits="userSpaceOnUse"><path stroke="#daeaff" d="M2 3h2m7 1h1m5 4h2M4 9h1"/><path stroke="#fff7" d="M7 1h1m14 2h1m-12 5h1"/></pattern>
    <linearGradient id="deck" x2="0" y2="1"><stop stop-color="#050812" stop-opacity=".08"/><stop offset="1" stop-color="#02060c" stop-opacity=".95"/></linearGradient>
    <path id="bulb" d="M0 0h32m-32 5h32m-32 5h32" stroke="white" stroke-width="3" stroke-dasharray="3 2"/>
  </defs>
  <path fill="url(#crowd)" opacity=".45" d="M0 55 Q600 173 1200 55V280H0Z"/>
  <path stroke="#05091088" stroke-width="24" fill="none" d="M0 130Q600 214 1200 130"/>
  <path stroke="#ffffff50" stroke-width="1" fill="none" d="M0 47Q600 165 1200 47M0 120Q600 204 1200 120M0 138Q600 222 1200 138"/>
  <g fill="white" opacity=".8">${lamps}</g>
  <g class="arena-lamps">${[50,90,130,170,998,1038,1078,1118].map(x=>`<use href="#bulb" transform="translate(${x} ${Math.round(18+Math.min(x,1200-x)*.17)}) rotate(${x<600?10:-10})"/>`).join('')}</g>
  <path fill="#0b1c20" d="M0 242Q600 212 1200 242V350H0Z"/>
  <path stroke="#c1eae550" fill="none" d="M0 242Q600 212 1200 242M0 273H1200M0 325H1200${Array.from({length:17},(_,i)=>'M'+(200+50*i)+' 232L'+(i*170-760)+' 350').join('')}"/>
  <path fill="url(#deck)" d="M0 0H1200V350H0Z"/>
</svg>`;
export function startLabel(start,now=Date.now()){
  const minutes=Math.ceil((start-now)/60000);
  if(minutes<=0)return 'Scheduled start · ET';
  return 'Starts in '+(minutes>=60?Math.floor(minutes/60)+'h ':'')+minutes%60+'m';
}
export function tickArena(now){
  const counter=document.querySelector('[data-arena-start]');
  if(!counter)return;
  const start=Number(counter.dataset.arenaStart);
  counter.textContent=startLabel(start,now);
  // An NBA game that is being played shows its score and opens NBA Live.
  const live=counter.dataset.arenaTeams&&liveScore(...counter.dataset.arenaTeams.split('|'));
  if(live){
    const info=counter.closest('.arena-info'), go=info.querySelector('a');
    info.querySelector('strong').textContent=`${live.sa}–${live.sh}`;
    counter.textContent='Live · '+(live.detail||'now');
    go.href=href('up/live.html');go.innerHTML='Open NBA Live <span aria-hidden="true">↗</span>';
  }
  for(const x of document.querySelectorAll('.arena-rail [data-arena-teams]')){const g=liveScore(...x.dataset.arenaTeams.split('|'));if(g){x.textContent=`Live ${g.sa}–${g.sh}`;x.classList.add('on-air');}}
  if(now>=start)document.querySelector('.arena-field')?.remove();
}
function face(g){
  const {a,h,sport:s,start}=g;
  const crest=t=>{
    const src=logoURL(t,s);
    return `<img alt="" src="${esc(src)}" ${s==='nhl'?'':`srcset="${esc(src.replace('w=96&h=96','w=360&h=360'))} 1x"`} data-fail>`;
  };
  const club=t=>`<div class="arena-club">${crest(t)}<b>${esc(teamName(t,s))}</b></div>`;
  const url=href(paths[s])+'?game='+encodeURIComponent(g.id);
  const [clock,period]=time.format(start).split(/\s+/);
  return `<div class="arena-scene" style="--visitor:${color(a,s)};--host:${color(h,s)}">
    ${stadium}<div class="arena-lights"></div>
    ${club(a)}<div class="arena-info">
      <small>${s.toUpperCase()}${s==='nfl'&&g.week?' / Week '+esc(g.week):''}</small>
      <strong>${clock}<em> ${period} ET</em></strong>
      <span class="arena-count" data-arena-start="${start}" ${s==='nba'?`data-arena-teams="${esc(a+'|'+h)}"`:''}>${startLabel(start)}</span>
      <a href="${url}" class="pill primary">${s==='nba'?'Matchup keys':'Game preview'} <span aria-hidden="true">↗</span></a>
    </div>${club(h)}
    <div class="arena-venue">${s==='nfl'?`<a class="arena-map" href="${url}&amp;view=map"><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 4h12m-6 6h12M1 16h9"/></svg> Matchup map</a>${start>Date.now()?`<a class="arena-field" href="${url}&amp;view=field">Matchup field →</a>`:''}`:''}<span>${esc(g.venue||a+' at '+h)}</span></div>
  </div>`;
}
function content(rows){
  const games=rows.filter(g=>g.sport===league);
  const i=Math.max(0,games.findIndex(g=>g.key===selected));
  const game=games[i];
  const step=(d,label)=>`<button type="button" data-act="arena" data-v="${d}" aria-label="${label}" ${games.length<2?'disabled':''}>${d==='next'?'›':'‹'}</button>`;
  return `<div class="arena-controls"><div>${Object.keys(paths).filter(s=>rows.some(g=>g.sport===s)).map(s=>
    `<button type="button" data-act="arena" data-v="${s}" aria-pressed="${league===s}">${s.toUpperCase()} <span>${rows.filter(g=>g.sport===s).length}</span></button>`).join('')}</div>
    <div>${step('prev','Previous game')}${step('next','Next game')}</div></div>
    <div aria-live="polite" aria-atomic="true">${face(game)}</div>
    <div class="arena-rail">${games.map(g=>`<button type="button" data-act="arena" data-v="${esc(g.key)}" aria-pressed="${g===game}">
      <span ${g.sport==='nba'?`data-arena-teams="${esc(g.a+'|'+g.h)}"`:''}>${time.format(g.start)} ET</span><b>${logo(g.a,g.sport)}${esc(g.a)} <i>@</i> ${logo(g.h,g.sport)}${esc(g.h)}</b></button>`).join('')}</div>`;
}
let menu=[];
// A game being played comes first, then the next one to start.
const opening=rows=>(rows.find(g=>g.sport==='nba'&&liveScore(g.a,g.h))||rows.find(g=>g.start>Date.now()))?.key||'';
export function arena(feeds,day){
  menu=slateRows(feeds,day);
  if(!menu.length)return '';
  if(!menu.some(g=>g.sport===league))league=(menu.find(g=>g.key===opening(menu))||menu[0]).sport;
  if(!menu.some(g=>g.key===selected&&g.sport===league))selected=opening(menu.filter(g=>g.sport===league));
  return `<section class="arena" aria-label="Today's matchups">${content(menu)}</section>`;
}
export function switchGame(value){
  const root=document.querySelector('.arena');
  if(!root||!menu.length)return;
  const games=menu.filter(g=>g.sport===league);
  const i=Math.max(0,games.findIndex(g=>g.key===selected));
  if(menu.some(g=>g.sport===value)){
    if(league===value)return;
    league=value;
    selected=opening(menu.filter(g=>g.sport===league));
  }else if(value==='prev'||value==='next')selected=games[(i+(value==='prev'?-1:1)+games.length)%games.length].key;
  else selected=value;
  const offset=root.querySelector('.arena-rail').scrollLeft;
  root.innerHTML=content(menu);
  tickArena(Date.now());
  const rail=root.querySelector('.arena-rail'),item=rail.querySelector('[aria-pressed=true]');
  rail.scrollLeft=offset;
  if(item.offsetLeft<rail.scrollLeft||item.offsetLeft+item.offsetWidth>rail.scrollLeft+rail.clientWidth)
    rail.scrollLeft=item.offsetLeft-(rail.clientWidth-item.offsetWidth)/2;
  Array.from(root.querySelectorAll('button')).find(x=>x.dataset.v===value)?.focus({preventScroll:true});
}

// Keep vertical scrolling, pinching and link taps native.
if(typeof document!=='undefined'){
  let start;
  document.addEventListener('touchstart',e=>{
    start=e.touches.length===1&&e.target.closest('.arena-scene')&&!e.target.closest('a')?e.touches[0]:null;
  },{passive:true});
  document.addEventListener('touchcancel',()=>{start=null;},{passive:true});
  document.addEventListener('touchend',e=>{
    if(!start)return;
    const end=e.changedTouches[0],dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>Math.max(45,2*Math.abs(dy)))switchGame(dx<0?'next':'prev');
  },{passive:true});
}
