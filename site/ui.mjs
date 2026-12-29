import {bet as slipBet,bookMark} from './bet-slip.mjs';
import {nbaName} from './nba-names.mjs';
import { footers,nflTeams,nhlColors,mlbTeams,sections,BASE } from './config.mjs';
import {round,pct} from './math.mjs';
import {unpackRows} from './columns.mjs';
import {seasonFor,nflWeekName} from './season.mjs';
// For ten minutes after a code deploy a browser can hold the old page while the server sends new modules. Two builds then
// load side by side, each with its own state, and a page can fail to draw. The page names its build in the app.mjs
// address and every module knows its own, so a difference means the page is old: fetch it again, once per new build.
export function reloadStalePage(own=import.meta.url,doc=globalThis.document,storage=()=>sessionStorage,reload=()=>location.reload()){
  const version=url=>/[?&]v=(\w+)/.exec(url||'')?.[1], mine=version(own), page=version(doc?.querySelector?.('script[src*="app.mjs"]')?.src);
  if(!mine||!page||mine===page)return false;
  try{
    if(storage().getItem('going-reloaded')===mine)return false;
    storage().setItem('going-reloaded',mine);
  }catch{return false;}   // without storage a reload could repeat forever
  reload();
  return true;
}
reloadStalePage();
export const esc=(v='')=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const $=q=>document.querySelector(q);
export function sportWordmark(section,alt=section.name){
  const word=section.word.toLowerCase();
  return `<img class="going-wordmark sport-wordmark" src="${BASE}brand/going-${word}.svg" width="912" height="100" alt="${esc(alt)}">`;
}
// Building a formatter costs far more than using one, and long tables format hundreds of dates.
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const easternTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const plainTime=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',hour:'numeric',minute:'2-digit'});
const labelFormat=[false,true].map(short=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:short?'short':'long',month:short?'short':'long',day:'numeric'}));
export const dateKey=(d=new Date())=>dayFormat.format(d);
export const today=dateKey();
export const dateAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
export const dateLabel=(d,short=false)=>!d?'':labelFormat[+!!short].format(new Date(d+'T12:00:00Z'));
export const gameDay=g=>g?.date|| (g?.iso?dateKey(new Date(g.iso)):today);
export const et=(g)=>g?.tbd?'Time TBD':g?.iso?easternTime.format(new Date(g.iso)):g?.time?plainTime.format(new Date('2000-01-01T'+g.time+':00Z')):'TBD';
export const final=g=>g&&(['OFF','FINAL'].includes(g.status)||(!g.status&&g.sa!=null&&g.sh!=null));
export const liveGame=g=>['LIVE','CRIT'].includes(g?.status);
export const current={
  day:today,week:null,year:seasonFor('nfl',today),
  hoops:seasonFor('nba',today),ice:seasonFor('nhl',today),
  data:{},games:[],odds:[],injuries:{},game:null,route:null,f:{},sort:null,loaded:false
};
export const gamesFor=t=>current.games.find(g=>g.a===t||g.h===t);
export const teamName=(t,s=current.route.sport)=>s==='nfl'?nflTeams[t]?.[0]||t:s==='mlb'?mlbTeams[t]?.[0]||t:current.data?.teams?.[t]?.[0]||t;
// ESPN palette from the 2026–27 NBA team archive for lightweight pages without a roster.
const nbaPalette={ATL:'c8102e',BKN:'000000',BOS:'008348',CHA:'008ca8',CHI:'ce1141',CLE:'860038',DAL:'0064b1',DEN:'0e2240',DET:'1d428a',GS:'fdb927',HOU:'ce0e2d',IND:'0c2340',LAC:'12173f',LAL:'552583',MEM:'5d76a9',MIA:'98002e',MIL:'00471b',MIN:'266092',NO:'0a2240',NY:'1d428a',OKC:'007ac1',ORL:'0150b5',PHI:'1d428a',PHX:'29127a',POR:'e03a3e',SA:'000000',SAC:'5a2d81',TOR:'d91244',UTAH:'4e008e',WSH:'e31837'};
export const color=(t,s=current.route.sport)=>{
  const c=s==='nfl'?nflTeams[t]?.[1]:s==='nhl'?nhlColors[t]:s==='mlb'?mlbTeams[t]?.[2]:s==='nba'?(current.route?.sport==='nba'?current.data?.teams?.[t]?.[2]:null)??nbaPalette[t]:current.data?.teams?.[t]?.[2];
  return '#'+(/^[\da-f]{6}$/i.test(c||'')?c:'657795');
};
// Navy logos that disappear on the dark cards: ESPN keeps a version with a light outline.
const dark={nfl:new Set(['NYG','nyg'])};
export function logoURL(t,s=current.route.sport){
  if(s==='nhl')return 'https://assets.nhle.com/logos/nhl/svg/'+t+(typeof document!=='undefined'&&document.documentElement?.dataset?.theme==='light'?'_light.svg':'_dark.svg');
  if(s==='mlb')return 'https://www.mlbstatic.com/team-logos/team-cap-on-dark/'+(mlbTeams[t]?.[1]??0)+'.svg';
  const code=s==='nfl'?nflTeams[t]?.[2]||t:({WSH:'wsh',UTAH:'utah'}[t]||t);
  return espnLogo(s+(dark[s]?.has(code)?'/500-dark/':'/500/')+(code||'').toLowerCase()+'.png');
}
// ESPN's logo files are 500x500 (about 75 KB each); the largest place GOING shows one is 43px. Its image resizer serves
// the same logo at 96px, about 5 KB, sharp on high-density screens.
export const espnLogo=path=>'https://a.espncdn.com/combiner/i?img=/i/teamlogos/'+path+'&w=96&h=96';
export const logo=(t,s=current.route.sport)=>t?`<img class="team-mark" src="${logoURL(t,s)}" alt="${esc(t)}" loading="lazy" decoding="async" data-fail>`:'';
export const team=(t,verbose=false)=>`<span class="team-inline">${logo(t)} ${esc(verbose?teamName(t):t)}</span>`;
export const teamBanner=(t,sub='')=>`<div class="team-banner" style="--team:${color(t)}">${logo(t)} ${esc(teamName(t))}<span class="right">${esc(sub)}</span></div>`;
export const action=(act,v)=>`data-act="${esc(act)}" data-v="${esc(v)}"`;
export const btn=(t,act,v,cls='')=>`<button type="button" class="pill ${cls}" ${action(act,v)}>${t}</button>`;
export const toggle=(t,k,v,cls='')=>btn(t,'set',k+':'+v,(current.f[k]===v?'on ':'')+cls);
export const toggles=(list,k,cl='')=>list.map(t=>toggle(esc(t),k,t,cl)).join('');
export const select=(label,k,opts,upper=false)=>`<label class="field ${upper?'upper':''}">${esc(label)} <select aria-label="${esc(label||k)}" data-field="${esc(k)}">${opts.map(o=>{const [v,t]=Array.isArray(o)?o:[o,o];return `<option value="${esc(v)}" ${String(current.f[k])===String(v)?'selected':''}>${esc(t)}</option>`;}).join('')}</select></label>`;
export const search=(label='Search players')=>`<input type="search" data-field="search" placeholder="${esc(label)}" aria-label="${esc(label)}" value="${esc(current.f.search||'')}">`;
export const tools=(inner,cls='')=>`<div class="tools ${cls}">${inner}</div>`;
export const info=(text)=>` <button type="button" class="info" aria-label="How to read this" ${action('info',text)}>i</button>`;
// A date as pages keep it ("2026-12-27"), in words: "Dec 27", with the year when it is more than about ten months away.
export const readableDate=(text,now=Date.now())=>text.replace(/(?<![\w/-])\d{4}-\d\d-\d\d(?![\w-])/g,d=>{
  const at=Date.parse(d+'T12:00:00Z');
  return Number.isFinite(at)?new Date(at).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',...(Math.abs(now-at)>300*86400000?{year:'numeric'}:{})}):d;
});
// "GSW@PHX" as readers see it everywhere else: "GS @ PHX".
const shortCodes={GSW:'GS',NYK:'NY',SAS:'SA',NOP:'NO',UTA:'UTAH',WAS:'WSH',PHO:'PHX'};
export const gameName=(g,sport='nba')=>String(g??'').split('@').map(t=>sport==='nba'?shortCodes[t.trim()]??t.trim():t.trim()).join(' @ ');
// The same inside a sentence. "WAS" is Washington's NFL code, so it changes only on NBA pages.
export const gameNames=(text,sport)=>text.replace(/\b([A-Z]{2,4})@([A-Z]{2,4})\b/g,(all,a,h)=>[a,h].map(t=>t==='WAS'&&sport!=='nba'||sport==='nfl'?t:shortCodes[t]??t).join(' @ '));
// A section that starts closed on a phone and open on a computer.
export const fold=(name,html)=>typeof matchMedia==='function'&&matchMedia('(max-width:700px)').matches?`<details class="fold"><summary>${name}</summary>${html}</details>`:html;
export const box=(name,body,help='',cls='')=>`<section class="panel ${cls}">${name?`<h2 class="heading">${name}${help?info(help):''}</h2>`:''}${body}</section>`;
export const plain=(name,body,help='')=>`<section class="flat"><h2>${name}${help?info(help):''}</h2>${body}</section>`;
export const empty=(str)=>`<p class="empty">${esc(str)}</p>`;
export const card=(name,body,cls='')=>`<div class="card ${cls}">${name?`<h3>${name}</h3>`:''}${body}</div>`;
// A team banner and what follows it are one item: left loose, each would take its own grid cell and the banner would stretch.
export const grid=(n,body,cl='')=>`<div class="grid ${['','one','two','three','four','five','six','seven'][n]} ${cl}">${Array.isArray(body)?body.map(x=>typeof x==='string'&&x.startsWith('<div class="team-banner"')?`<div class="team-block">${x}</div>`:x).join(''):body}</div>`;
export const metric=(n,v,sub='',cl='')=>`<div class="metric ${cl}"><small>${n}</small><strong>${v}</strong>${sub?`<span class="tiny">${sub}</span>`:''}</div>`;
export const copyTicket=(title,legs)=>tools(btn('Copy ticket','copyTicket',[title,...legs.map((x,i)=>(i+1)+'. '+x)].join('\n'),'outline'));
export const badge=(s,cls='')=>`<span class="badge ${cls}">${esc(s)}</span>`;
export const cell=(html,cls='',title='')=>({html,cls,title});
export const group=(t,span)=>({t,span});
// A chart cell: the number on a tile from red (0) through tan to green (1).
const ramp=[[0,227,178,182],[.35,228,211,182],[.65,217,231,184],[1,176,227,184]];
export function tile(html,value,t){
  const x=Math.min(1,Math.max(0,Number.isFinite(t)?t:0)), i=Math.max(1,ramp.findIndex(r=>r[0]>=x)), [a,b]=[ramp[i-1],ramp[i]], k=(x-a[0])/(b[0]-a[0]);
  return {html:`<span class="tile" style="background:rgb(${[1,2,3].map(n=>Math.round(a[n]+(b[n]-a[n])*k)).join()})">${html}</span>`,value};
}
// One team's offense against the other's defense, a stat a row. Every color means the same thing: green helps the offense, red helps the
// defense. Rank 1 is the best offense or the best defense. `off` and `def` are {text,rank,note}; a row without ranks is shown without color.
export const ordinal=n=>n==null?'—':n+((n%100>=11&&n%100<=13)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));
export const matchupWord=t=>t==null?'—':t>=.64?'Good':t<=.36?'Tough':'Even';
export const stacked=(value,small)=>`<b>${value}</b><small>${small}</small>`;
export const matchupNote='<p class="tiny matchup-note"><i class="key-good"></i> Helps the offense <i class="key-bad"></i> Helps the defense. 1st is the best offense or the best defense.</p>';
export function matchupTable(a,d,rows,teams){
  const side=(t,name)=>`<span class="matchup-side">${logo(t)}<span>${esc(t)}<br>${name}</span></span>`;
  return table(['Stat',side(a,'Offense'),side(d,'Defense'),'Matchup'],rows.map(({name,off,def,colored=true})=>{
    const last=teams-1, o=off.rank==null?null:1-(off.rank-1)/last, x=def.t??(def.rank==null?null:(def.rank-1)/last), both=o==null||x==null||!colored?null:(o+x)/2;
    const one=(s,t)=>t==null||!colored?stacked(s.text,colored?'Not ranked':ordinal(s.rank)):tile(stacked(s.text,ordinal(s.rank)+(s.note==null?'':' · '+s.note)),s.rank,t);
    return [name,one(off,o),one(def,x),both==null?'—':tile(matchupWord(both),both,both)];
  }),{cls:'compact tiles board-teams matchup',wrap:'fit'});
}
// opts.cards turns each row into a card on a phone, one letter a column (the last letter repeats): T the bet or player, P its price on the
// right, s plain text on the second line, S the number that matters on the right, w half a line with its label, m a small labelled number,
// x only after a tap on Details, - never. A computer shows the same table as before.
const cardWords={T:'title',P:'price',s:'sub',S:'stat',w:'half',m:'meta',x:'extra','-':'none'};
export function table(cols,rows,opts={}){
  const code=opts.cards, slot=i=>code?cardWords[code[Math.min(i,code.length-1)]]:'', details=!!code?.includes('x');
  const names=code?cols.map(h=>String((typeof h==='object'?h.t:h)??'').replace(/<[^>]*>/g,' ').trim()):[];
  const spot=i=>code?` data-card="${slot(i)}" data-label="${names[i]||''}"`:'';
  if(!rows.length)return empty(opts.empty||'No rows match these filters.');
  const sorted=opts.sort?sortRows(rows,opts.sort):rows;
  // opts.limit draws the first rows of a long sorted table and adds a Show more button; sorting still covers every row.
  const limit=opts.limit&&opts.sort?(current.f['rows:'+opts.sort]||opts.limit):Infinity,shown=sorted.length>limit?sorted.slice(0,limit):sorted;
  const more=shown.length<sorted.length?tools(btn(`Show ${Math.min(opts.limit,sorted.length-shown.length)} more`,'moreRows',opts.sort+':'+(limit+opts.limit))+`<span class="subtle">${shown.length} of ${sorted.length}</span>`):'';
  const headers=cols.map((h,i)=>{
    const p=typeof h==='object'?h:{t:h};
    const sortable=opts.sort&&p.t;
    const active=sortable&&current.sort?.table===opts.sort&&current.sort.col===i;
    const aria=active?`aria-sort="${current.sort.desc?'descending':'ascending'}"`:'';
    const arrow=active?` <span aria-hidden="true">${current.sort.desc?'▾':'▴'}</span>`:'';
    const label=sortable?`<button class="sort-heading" type="button" ${action('sort',opts.sort+':'+i)}>${p.t}${arrow}</button>`:p.t;
    return `<th${code&&slot(i)==='none'?' data-card="none"':''} class="${p.cls||''} ${i===0?'left':''}" ${p.span?`colspan="${p.span}"`:''} ${p.style?`style="${p.style}"`:''} ${aria}>${label}</th>`;
  }).join('');
  return `<div class="tablewrap ${opts.wrap||''}"><table class="board ${opts.cls||'standard'}${code?' cards':''}${code&&opts.sort?' sortable':''}"><thead>${opts.groups?`<tr>${opts.groups.map(g=>`<th colspan="${g.span}" class="${g.t?'th-group':''}">${g.t}</th>`).join('')}</tr>`:''}<tr>${headers}</tr>${opts.extra?`<tr>${opts.extra.map(x=>`<th>${x}</th>`).join('')}</tr>`:''}</thead><tbody>${shown.map(r=>{const x=Array.isArray(r)?{cells:r}:r;return `<tr class="${x.cls||''}" ${x.act?action(x.act,x.v):''}>${x.cells.map((c,i)=>typeof c==='object'&&c!==null?`<td class="${c.cls||''}"${spot(i)} ${c.title?`title="${esc(c.title)}"`:''}>${c.html??'—'}</td>`:`<td${spot(i)}>${c??'—'}</td>`).join('')}${details?`<td class="card-details">${btn('Details','rowMore','','outline')}</td>`:''}</tr>`;}).join('')}</tbody></table></div>`+more;
}
function sortRows(rows,name){
  const s=current.sort;if(s?.table!==name)return rows;
  const value=r=>{const x=(r.cells||r)[s.col];const v=x?.value??String(x?.html??x??'').replace(/<[^>]*>/g,' ').trim();
    if(/^\d{4}-\d\d-\d\d/.test(v))return Date.parse(v);   // a date, not the number 2026
    const n=String(v).match(/^[+-]?\d+(?:\.\d+)?/);return n?+n[0]:v;};
  return [...rows].sort((a,b)=>{const x=value(a),y=value(b);return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y)))*(s.desc?-1:1);});
}
// Player photos are shown at 33px, but the sources send 600px (ESPN, ~190 KB) and 3400px (NFL, ~1 MB) originals.
// Both hosts resize on request, so ask for 96px: a few KB each and still sharp on high-density screens.
export function headshot(url){
  if(/^https:\/\/a\.espncdn\.com\/i\/headshots\//.test(url))return 'https://a.espncdn.com/combiner/i?img='+url.slice('https://a.espncdn.com'.length)+'&w=96&h=70';
  const nfl=url.match(/^(https:\/\/static\.www\.nfl\.com\/image\/upload\/)(?:([^/]*f_auto[^/]*)\/)?(.*)$/);
  if(nfl)return nfl[1]+(nfl[2]?nfl[2].replace(/,?w_\d+/,'')+',w_96':'f_auto,q_auto,w_96')+'/'+nfl[3];
  return url;
}
export function person(p,detail=true){
  if(!p)return '—';
  const image=detail&&p.img&&/^https:\/\//.test(p.img)?`<img class="head" src="${esc(headshot(p.img))}" alt="" loading="lazy" decoding="async">`:'';
  const text=image+`<span>${esc(p.name)}${p.team||p.pos?`<small>${p.team?logo(p.team)+' '+esc(p.team):''} ${esc(p.pos||'')}${p.gp!=null?' · '+p.gp+' GP':''}</small>`:''}</span>`;
  return cell(p.id?`<button class="person" ${action('player',p.id)}>${text}</button>`:`<span class="person">${text}</span>`,'player-cell');
}
export function slate(opts={}){
  const {sport:s}=current.route;
  // The forecast pages keep their own day and week, so they pass the label for the games they list.
  const period=opts.period||(s==='nfl'?nflWeekName(current.week||null):dateLabel(current.day,true));
  // GOING YARD shows the one slate hr-board publishes, so there is no day stepping.
  const nav=s==='mlb'?tools(`<span class="period-label">${dateLabel(current.day,true)}</span>${opts.note?`<span class="subtle">${opts.note}</span>`:''}`,'tight'):tools(`<button class="sq" aria-label="Previous ${s==='nfl'?'week':'day'}" ${action('step',-1)}>‹</button><span class="period-label">${period}</span><button class="sq" aria-label="Next ${s==='nfl'?'week':'day'}" ${action('step',1)}>›</button>${opts.date?` <input type="date" data-field="date" aria-label="Pick a day" value="${current.day}">`:''}`,'tight');
  if(opts.navOnly)return nav;
  return box('',nav+`<div class="matchup-row">${current.games.length?current.games.map(g=>{
    const multi=opts.multi&&current.f.multi;
    const on=opts.multi?(multi||[]).includes(g.id):current.game?.id===g.id&&!current.f.allGames;
    const caption=liveGame(g)?(g.sa==null||g.sh==null?'':`${g.sa}–${g.sh} · `)+'Live':s==='nfl'?dateLabel(gameDay(g),true).replace(/, (\w+) (\d+)/,(_,m,d)=>', '+(1+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(m))+'/'+d):final(g)?opts.score?`${g.sa}　　　　　 ${g.sh}`:'Final':liveGame(g)?`${g.sa}–${g.sh} · Live`:et(g);
    const b=opts.primetime&&g.time>='19:00'?badge('Prime Time','g'):opts.tall&&s==='nhl'&&current.lineups?.[g.a]&&current.lineups?.[g.h]?badge('✓ Lineup','g'):'';
    return `<button style="--away:${color(g.a,s)};--home:${color(g.h,s)}" class="game ${opts.tall?'tall ':''}${on?'on':''}" ${action(opts.multi?'multi':'game',g.id)} aria-label="${g.a} @ ${g.h} ${esc(caption)}" aria-pressed="${!!on}"><span class="game-logo">${logo(g.a)}<span>@</span>${logo(g.h)}</span><span>${esc(caption)}</span>${b}</button>`;
  }).join(''):'<span class="subtle">No games on this slate.</span>'}</div>`,'','slate');
}
export function hero(g,forecast=false){
  if(!g)return '';
  const branded=forecast||['nba','nfl','nhl'].includes(current.route?.sport), tag=forecast?'h2':'h1';
  const status=final(g)?'Final':liveGame(g)?'Live':'';
  const scored=status&&g.sa!=null&&g.sh!=null;
  const score=scored?`<span class="game-score">${esc(g.sa)}–${esc(g.sh)}<small>${status}</small></span>`:'<small>at</small>';
  const heading=branded?`<div class="forecast-heading" style="--away:${color(g.a)};--home:${color(g.h)}">
    ${forecast?btn('↑ All games','modelBoard','','outline'):''}
    <${tag}><span>${logo(g.a)}${esc(teamName(g.a))}</span>${score}<span>${logo(g.h)}${esc(teamName(g.h))}</span></${tag}>
  </div>`:`<h1>${logo(g.a)} ${esc(teamName(g.a))} <span class="muted">@</span> ${esc(teamName(g.h))} ${logo(g.h)}</h1>`;
  const result=!branded&&scored?` · ${status}: ${esc(g.a)} ${esc(g.sa)}, ${esc(g.h)} ${esc(g.sh)}`:status&&!scored?' · '+status:'';
  return box('',heading+`<p class="subtle">${dateLabel(gameDay(g))} · ${et(g)} ET${g.tv?' · '+esc(g.tv):''}${result}</p>`,'','matchhero');
}
export const matchup=()=>current.game||{a:current.f.away,h:current.f.home};
export const versus=g=>`${team(g.a)} <span class="muted">@</span> ${team(g.h)}`;
export const oddsNote=(g)=>g?.odds?.provider?'<span class="tiny">Game lines: '+esc(g.odds.provider)+' via ESPN.</span>':'';
export const injuryList=(t,list=current.injuries[teamName(t)]||[])=>{
  return list.length?`<div class="chips">${list.slice(0,24).map(x=>`<span title="${esc(x.detail)}">${badge([x.name,x.pos,x.status].filter(Boolean).join(' · '),/^(out|inactive|injured reserve)$/i.test(x.status||'')?'r':'')}</span>`).join('')}</div>`:'<span class="tiny">No entries on the available report.</span>';
};
// A saved value that is damaged, or not the kind of value the caller expects, counts as not saved.
export function local(k,fallback){
  let v;
  try{v=JSON.parse(localStorage.getItem('suite:'+k))??fallback;}catch{return fallback;}
  if(Array.isArray(fallback))return Array.isArray(v)?v.filter(x=>x!=null):fallback;
  return fallback&&typeof fallback==='object'&&(typeof v!=='object'||Array.isArray(v))?fallback:v;
}
// keep throws when the browser blocks storage or it is full, for callers with their own message. store says so once and carries on.
export function keep(k,v){localStorage.setItem('suite:'+k,JSON.stringify(v));}
let warned=false;
export function store(k,v){
  try{keep(k,v);return true;}
  catch{if(!warned&&typeof document!=='undefined'&&$('#toast'))toast('This browser is not saving data for GOING, so changes last only until you leave.');warned=true;return false;}
}
export const notesKey=()=>current.route.sport+':'+(current.game?.id||[current.f.away,current.f.home].join('-'));
export function notes(){
  const saved=local('plays',[]).filter(p=>p.game===current.game?.id);
  return box('Notes',`<textarea data-field="notes" placeholder="Notes for this matchup…" aria-label="Notes for this matchup">${esc(local('note:'+notesKey(),''))}</textarea><h3 class="section-label">Possible Plays</h3>${saved.length?saved.map(p=>badge(p.title,'g')).join(' '):'<p class="subtle">None yet for this matchup. Check the box next to a line to add one.</p>'}`,'','notes');
}
export const playKey=p=>[p.sport,p.date,p.game,p.id,p.market,p.side,p.line].join('|');
export const playCheck=p=>`<input type="checkbox" aria-label="Save ${esc(p.title)}" title="Save to My Plays" data-play="${esc(JSON.stringify(p))}" ${local('plays',[]).some(x=>playKey(x)===playKey(p))?'checked':''}>`;
export const market=(label,p)=>`<span class="market"><button class="line" ${action('line',JSON.stringify(p))}>${esc(label)}${p.provider&&p.odds!=null?` ${bookMark(p.provider)}`:''}</button>${playCheck(p)}${p.line!=null&&p.odds!=null?slipBet({sport:p.sport,player:String(p.title).split(' · ')[0],market:p.market,side:p.side||'Over',line:p.line,day:p.date}):''}</span>`;
export const basePlay=(p,m,g=gamesFor(p.team),od={})=>({id:p.id,title:p.name+' · '+m,market:m,sport:current.route.sport,date:current.route.sport==='nfl'?gameDay(g):current.day,game:g?.id,team:p.team,provider:propOdds(p,m)?.provider,...od});
// For matching a quote to a player. Each name is worked out once.
const plainNames=new Map();
function plainName(s){
  let name=plainNames.get(s);
  if(name===undefined)plainNames.set(s,name=nbaName(s));
  return name;
}
function propMatches(p,m){
  const alias={'Points':'points','Threes':'threes','Assists':'assists','Rebounds':'rebounds','Shots on Goal':'shots','Anytime Goals':'goals','Saves':'saves','Receiving':'receiving','Rushing':'rushing','Passing':'passing','Anytime TD':'td','First TD':'firsttd'};
  const g=gamesFor(p.team),names=[m.toLowerCase(),alias[m]],id=String(p.id),name=plainName(p.name);
  return o=>names.includes(o.market?.toLowerCase())&&(String(o.id)===id||plainName(o.player)===name)
    &&(!o.team||o.team===p.team)&&(!o.date||o.date===(current.route.sport==='nfl'?gameDay(g):current.day))&&(!o.a||o.a===g?.a)&&(!o.h||o.h===g?.h);
}
export const propQuotes=(p,m,quotes)=>quotes.filter(propMatches(p,m));
export const propOdds=(p,m)=>current.odds.find(propMatches(p,m));
export function footer(){
  const s=current.route.sport, f=footers[s];
  const lead=current.route.id==='myplays'?'Your saved plays, graded. Saved in this browser.':
    /-models$/.test(current.route.id)?'Model forecasts are published from the local ensemble lab. Research only, not betting advice.':
    f?`Data: <a href="${f[1]}" target="_blank" rel="noopener">${f[0]}</a>. ${f[2]}`:'Public sports data, refreshed automatically. Research only, not betting advice.';
  $('#footer').innerHTML=`<a class="footer-brand" href="${BASE}" aria-label="GOING home"><img class="going-wordmark" src="${BASE}brand/going-wordmark.svg" width="461" height="100" alt=""></a>`+lead+`<p class="tiny responsible">For adults 21 and over (18 where permitted). Gambling problem? Call 1-800-GAMBLER for free, confidential help.</p><div class="sources"><a href="${BASE}updates.html">Site updates</a>${Object.entries(footers).map(([k,x])=>`<a href="${x[1]}" target="_blank" rel="noopener">${k.toUpperCase()} sources</a>`).join('')}<a href="https://www.espn.com/" target="_blank" rel="noopener">ESPN game lines &amp; injuries</a><a href="https://docs.kalshi.com/api-reference/market/get-markets" target="_blank" rel="noopener">Kalshi public player lines</a></div>`;
}
export function dialog(title,body,wide=false){
  const d=$('#dialog');
  d.className=wide?'dialog-wide':'';
  d.innerHTML=`<button class="sq close" aria-label="Close" ${action('close','')}>×</button><h2 id="dialog-title">${esc(title)}</h2>${body}`;
  d.setAttribute('aria-labelledby','dialog-title');
  if(!d.open)d.showModal();
}
let toastTimer;
export function toast(text,action){
  const note=$('#toast');
  note.textContent=text;
  if(action){
    const button=document.createElement('button');
    button.type='button';button.className='pill';button.textContent=action.label;button.onclick=action.run;
    note.append(' ',button);
  }
  if(document.documentElement.dataset.motion==='on')note.animate?.([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:210});clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',action?7000:2800);}
export function saveImage(title,selector='main'){
  const el=$(selector)||$('main'), computed=getComputedStyle(document.documentElement);
  const nodes=[...el.querySelectorAll('h1,h2,h3,table')].filter(x=>x.getClientRects().length);
  const tokens=nodes.flatMap(x=>x.tagName==='TABLE'?[...x.rows].slice(0,34).map(r=>({cols:[...r.cells],head:r.parentElement.tagName==='THEAD'})):[{heading:x.innerText.replace(/\s+/g,' ').trim()}]).slice(0,85);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),v=k=>computed.getPropertyValue('--'+k);
  const photo=selector==='#photo-preview', photoGrid=photo?el.querySelector('.grid'):null, cards=photoGrid?[...photoGrid.children]:[];
  const n=photoGrid?getComputedStyle(photoGrid).gridTemplateColumns.trim().split(/\s+/).length:1;
  canvas.width=photo?Math.max(640,n*320+46):1450;
  canvas.height=110+(photo?Math.max(1,Math.ceil(cards.length/n))*96:tokens.length*31);
  ctx.fillStyle=v('bg');ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle=v('accent-text');ctx.font='bold 29px '+v('body');ctx.fillText(title,24,43,canvas.width-48);
  ctx.fillStyle=v('sub');ctx.font='16px '+v('body');ctx.fillText((sections[current.route.sport]?.name||'GOING')+' · '+dateLabel(current.day,true),24,71);
  const txt=x=>x.innerText.replace(/\s+/g,' ').trim();
  if(photo){
    const w=(canvas.width-48-(n-1)*10)/n;
    if(!cards.length){ctx.fillStyle=v('sub');ctx.fillText('No plays to show.',24,116);}
    cards.forEach((c,i)=>{
      const x=24+i%n*(w+10),y=92+Math.floor(i/n)*96;
      ctx.fillStyle=v('cell');ctx.fillRect(x,y,w,81);
      ctx.fillStyle=v('fg');ctx.font='bold 17px '+v('body');ctx.fillText(txt(c.querySelector('h3')),x+12,y+29,w-24);
      ctx.fillStyle=v('sub');ctx.font='15px '+v('body');ctx.fillText(txt(c.querySelector('p')),x+12,y+57,w-24);
    });
  }else{
    tokens.forEach(({heading,cols,head},i)=>{
      const y=92+i*31;
      if(heading){ctx.fillStyle=v('accent-text');ctx.font='bold 18px '+v('body');ctx.fillText(heading,24,y+20,canvas.width-48);return;}
      const weights=cols.map((c,j)=>(c.colSpan||1)*(j===0&&cols.length>4&&!head?2.0:1)),sum=weights.reduce((a,b)=>a+b,0);
      let x=23;
      cols.forEach((c,j)=>{
        const width=(canvas.width-46)*weights[j]/sum;
        ctx.fillStyle=head?v('high'):c.classList.contains('good')?v('green-bg'):c.classList.contains('mid')?v('yellow-bg'):c.classList.contains('bad')?v('red-bg'):v('cell');
        ctx.fillRect(x,y,width-3,28);
        ctx.fillStyle=head?v('sub'):v('fg');ctx.font=(head?'bold 13px ':'15px ')+v('body');
        ctx.fillText(txt(c),x+6,y+19,width-13);x+=width;
      });
    });
  }
  canvas.toBlob(b=>{if(!b)return;const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),4000);},'image/png');
}
// Season archives change about twice a day, but GitHub stamps every file as new on each deploy, so browsers downloaded
// them again. The build lists a content version for each archive in the page, and the service worker (sw.js) keeps a file
// until its version changes. A tab left open longer than 20 minutes asks for the plain address, which is always current.
let versions;
const archiveVersion=p=>{
  if(typeof document==='undefined'||performance.now()>20*60000)return null;
  if(!versions)try{versions=JSON.parse(document.getElementById('archive-versions')?.textContent||'{}');}catch{versions={};}
  return versions[p];
};
export const dataURL=p=>{const v=archiveVersion(p);return BASE+'data/'+p+(v?'?v='+v:'');};
export async function get(url,fallback){
  try{
    const r=await fetch(url);
    if(!r.ok)throw new Error(r.status);
    if(!new URL(url,'https://going.invalid').pathname.endsWith('.gz'))return await r.json();
    const value=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
    return value?.columns===1?unpackRows(value):value;
  }
  catch(e){if(arguments.length>1)return fallback;throw e;}
}
export const numCells=(rows)=>rows.map(x=>[x[0],...x.slice(1).map(y=>round(y,1))]);
export {round,pct};
