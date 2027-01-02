import {bet as slipBet,startBetSlips} from './bet-slip.mjs';
import {drawBar,playOf,slipAction,toggleLeg,watchPlaced} from './my-slip.mjs';
import {directory,dressPage,dressTables,mobileNav} from './platform.mjs';
import {watchText} from './text-case.mjs';
const plainText=x=>x?.textContent.toLowerCase().replace(/[^\p{L}\d]+/gu,'');   // the same heading before and after its capitals are set
import {menus,sportMenu,routes,sections,christmasLadder,christmasOpen,BASE,href,viewDefaults,viewSetup,NBA_MAIN_LINES_FEED,NBA_MAIN_LINES_CONTENTS,inSeason} from './config.mjs';
import {$,clearLater,fillLater,current as S,today,dateKey,dateAdd,get,dataURL,store,esc,box,empty,tools,btn,select,table,card,grid,cell,info,logo,local,action,dialog,search,toast,footer,notesKey,playKey,playCheck,basePlay,gameDay,final,round,pct,team,versus,sportWordmark} from './ui.mjs';
import {ESPN,sportPath,scoreboard,compactInjuries} from './feeds.mjs';
import {switchGame} from './arena.mjs';
import {homeLoad,homePage,tickHomeClocks} from './home.mjs';
import {homeParlayAction,homeParlayField} from './home-parlay.mjs';
import {drawLiveNow,refreshLiveNow,tickLiveAge} from './live-now.mjs';
import {tickArena} from './arena.mjs';
import {updatesPage,showUpdatesOnce} from './updates.mjs';
import {placeEvidence} from './evidence.mjs';
import {americanNumber} from './track-core.mjs';
import {isCollege} from './college-core.mjs';
import {refreshScores} from './live-scores.mjs';
import {loadPageCode,pageCode} from './page-code.mjs';
import {loaders,views} from './views.mjs';
import {kickoff,refreshNflAvailability,upcomingNflGames} from './nfl-availability.mjs';
import {fetchSleeperNfl,mergeSleeperNfl} from './nfl-workload.mjs';
import {nhlTag,seasonFor} from './season.mjs';
import {archiveCache,different,mergeNbaSlate,modelFeed,newerModel,nflDeadlineChanged,object,quoteAgeChanged,readJson,readSnapshot} from './pro-refresh.mjs';

const M={};
// Parlay leg tracker pages and the module that draws each.
const trackerOf=id=>({'nba-parlay-tracker':'parlayTracker','nfl-parlay-tracker':'nflParlayTracker'})[id];
const need=(...names)=>Promise.all(names.map(n=>M[n]?M[n]:loaders[n]().then(x=>M[n]=x)));
const defaults=viewDefaults;
S.today=today;
const archives=archiveCache();
let req=0, menu=null, lastDialog=null, resizeTimer, dateHash=location.hash, playArchive={};
const isMulti=id=>['endzone','ice','hat','crease'].includes(id);
const isModel=id=>/-models$/.test(id);
const nbaTicketView=id=>id==='nba-parlays'||id==='nba-parlay-tracker';
const nbaDraftPricing=id=>id==='nba-parlays'||id==='nba-jackpot'||id==='nba-sgp';
// Pages that show the prop leans (site/nba-prop-leans.mjs).
const leanViews=new Set(['nba-prop-leans','nba-props','nba-parlays','nba-jackpot']);
const loadLeans=async id=>{
  const [leans,totals,board]=await Promise.all([readSnapshot('tracker/nba-stat-leans.json',8000).catch(()=>null),id==='nba-prop-leans'?readSnapshot('tracker/nba-totals.json',8000).catch(()=>null):null,readFanaticsBoard().catch(()=>null)]);
  const changed=!!leans&&leans.updated!==S.propLeans?.updated;S.propLeans=leans||S.propLeans||null;S.nbaTotals=totals||S.nbaTotals||null;S.f.nbaLeanBoard=board??S.f.nbaLeanBoard;S.f.leansAt=Date.now();
  return changed;
};
const readFanaticsBoard=()=>readSnapshot('market-watch/ladder-fanatics-nba.json',3500);
// Fanatics Anytime TD prices captured at deploy for the GOING LONG jackpot.
const readFanaticsTd=()=>readSnapshot('market-watch/fanatics-nfl-td.json',3500).then(x=>Array.isArray(x?.quotes)?x.quotes:null).catch(()=>null);
// Path below the site root, e.g. "up/points.html#x"; "index.html" files map to their folder.
const relPath=()=>decodeURIComponent(location.pathname.startsWith(BASE)?location.pathname.slice(BASE.length):location.pathname.replace(/^\//,'')).replace(/(^|\/)index\.html$/,'$1');
function route(){
  const p=relPath();
  // A page whose tabs all live behind a hash (long/player-props.html#receiving) opens its first tab when the hash is missing.
  return routes.find(x=>x.path===p+location.hash)||routes.find(x=>x.path===p)||(p&&routes.find(x=>x.path.split('#')[0]===p))||routes[0];
}
function positionNavMenu(){
  const dropdown=$('#site-header .navmenu:not([hidden])');
  if(!dropdown)return;
  dropdown.style.translate='';
  const {left,right}=dropdown.getBoundingClientRect(), edge=8;
  const offset=Math.max(edge-left,Math.min(0,document.documentElement.clientWidth-edge-right));
  dropdown.style.translate=offset+'px';
}
function focusNavMenu(key){
  $(`#site-header [data-act="menu"][data-v="${CSS.escape(key)}"]`)?.focus({preventScroll:true});
}
let navExpanded=false;
function header(){
  const s=S.route.sport, sec=sections[s];
  const menuHTML=(k,items)=>{
    const id='nav-'+k.toLowerCase().replace(/[^a-z0-9]+/g,'-');
    return `<div class="navitem"><button type="button" class="navbutton ${k!=='Sports'&&items.some(([,p,all])=>(all||[p]).includes(S.route.path))?'active':''}" aria-expanded="${menu===k}" aria-controls="${id}" ${action('menu',k)}>${esc(k)} <small aria-hidden="true">▾</small></button><div id="${id}" class="navmenu" ${menu===k?'':'hidden'}>${items.map(([t,p,all])=>p?`<a href="${href(p)}" ${(all||[p]).includes(S.route.path)?'aria-current="page"':''}>${esc(t)}</a>`:`<span class="nav-label">${esc(t)}</span>`).join('')}</div></div>`;
  };
  const own=!!(sec&&menus[s]), day=dateKey();
  const sportLinks=Object.entries(sections).filter(([k,x])=>inSeason(x)||s===k).map(([k,x])=>x.home?['GOING '+x.word+' · '+x.league,x.home]:null).filter(Boolean);
  const allSports=[['Best Bets','best-bets.html'],['GOING Ladders','ladders/'],...(christmasOpen(day)?[['Christmas Ladder',christmasLadder.path]]:[])];
  const tonight=`<a class="navbutton ${S.route.id==='tonight'?'active':''}" href="${href('tonight.html')}" ${S.route.id==='tonight'?'aria-current="page"':''}>Tonight</a>`;
  // +EV is its own section: a link in the site-wide bar, which on a phone stays outside the menu.
  const evLink=cls=>`<a class="${cls} ${S.route.id==='plus-ev'?'active':''}" href="${href('plus-ev.html')}" ${S.route.id==='plus-ev'?'aria-current="page"':''}>+EV</a>`;
  // NBA and NFL menus already hold Tonight and the Pick Tracker.
  const full=s==='nba'||s==='nfl';
  const nav=own?sportMenu(s).map(([k,items])=>menuHTML(k,items)).join('')+(full?'':tonight)+menuHTML('Sports',[...sportLinks,['All sports',null],...(full?[]:[['Payout Builder','payout-builder.html'],['Bet Calculators','calculators.html']]),...allSports]):
    evLink('navbutton ev-nav')+Object.entries(sections).filter(([k,x])=>x.home&&!isCollege(k)&&inSeason(x)).map(([,x])=>`<a class="navbutton" href="${href(x.home)}">${x.league}</a>`).join('')+
    menuHTML('College',Object.entries(sections).filter(([k])=>isCollege(k)).map(([,x])=>[x.name+' · '+x.sport,x.home]))+tonight+menuHTML('Tools',[['Payout Builder','payout-builder.html'],['Bet Calculators','calculators.html'],...allSports]);
  $('#site-header').innerHTML=`<a class="brand" href="${href('')}" aria-label="${sec?`${esc(sec.name)} | `:''}GOING home"><svg aria-hidden="true" class="brand-glyph" viewBox="0 0 40 36" fill="currentColor"><path d="M0 31L12 5H20L8 31ZM13 31L25 5H40L34 19L31 14L21 31Z"/></svg>${sec?`<span class="brand-chip">${sec.league}</span>`:''}${sec?sportWordmark(sec,''):`<img class="going-wordmark brand-main" src="${href('brand/going-wordmark.svg')}" width="461" height="100" alt="">`}</a><nav id="tools-nav" class="nav" aria-label="${sec?esc(sec.name)+' tools':'Sports'}">${nav}${full&&own?'':`<a class="navbutton ${S.route.id==='tracker'?'active':''}" href="${href('tracker.html')}">Tracker</a>`}<a class="navbutton ${S.route.id==='myplays'?'active':''}" href="${href('plays.html')}">My Plays</a></nav><div class="head-actions">${own?'':evLink('ev-top')}<button class="explore" type="button" aria-label="Explore all GOING tools and display settings" ${action('explore','')}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><span class="explore-word">Explore</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K'}</kbd></button><button type="button" class="icon" aria-label="Switch light/dark theme" title="Switch light/dark theme" ${action('theme','')}>${document.documentElement.dataset.theme==='light'?'☾':'☼'}</button>
    <button class="nav-toggle" type="button" aria-label="Navigation" aria-controls="tools-nav" aria-expanded="${navExpanded}" data-act="navToggle">
      <svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${navExpanded?'M5 5L19 19M19 5L5 19':'M2 6H22M2 12H22M2 18H22'}"/></svg></button></div>`;
  $('#site-header').classList.toggle('expanded',navExpanded);
  positionNavMenu();
}
function render(options={}){
  if(!S.route)return;
  const main=$('#main'),row=main.querySelector('.matchup-row'),scroll=row?.scrollLeft||0,top=window.scrollY;
  const monitorOpen=main.querySelector('.film-monitor[open]');
  const checksOpen=main.querySelector('.tracker-models[open]');
  const guideOpen=main.querySelector('.draft-guide[open]')&&document.documentElement.dataset.view===S.route.id;
  const traces=new Set([...main.querySelectorAll('details[data-trace][open]')].map(el=>el.dataset.trace));
  const nbaDetails='details[data-parlay-ticket],details[data-parlay-weights],details[data-screen]';
  const detailKey=x=>x.dataset.parlayTicket??x.dataset.screen??'';
  const opened=S.loaded&&['nba-parlays','basket'].includes(S.route.id)?
    new Set([...main.querySelectorAll(nbaDetails)].filter(x=>x.open).map(detailKey)):null;
  const cbbDetails=S.route.sport==='cbb'&&S.route.id==='college-slate'?
    new Set([...main.querySelectorAll('details[data-cbb-forecast][open]')].map(x=>x.dataset.cbbForecast)):null;
  const injuryDetails=main.querySelector('details[data-nfl-injuries]');
  if(injuryDetails&&S.route.id==='nfl-parlays')S.f.nflInjuriesOpen=injuryDetails.open;
  const milestoneDetails=main.querySelector('details[data-nfl-milestones]');
  if(milestoneDetails&&S.route.id==='nfl-parlays')S.f.nflMilestonesOpen=milestoneDetails.open;
  const targetDetails=S.route.id==='nfl-target-odds'?new Set(
    [...main.querySelectorAll('details[data-nfl-target-detail][open]')].map(panel=>panel.dataset.nflTargetDetail)):null;
  const matchupDetails=S.route.id==='christmas-ladder'?new Set(
    [...main.querySelectorAll('details[data-christmas-matchup][open]')].map(panel=>panel.dataset.christmasMatchup)):null;
  const ladderHelpOpen=S.route.id==='christmas-ladder'&&!!main.querySelector('.christmas-method[open]');
  const goingPoolOpen=S.route.id==='going-ladders'&&!!main.querySelector('[data-ladders-pool][open]');
  const active=document.activeElement;
  const period=main.querySelector('.draft-jumps')?.dataset.period;
  const searches=Object.fromEntries([...main.querySelectorAll('input[data-pool]')].map(el=>[el.dataset.pool,el.value]));
  const field=main.contains(active)?['field','parlay','pool'].find(key=>active.dataset[key]):null;
  const focus=field?{selector:`[data-${field}="${CSS.escape(active.dataset[field])}"]`,
    selection:field==='pool'||['search','christmasSearch','nflTargetInput'].includes(active.dataset.field)?[active.selectionStart,active.selectionEnd]:null,value:active.value}:null;
  // Sideways scroll of each table, opened details (on live refreshes) and the focused button survive a redraw.
  const same=S.loaded&&document.documentElement.dataset.view===S.route.id;
  const sideways=same?[...main.querySelectorAll('.tablewrap,.live-chips')].map(x=>x.scrollLeft):[];
  const panels=same&&options.keepPosition?[...main.querySelectorAll('details')].map(x=>[plainText(x.querySelector('summary')),x.open]):[];
  const filled=same?new Set([...main.querySelectorAll('details[data-filled][open]')].map(x=>x.dataset.filled)):new Set();
  const pressed=same&&!focus&&main.contains(active)&&active.dataset.act?`[data-act="${CSS.escape(active.dataset.act)}"]`+(active.dataset.v!=null?`[data-v="${CSS.escape(active.dataset.v)}"]`:''):null;
  clearLater();
  if(S.error)main.innerHTML=box('',empty(S.error)+tools(btn('Try again','retry','')));
  else if(!S.loaded)main.innerHTML='<div class="skeleton" aria-hidden="true"><i></i><i></i><i></i></div>'+box('',empty(S.route.id==='home'?'Loading today’s slates…':trackerOf(S.route.id)?'Loading every tracked leg (well over 100,000 of them). This takes a few seconds the first time.':'Loading the slate…'));
  else{
    try{main.innerHTML=pageHtml();}
    catch(e){console.error(e);main.innerHTML=box('',empty('This view could not be rendered.')+tools(btn('Try again','retry','')));}
  }
  // Lists that were open stay open, with the new numbers.
  if(filled.size)for(const spot of main.querySelectorAll('[data-later]'))if(filled.has(spot.dataset.later)){const panel=spot.closest('details');panel.open=true;fillLater(panel);}
  if(panels.length){
    const next=[...main.querySelectorAll('details')];
    if(next.length===panels.length)next.forEach((x,i)=>{if(plainText(x.querySelector('summary'))===panels[i][0])x.open=panels[i][1];});
  }
  if(S.loaded&&!S.error&&main.children.length)dressPage(main,S.route);
  if(sideways.some(Boolean)){const next=main.querySelectorAll('.tablewrap,.live-chips');if(next.length===sideways.length)next.forEach((x,i)=>{x.scrollLeft=sideways[i];});}
  if(pressed)main.querySelector(pressed)?.focus({preventScroll:true});
  // Evidence level under the title of every pick tool (data/evidence.json, built from the Pick Tracker at deploy time).
  if(S.loaded&&!S.error){
    if(!S.evidence)loadEvidence().then(()=>{if(S.loaded&&!S.error)placeEvidence($('main'),S.route,S.evidence);});
    if(S.evidence)placeEvidence(main,S.route,S.evidence);
    placeFreshness(main);
  }
  // Site updates: the newest version's notes pop up once per visitor (site/updates.mjs).
  if(S.loaded&&!S.error)showUpdatesOnce(S.route.id);
  if(S.route.id==='going-ladders'&&S.loaded)M.goingLadders?.setupLadderForm(main.querySelector('[data-going-ladder=settings]'));
  if(traces.size)for(const trace of main.querySelectorAll('details[data-trace]'))trace.open=traces.has(trace.dataset.trace);
  if(monitorOpen&&main.querySelector('.film-monitor'))main.querySelector('.film-monitor').open=true;
  if(checksOpen&&main.querySelector('.tracker-models'))main.querySelector('.tracker-models').open=true;
  if(guideOpen)main.querySelector('.draft-guide')?.setAttribute('open','');
  if(opened)for(const panel of main.querySelectorAll(nbaDetails))panel.open=opened.has(detailKey(panel));
  if(cbbDetails?.size)for(const panel of main.querySelectorAll('details[data-cbb-forecast]'))panel.open=cbbDetails.has(panel.dataset.cbbForecast);
  if(targetDetails?.size)for(const panel of main.querySelectorAll('details[data-nfl-target-detail]')){
    panel.open=targetDetails.has(panel.dataset.nflTargetDetail);
  }
  if(matchupDetails?.size)for(const panel of main.querySelectorAll('details[data-christmas-matchup]')){
    panel.open=matchupDetails.has(panel.dataset.christmasMatchup);
  }
  if(ladderHelpOpen)main.querySelector('.christmas-method')?.setAttribute('open','');
  if(goingPoolOpen)main.querySelector('[data-ladders-pool]')?.setAttribute('open','');
  const next=main.querySelector('.matchup-row');
  if(next){next.scrollLeft=scroll;if(options.scrollGame)next.querySelector('.game.on')?.scrollIntoView({block:'nearest',inline:'nearest'});}
  if(period&&period===main.querySelector('.draft-jumps')?.dataset.period){
    for(const input of main.querySelectorAll('input[data-pool]')){
      if(searches[input.dataset.pool]){input.value=searches[input.dataset.pool];input.oninput();}
    }
  }
  if(focus&&(!active.dataset.pool||period===main.querySelector('.draft-jumps')?.dataset.period)){
    const input=main.querySelector(focus.selector);
    input?.focus({preventScroll:true});
    if(focus.selection&&input){input.value=focus.value;try{input.setSelectionRange(...focus.selection);}catch{}}
  }
  footer();
  if(options.keepPosition&&window.scrollY!==top)window.scrollTo(0,top);
  if(S.loaded)settlePage(main);
}
// ---- Filters, scroll position and dialogs in the browser's history ----
// A filter you change goes into the address as f.<name>=<value>, so reload, Back and a shared link show the same view.
// Values from an address are limited to plain characters because views draw some of them into the page.
const plainValue=/^[\w .,:+&’()\/|%@*=#~−–-]{0,80}$/;
const packFilter=v=>typeof v==='boolean'?'!'+Number(v):typeof v==='number'?'#'+v:Array.isArray(v)?'~'+v.join('~'):v;
const unpackFilter=v=>/^![01]$/.test(v)?v==='!1':/^#-?[\d.]+$/.test(v)?Number(v.slice(1)):v.startsWith('~')?v.slice(1).split('~').filter(Boolean):v;
const filterState=()=>Object.fromEntries(Object.entries(S.f||{}).filter(([k,v])=>['string','number','boolean'].includes(typeof v)||Array.isArray(v)&&v.every(x=>typeof x==='string')).map(([k,v])=>[k,packFilter(v)]));
function linkedFilters(){
  const out={};
  for(const [k,v] of new URLSearchParams(location.search))if(/^f\.\w{1,40}$/.test(k)&&plainValue.test(v))out[k.slice(2)]=unpackFilter(v);
  if(out.pricing)out.touchedPricing=true;
  return out;
}
// Runs a filter control and records what it changed.
function trackFilters(run){
  const state=S.f,route=S.route,before=filterState();
  run();
  if(S.f!==state||S.route!==route)return;
  const url=new URL(location.href),after=filterState();
  let changed=false;
  for(const k of new Set([...Object.keys(before),...Object.keys(after)])){
    if(before[k]===after[k]||/^(rows:|touched)|Next$|Limit$|Checked$|^(search|away|home|christmasSearch|gameFilter|notes)$|^film/.test(k)||!/^\w{1,40}$/.test(k))continue;
    const start=viewSetup(S.route,location.hash)[k];
    if(after[k]===undefined||(start===undefined?after[k]==='!0':packFilter(start)===after[k]))url.searchParams.delete('f.'+k);
    else if(plainValue.test(after[k]))url.searchParams.set('f.'+k,after[k]);
    changed=true;
  }
  if(changed&&url.href!==location.href)history.replaceState(history.state,'',url);
}
let returnTo=history.state?.y||null,arrived=false,scrollTimer;
history.scrollRestoration='manual';
const saveScroll=()=>{
  clearTimeout(scrollTimer);
  if(!S.loaded||returnTo!=null||$('#dialog').open)return;
  if((history.state?.y||0)!==Math.round(window.scrollY))history.replaceState({...history.state,y:Math.round(window.scrollY)},'');
};
window.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(saveScroll,250);},{passive:true});
function settlePage(main){
  if(returnTo!=null){const y=returnTo;returnTo=null;arrived=false;window.scrollTo(0,y);requestAnimationFrame(()=>{if(Math.abs(window.scrollY-y)>2)window.scrollTo(0,y);});return;}
  // After following a link, move focus to the new title so screen readers announce the page.
  if(arrived){
    arrived=false;
    const title=main.querySelector('h1');
    if(title&&!$('#dialog').open){title.tabIndex=-1;title.focus({preventScroll:true});}
    if(Object.values(jumps).includes(location.hash))requestAnimationFrame(()=>$(location.hash)?.scrollIntoView({block:'start'}));
  }
}
// An open dialog gets its own history step, so Back closes it and leaves the page alone.
let steppingBack=false,dialogPage='';
new MutationObserver(()=>{
  if($('#dialog').open){
    if(history.state?.dialog)return;
    dialogPage=location.href;history.pushState({...history.state,dialog:true},'');
  }else{
    lastDialog=null;
    if(history.state?.dialog){steppingBack=true;history.back();}
  }
}).observe($('#dialog'),{attributes:true,attributeFilter:['open']});
$('#dialog').addEventListener('click',e=>{
  if(e.target!==$('#dialog'))return;
  const r=$('#dialog').getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('#dialog').close();
});
if(history.state?.dialog)history.replaceState({...history.state,dialog:undefined},'');
function routeTo(p,replace=false){
  saveScroll();
  if(p!==location.pathname+location.search+location.hash)history[replace||history.state?.dialog?'replaceState':'pushState'](null,'',p);
  else if(history.state?.dialog)history.replaceState(null,'');
  returnTo=null;arrived=true;
  dateHash=location.hash;menu=null;$('#dialog').close();lastDialog=null;
  start();
  window.scrollTo(0,0);
}
function pageHtml(){
  const {id,sport}=S.route,view=views[id];
  if(id==='home')return homePage();
  if(id==='updates')return updatesPage();
  if(id==='myplays')return myPlays();
  if(view)return M[view.module][view.page](S[view.key],...(id==='nfl-weather'?[weatherRows()]:view.pageArgs||[]));
  if(id==='market-watch')return M.marketWatch.marketPage(S.markets,S.marketModels);
  if(isCollege(sport))return M.college.collegePage();
  return isModel(id)?M.models.modelPage():M[sport].page();
}
function dataFor(s,y,{parlays=false}={}){
  const tag=s+':'+y+(parlays?':parlays':''),iceTag=nhlTag(y);
  return archives(tag,async()=>{
    if(s==='nfl'){
      const valid=x=>object(x?.events)&&object(x.players);
      const full=()=>readSnapshot('nfl-'+y+'.json',30000);
      const source=parlays?readSnapshot('nfl-parlay-'+y+'.json',25000).then(x=>valid(x)?x:full()):full();
      const [schedule,archive]=await Promise.all([readSnapshot('nfl-schedule.json'),source]);
      return valid(archive)&&Array.isArray(schedule)&&schedule.length?{...archive,schedule}:null;
    }
    if(s==='nba'){
      const valid=x=>object(x?.pg)&&object(x.tg)&&object(x.players);
      if(parlays){
        const compact=await Promise.all([readSnapshot('nba-parlay-'+y+'.json',25000),import('./nba-pack.mjs')]).then(([file,m])=>m.unpack(file)).catch(()=>null);
        return valid(compact)&&object(compact.shots)?compact:dataFor(s,y);
      }
      const [archive,shots]=await Promise.all([readSnapshot('nba-'+y+'.json',25000),readSnapshot('nba-shots-'+y+'.json',25000)]);
      return valid(archive)&&object(shots)?{...archive,shots}:null;
    }
    const [archive,shots,model]=await Promise.all([get(dataURL('nhl-'+iceTag+'.json'),null),get(dataURL('nhl-shots-'+iceTag+'.json'),{}),get(dataURL('nhl-model.json'),null)]);
    return object(archive?.logs)?{...archive,shots,model}:null;   // no file is a failed load, not a day off
  });
}
// Hourly snapshots published with the site. If a day was not captured, NBA falls back to ESPN in the browser and NHL to the season archive.
async function slateFor(s,d){
  const saved=await readSnapshot('live/slate-'+s+'-'+d+'.json');
  if(Array.isArray(saved))return saved;
  if(s==='nba')return readJson(`${ESPN}/${sportPath.nba}/scoreboard?dates=${d.replaceAll('-','')}`).then(j=>Array.isArray(j?.events)?scoreboard(j,'nba'):null);
  return null;
}
// 1st Basket: the live injury report (starters are a hard input) and the saved calibration log.
const nbaInjuryReport=()=>readJson(`${ESPN}/${sportPath.nba}/injuries`).then(j=>j?.injuries?.length?compactInjuries(j):null);
const nbaReport=()=>import('./nba-injury-news.mjs').then(m=>m.readInjuries()).catch(()=>null);
const nbaRoleInjuries=()=>nbaInjuryReport().then(injuries=>injuries?{injuries,checked:new Date().toISOString()}:null);
const nbaRoleInputs=day=>Promise.all([day>=dateKey()?nbaRoleInjuries():null,readSnapshot('tracker/nba-tracking-stats.json',3500)])
  .then(([injury,tracking])=>({...injury,tracking}));
const basketInputs=()=>Promise.all([nbaInjuryReport(),
  get(dataURL('tracker/first-basket-index.json'),{}).then(i=>Promise.all((i.months||[]).map(m=>get(dataURL('tracker/first-basket-'+m+'.json'),[])))).then(x=>x.flat()).catch(()=>[]),
  get(dataURL('tracker/first-basket-backtest.json'),null)])
  .then(([injuries,live,backtest])=>({injuries,fbLog:{live,backtest:backtest?.games||[]}}));
// Weather Plays: the NFL prop rows (lines, weather-adjusted projections) once the NFL data has loaded.
const weatherRows=()=>{try{return S.data&&M.nfl?.suggested?M.nfl.suggested().rows:[];}catch(e){console.warn(e);return [];}};
const nflDraftViews=new Set(['nfl-parlays','nfl-sgp']);
const nflParlayViews=new Set([...nflDraftViews,'nfl-target-odds','nfl-weather']);
const nflTdViews=new Set(['nfl-tdboard','nfl-td-jackpot']);
const nflLiveViews=new Set([...nflParlayViews,...nflTdViews,'nfl-props','nfl-best','nfl-preview']);
const nflProjectionViews=new Set([...nflParlayViews,'nfl-props','nfl-preview']);
const nflModelViews=new Set([...nflParlayViews,...nflTdViews,'nfl-preview']);
const nflParlayInputs=(year,id)=>Promise.all([nflModelViews.has(id)?readSnapshot('models/nfl.json',25000):null,
  nflModelViews.has(id)?readSnapshot('nfl-extra-'+year+'.json',25000):null,
  nflModelViews.has(id)?readSnapshot('live/weather-nfl.json'):null,readSnapshot('live/nfl-availability.json'),
  nflProjectionViews.has(id)?readSnapshot('live/nfl-projections.json'):null,
  // TD Board calibration: the saved pregame boards and the backtest.
  nflTdViews.has(id)?Promise.all([get(dataURL('tracker/td-board-index.json'),{}).then(i=>{
    const months=i.months||[];
    const selected=id==='nfl-td-jackpot'?months.slice(-3):months;
    return Promise.all(selected.map(m=>get(dataURL('tracker/td-board-'+m+'.json'),[])));
  }).then(x=>x.flat()).catch(()=>[]),
    id==='nfl-tdboard'?get(dataURL('tracker/td-board-backtest.json'),null).then(x=>x?.games||[]):[]])
    .then(([live,backtest])=>({live,backtest})):null,
  nflParlayViews.has(id)||id==='nfl-preview'?readSnapshot('nfl-qb-history-v3-'+(year-1)+'.json').then(x=>x??readSnapshot('nfl-qb-history-v2-'+(year-1)+'.json')):null,
  ['nfl-target-odds','nfl-parlays'].includes(id)?readSnapshot('live/nfl-alternate-lines.json'):null,
  nflParlayViews.has(id)||id==='nfl-preview'?readSnapshot('nfl-teammate-history-'+(year-1)+'.json'):null,
  // GOING LONG Trends for the Suggested Parlays evidence panel.
  id==='nfl-parlays'?readSnapshot('nfl-trends.json'):null])
  .then(([models,extra,weather,availability,projections,tdLog,qbHistory,nflAlternates,teammateHistory,trends])=>
    ({models,extra,weather,tdLog,injuries:availability?.teams,availability,projections,qbHistory,nflAlternates,teammateHistory,trends}));
const injuriesFor=s=>readSnapshot('live/injuries-'+s+'.json').then(x=>object(x)?x:
  readJson(`${ESPN}/${sportPath[s]}/injuries`).then(j=>Array.isArray(j?.injuries)?compactInjuries(j):{}));
const oddsFile=(s,d,id)=>nbaDraftPricing(id)?'nba-main-lines-'+d+'.json':'odds-'+s+(s==='nfl'?'':'-'+d)+'.json';
const oddsFor=(s,d,id)=>readSnapshot('live/'+oddsFile(s,d,id)).then(x=>Array.isArray(x)?x:[]);
async function nbaBookPrices(d,games,published,{previous,force,publishedAlternates}){
  const {nbaMainLineBoard}=await import('./nba-main-lines.mjs');
  const file=oddsFile('nba',d,'nba-parlays');
  return nbaMainLineBoard(d,games,published,{previous,force,publishedAlternates,
    read:()=>readJson(NBA_MAIN_LINES_FEED+file,4000),
    recover:()=>readJson(NBA_MAIN_LINES_CONTENTS+file+'?ref=nba-live-lines',4000,{Accept:'application/vnd.github.raw+json'})});
}
// King of the Court: every Kalshi line of the day, for the lines' own PRA projection.
const courtQuotes=async d=>{const rows=await readSnapshot('live/nba-alternate-lines-'+d+'.json',6000);return Array.isArray(rows)?{day:d,rows}:null;};
async function nbaDraftPrices(d,games,published,previous,force=false){
  const today=dateKey();
  if(d<today||d>dateAdd(today,3))return {date:d,quotes:[],source:'no-games'};
  const [milestones,exchange,currentComparison]=await Promise.all([
    readSnapshot('live/nba-dk-alternate-lines-'+d+'.json',3500),
    readSnapshot('live/nba-alternate-lines-'+d+'.json',3500),readSnapshot('live/odds-nba-'+d+'.json',3500)
  ]);
  const board=await nbaBookPrices(d,games,published,{previous,force,publishedAlternates:Array.isArray(milestones)?milestones:[]});
  const exchangeAlternates=Array.isArray(exchange)?exchange:previous?.date===d?previous.exchangeAlternates??[]:[];
  const comparisonQuotes=Array.isArray(currentComparison)?currentComparison:previous?.date===d?previous.comparisonQuotes??[]:[];
  return {...board,exchangeAlternates,comparisonQuotes,builderQuotes:board.source==='no-games'?[]:[...(board.alternates??[]),...exchangeAlternates]};
}
async function nbaPropPrices(d,games,published,previous){
  const today=dateKey();
  const last=previous?.date===d?previous:null;
  const exchange=Array.isArray(published)?published:last?.exchange??[];
  if(d<today||d>dateAdd(today,3))return {date:d,exchange,quotes:exchange};
  const {missingNbaPropMarkets,nbaPropMarketKey}=await import('./nba-main-lines.mjs');
  const missing=missingNbaPropMarkets(d,games,exchange);
  if(!missing.size)return {date:d,exchange,quotes:exchange};
  const main=await oddsFor('nba',d,'nba-parlays');
  const book=await nbaBookPrices(d,games,main,{previous:last?.book});
  const key=q=>nbaPropMarketKey(q.date,q.a,q.h,q.market);
  const fallback=book.quotes.filter(q=>missing.has(key(q)));
  const replaced=new Set(fallback.map(key));
  return {date:d,exchange,book,quotes:[...exchange.filter(q=>!replaced.has(key(q))),...fallback]};
}
const savedGames={};
function start(){
  navExpanded=false;S.route=route();S.sort=null;S.error=null;
  S.f={...viewSetup(S.route,location.hash),...linkedFilters()};{const find=new URLSearchParams(location.search).get('find');if(find)S.f.search=find.slice(0,60);}S.game=null;S.games=[];
  // Pages priced from today's live lines (the Jackpot, Suggested Parlays, the Same-Game Pricer) open on today, even
  // after an earlier day was picked on another page.
  if(nbaDraftPricing(S.route.id)&&!(S.day>=dateKey()))S.day=dateKey();
  if(['keys','nhl-preview'].includes(S.route.id)){
    S.f.requestedGame=new URLSearchParams(location.search).get('game');
    if(S.f.requestedGame)S.day=dateKey();
  }
  if(S.route.id==='nfl-sgp'||S.route.id==='nfl-preview')S.f.requestedNflGame=new URLSearchParams(location.search).get('game');
  if(S.route.id==='nfl-preview'&&new URLSearchParams(location.search).get('view')==='map')S.f.view='Matchup Map';
  if(S.route.id==='tracker'){
    const league=new URLSearchParams(location.search).get('sport')?.toLowerCase();
    if(league&&Object.hasOwn(sections,league))S.f.sport=league.toUpperCase();
  }
  S.loaded=false;
  S.lineStats={};
  document.documentElement.dataset.sport=S.route.sport;
  const sec=sections[S.route.sport];
  document.title=S.route.id==='home'?'GOING':(sec?sec.name:'GOING')+' · '+S.route.title;
  if(!$('#quick-nav'))$('#site-header').insertAdjacentHTML('afterend','<nav id="quick-nav" aria-label="Quick links"></nav>');
  $('#quick-nav').innerHTML=mobileNav(S.route);
  if(!$('#live-strip'))$('#main').insertAdjacentHTML('beforebegin','<div id="live-strip"></div>');
  drawLiveNow(S.route);
  header();render();load();
  void tickLiveNow();
}
// Offline, a page fails only when this device has never opened it (its code or data was never saved), so say that.
const failed=msg=>navigator.onLine?msg:'You are offline, and this page has not been opened on this device before. It loads once you are back online.';
// Requested with the page's data, not after the first draw, so the strip rarely arrives late and pushes the page down.
// One line under the title on every NBA, NFL and NHL page: when prices were last read, and when the model last ran.
// Pages that say when their own prices were read. A second, different time only confuses.
const ownTime=new Set(['nba-live','nba-book-lag','nfl-book-lag','nba-price-finder','nfl-price-finder','nfl-teasers','nfl-prop-pattern','nba-trends','nfl-trends','payout-builder','nba-injury-news','nfl-injury-news','tonight']);
let freshness,freshAt=0;
function placeFreshness(main){
  const sport=S.route.sport;
  if(!['nba','nfl','nhl'].includes(sport)||ownTime.has(S.route.id))return;
  const put=x=>{
    if(!x||S.route.sport!==sport||main.querySelector('.freshness'))return;
    const at=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',...(dateKey(new Date(t))===dateKey()?{}:{month:'short',day:'numeric'})});
    const prices=Object.entries(x.live?.feeds||{}).filter(([k,f])=>k.startsWith('odds-'+sport)&&f.retrievedAt).map(([,f])=>f.retrievedAt).sort().at(-1);
    const model=x.models?.[sport]?.generated_at;
    const parts=[prices&&'Prices '+at(prices),model&&'Model '+at(model)].filter(Boolean);
    const place=main.querySelector('.evidence-badge')||main.querySelector('.page-tabs')||main.querySelector('.masthead')||main.querySelector('h1');
    if(parts.length&&place)place.insertAdjacentHTML('afterend',`<p class="freshness tiny">${parts.join(' · ')} ET</p>`);
  };
  if(!freshness||Date.now()-freshAt>5*60000){
    freshAt=Date.now();
    freshness=Promise.all([get(dataURL('live/manifest.json'),null),get(dataURL('models/summary.json'),null)]).then(([live,models])=>(freshness.value={live,models}));
  }
  if(freshness.value)put(freshness.value);else freshness.then(put,()=>{});
}
let evidence;
const loadEvidence=()=>evidence??=readSnapshot('evidence.json',8000).then(x=>{S.evidence=x||{};},()=>{S.evidence={};});
async function load(){
  const token=++req,{sport:s,id}=S.route;
  loadEvidence();
  if(id==='home'){
    try{await homeLoad();}catch(e){console.error(e);}
    if(token!==req)return;S.loaded=true;render();return;
  }
  const view=views[id];
  if(view?.load){
    try{
      await need(view.module);
      const data=await M[view.module][view.load](...view.args||[]);
      if(token!==req)return;
      S[view.key]=data;S.loaded=true;S.f.viewNext=Date.now()+(view.every||0);render();
    }catch(e){if(token===req)proLoadFailed(view.name+' could not load.');console.error(e);}
    // Weather Plays goes on to load the NFL lines, projections and kickoff forecasts for its player prop leans.
    if(id!=='nfl-weather'||token!==req)return;
  }
  if(id==='going-ladders'){
    try{
      await need('goingLadders');
      const data=await M.goingLadders.loadGoingOffers();
      if(token!==req)return;
      S.goingLadders=data;S.loaded=true;S.f.laddersNext=Date.now()+60000;
      render();
      if(await M.goingLadders.gradeGoingLadders()&&token===req&&!$('main [data-going-ladder=settings]'))render({keepPosition:true});
    }catch(e){if(token===req)proLoadFailed('GOING Ladders could not load.');console.error(e);}
    return;
  }
  if(id==='christmas-ladder'){
    try{
      await need('christmasLadder');
      const data=await M.christmasLadder.loadLadder();
      if(token!==req)return;
      S.christmasLadder=data;S.loaded=true;
      S.f.christmasNext=Date.now()+120000;
      render();
      if(await M.christmasLadder.refreshLadderResults()&&token===req)render({keepPosition:true});
    }catch(e){if(token===req)proLoadFailed('The Christmas Ladder could not load.');console.error(e);}
    return;
  }
  if(id==='sources'){
    try{await need('sources');await M.sources.sourcesLoad();if(token!==req)return;S.loaded=true;render();}
    catch(e){if(token!==req)return;S.error=failed('The Source Tracker could not load. Try again in a moment.');console.error(e);render();}
    return;
  }
  if(id==='tracker'){
    try{await need('tracker');await M.tracker.trackerLoad();if(token!==req)return;S.loaded=true;render();}
    catch(e){if(token!==req)return;S.error=failed('The pick record could not load. Try again in a moment.');console.error(e);render();}
    return;
  }
  if(id==='market-watch'){
    try{
      await need('marketWatch');
      const [markets,models]=await Promise.all([M.marketWatch.readMarkets(s),M.marketWatch.readMarketModels(s)]);
      if(token!==req)return;
      S.data={};S.markets=markets;S.marketModels=models;S.loaded=true;
      S.f.marketNext=Date.now()+120000;
      render();
    }catch(e){if(token===req)proLoadFailed('Market Watch could not load.');console.error(e);}
    return;
  }
  if(isCollege(s)||s==='ufc'){
    let data;
    try{
      await need(s==='ufc'?'ufc':'college');
      data=s==='ufc'?await M.ufc.load():await M.college.collegeLoad(s,id);
    }
    catch(e){if(token!==req)return;S.error=failed('The slate could not load. Try again in a moment.');console.error(e);render();return;}
    if(token!==req)return;
    S.data=data;
    S.loaded=true;render();tickScores();return;
  }
  if(trackerOf(id)){
    try{await need(trackerOf(id));await M[trackerOf(id)].parlayTrackerLoad();if(token!==req)return;S.loaded=true;render();if(nbaTicketView(id))tickScores();}
    catch(e){if(token!==req)return;S.error=failed('The parlay leg record could not load. Try again in a moment.');console.error(e);render();}
    return;
  }
  if(id==='updates'){S.loaded=true;render();return;}
  if(id==='myplays'){
    S.loaded=true;
    render();
    const all=local('plays',[]);
    await need(...new Set(all.map(p=>p.sport).filter(x=>loaders[x]))).catch(e=>console.error(e));
    const loadSports=await Promise.all([...new Set(all.map(p=>p.sport+':'+seasonFor(p.sport,p.date)))].map(async k=>{
      const [s,y]=k.split(':');return [k,await dataFor(s,+y).catch(()=>null)];
    }));
    if(token!==req)return;
    playArchive=Object.fromEntries(loadSports);render();return;
  }
  if(isModel(id)){
    try{
      const day=dateKey();
      const [,feed,accuracy,markets,nbaMarketRecord,schedule,bestEstimates,report,winners]=await Promise.all([need('models'),readSnapshot('models/'+s+'.json',25000),
        s==='nba'?readSnapshot('models/nba-accuracy.json'):s==='nfl'?readSnapshot('models/nfl-accuracy.json'):null,readSnapshot('market-watch/'+s+'.json'),
        s==='nba'?readSnapshot('tracker/nba-game-markets.json'):null,forecastSchedule(s,day),readSnapshot('best-estimate.json'),s==='nba'?nbaReport():null,s==='nba'?readSnapshot('tracker/nba-winners.json').catch(()=>null):null]);
      if(token!==req)return;
      if(!modelFeed(s,feed))throw new Error('Forecast feed unavailable');
      const params=new URLSearchParams(location.search);
      const linked=M.models.forecastLink(s,feed,params);
      if(linked?.day)S.mday=linked.day;
      if(linked?.week)S.mweek=linked.week;
      S.forecastSchedule=schedule;S.forecastDay=day;
      M.models.setModelFeed(s,feed,linked?.id);
      S[s+'Markets']=markets;S.bestEstimates=bestEstimates;S.nbaReport=report;
      if(s==='nfl')S.nflModelAccuracy=accuracy?.all&&accuracy?.recent?accuracy:null;
      if(s==='nba'){
        S.nbaModelAccuracy=accuracy?.all&&accuracy?.recent?accuracy:null;
        S.nbaMarketRecord=nbaMarketRecord;S.nbaWinners=winners||S.nbaWinners||null;
      }
      S.f.modelNext=Date.now()+60000;S.f.proFailures=0;
      S.loaded=true;render();
      if(params.has('match')){
        if(linked&&S.game?.id===linked.id){
          const detail=$('#main .matchhero');
          if(detail){detail.tabIndex=-1;detail.focus({preventScroll:true});detail.scrollIntoView({block:'start'});}
          if(linked.changed)toast('The saved forecast has been updated.');
        }else toast('Matchup unavailable. Showing the forecast board.');
      }
    }
    catch(e){if(token!==req)return;proLoadFailed('The model feed could not load.');console.error(e);}
    return;
  }
  if(s==='mlb'){
    // GOING YARD reads hr-board's published slate; there is one slate at a time.
    try{
      await need('mlb');
      const engine=M.mlb.engineViews.has(id);
      const [board,odds,results,history,backtest]=await Promise.all([get(dataURL(engine?'yard/board-full.json':'yard/board.json')),get(dataURL('yard/odds.json'),{}),
        id==='yard-record'?get(dataURL('yard/results.json'),{}):null,engine?get(dataURL('yard/history.json'),{days:[]}):null,engine?get(dataURL('yard/backtest.json'),{}):null]);
      if(token!==req)return;
      if(engine){M.mlb.setYardData({board,odds,history,backtest});S.yardHistory=history;}
      const seen=new Set();
      Object.assign(S,{data:board,odds:[],injuries:{},yardOdds:odds,yardResults:results,day:board.slate_date||today,game:null,
        games:(board.games||[]).filter(g=>!seen.has(g.game_pk)&&seen.add(g.game_pk)).map(g=>({id:String(g.game_pk),a:g.away,h:g.home,iso:g.time,park:g.park,status:Date.parse(g.time)>Date.now()?'FUT':'STARTED'}))});
      S.f.allGames=true;S.loaded=true;render();
    }catch(e){if(token!==req)return;S.error=failed('The GOING YARD board could not load. Try again in a moment.');console.error(e);render();}
    return;
  }
  try{
    const d=S.day,year=s==='nfl'?S.year:seasonFor(s,d);
    const slate=s==='nfl'?null:slateFor(s,d).catch(()=>null), published=oddsFor(s,d,id);
    // Asked for at once, next to the season file: the prices only need the day's games.
    const extras=Promise.all([nbaDraftPricing(id)?Promise.all([slate,published]).then(([games,odds])=>nbaDraftPrices(d,games||[],odds,S.f.nbaPriceBoard)):null,leanViews.has(id)&&s==='nba'?loadLeans(id):null,
      id==='nba-props'||id==='nba-jackpot'?readSnapshot('models/nba-opportunity.json',20000).catch(()=>null).then(x=>{S.opportunity=x||S.opportunity||null;}):null,
      id==='nba-jackpot'?readSnapshot('nba-season-games.json',20000).catch(()=>null).then(x=>{S.nbaGames=x||S.nbaGames||[];}):
        id==='nba-spots'?readSnapshot('nba-trends-games.json',20000).catch(()=>null).then(x=>{S.nbaGames=x||S.nbaGames||[];}):null,
      id==='nba-jackpot'?Promise.all([readSnapshot('models/nba-situations-packed.json',20000),import('./nba-pack.mjs')]).then(([x,m])=>m.unpack(x)).catch(()=>null).then(x=>{S.nbaSituations=x||S.nbaSituations||null;}):null]);
    extras.catch(()=>{});   // a failure is met where it is awaited
    const [,data,dayGames,injuries,publishedOdds,lineups,models,fanatics,jackpotRecord,lab]=await Promise.all([Promise.all([need(s),loadPageCode(id)]),dataFor(s,year,{parlays:nbaDraftPricing(id)||nflParlayViews.has(id)}),
      slate,
      id==='court'&&d===dateKey()?nbaInjuryReport().then(x=>x??injuriesFor(s)):injuriesFor(s),published,
      s==='nhl'?get(dataURL('live/nhl-lineups-'+d+'.json'),{}):{},
      nflLiveViews.has(id)?nflParlayInputs(year,id):id==='basket'?basketInputs():id==='nba-roles'?nbaRoleInputs(d):null,
      id==='nba-jackpot'&&d===dateKey()?readFanaticsBoard():['nfl-td-jackpot','nfl-tdboard'].includes(id)?readFanaticsTd():null,
      // Graded Fanatics Jackpot record, built from the leg trackers at deploy time.
      ['nba-jackpot','nfl-td-jackpot','nba-parlays'].includes(id)?readSnapshot('tracker/jackpot-record.json',20000):
        ['nhl-props','ice','hat','crease','nhl-ensemble'].includes(id)?readSnapshot('tracker/goal-record.json',20000):null,
      // Research Log measurements; the Same-Game Pricer takes its nightly correlations from them.
      ['nba-lab','nba-sgp'].includes(id)?readSnapshot('tracker/lab.json',20000):null]);
    if(token!==req)return;
    if(!data)throw new Error('The season archive is unavailable.');
    if(['nhl-props','ice','hat','crease','nhl-ensemble'].includes(id))S.goalRecord=jackpotRecord||S.goalRecord||null;
    else S.jackpotRecord=jackpotRecord||S.jackpotRecord||null;
    S.lab=lab||S.lab||null;
    const [priceBoard]=await extras;
    const propBoard=id==='nba-props'?await nbaPropPrices(d,dayGames||[],publishedOdds,S.f.nbaPropBoard):null;
    if(id==='court')await Promise.all([['nbaTotals','totals'],['nbaLeans','leans'],['kingCalls','king-calls'],['nightReview','night-review']].map(async([k,f])=>{S[k]=await readSnapshot('tracker/nba-'+f+'.json',8000).catch(()=>null)||S[k]||null;}));
    if(id==='court')S.courtQuotes=await courtQuotes(d)??(S.courtQuotes?.day===d?S.courtQuotes:null);
    if(id==='nfl-parlays')S.nflOpportunity=await readSnapshot('models/nfl-opportunity.json',20000).catch(()=>null)||S.nflOpportunity||null;
    if(token!==req)return;
    const odds=priceBoard?.quotes??propBoard?.quotes??publishedOdds;
    if(priceBoard)S.f.nbaPriceBoard=priceBoard;
    if(['nfl-td-jackpot','nfl-tdboard'].includes(id))S.fanaticsTd=fanatics||S.fanaticsTd||[];
    if(id==='nba-jackpot'){
      S.f.nbaJackpotBoard=fanatics;
      S.f.nbaJackpotQuotes=pageCode['nba-jackpot'].nbaJackpotQuotes(fanatics,dayGames||[],d);
    }
    if(propBoard)S.f.nbaPropBoard=propBoard;
    if(s==='nba'){S.hoops=year;S.f.nbaFollowToday??=d===dateKey();}
    if(s==='nhl')S.ice=year;
    S.data=data;S.odds=odds;S.injuries=injuries;S.lineups=lineups;
    // GOING LONG Suggested Parlays: model feed, snap and coverage data, kickoff forecasts, and the live injury report
    // (inactives post about 90 minutes before kickoff, often between hourly refreshes).
    S.models=models?.models||null;S.extra=models?.extra||null;S.weather=models?.weather||null;
    S.nflAvailability=models?.availability||null;
    S.nflProjections=models?.projections||null;
    if(S.nflAvailability)scheduleNflCheck(S.nflAvailability.checkedAt);
    S.nflQbHistory=models?.qbHistory||null;
    S.nflAlternates=models?.nflAlternates||null;
    S.nflTeammateHistory=models?.teammateHistory||null;
    S.nflTrendsFeed=models?.trends||null;
    if(Object.keys(models?.injuries||{}).length)S.injuries=models.injuries;
    if(id==='nba-roles'){S.f.nbaRoleInjuryChecked=models?.checked||null;S.f.nbaTrackingStats=models?.tracking||null;}
    S.fbLog=models?.fbLog||null;S.tdLog=models?.tdLog||null;
    if(s==='nfl'){
      const sched=data.schedule?.filter(g=>+g.id.slice(0,4)===S.year)||[];
      const linked=sched.find(g=>g.id===S.f.requestedNflGame);
      if(linked)S.week=linked.week;
      // The TD Jackpot needs a Sunday or Thursday game still to come, so after Sunday it opens on the next week.
      if(id==='nfl-td-jackpot')S.week??=sched.find(g=>jackpotAhead(g))?.week;
      S.week??=sched.find(g=>g.date>=today)?.week??sched.at(-1)?.week??1;
      S.games=sched.filter(g=>g.week===S.week).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    }else if(dayGames)S.games=dayGames;
    else if(s==='nhl')S.games=[...new Map(Object.values(data.schedule||{}).flat().filter(g=>g.date===d).map(g=>[g.id,g])).values()].sort((a,b)=>a.iso.localeCompare(b.iso));
    else S.games=[];
    const preferred=S.games.find(g=>S.f.requestedGame&&String(g.id)===S.f.requestedGame)||S.games.find(g=>g.id===S.f.requestedNflGame)||S.games.find(g=>g.id===savedGames[s]);
    S.f.requestedGame=null;
    const jumpToField=id==='nfl-preview'&&preferred&&preferred.id===S.f.requestedNflGame&&new URLSearchParams(location.search).get('view')==='field';
    S.f.requestedNflGame=null;
    const future=id==='nfl-sgp'||id==='nfl-preview'?upcomingNflGames(S.games,Date.now()):[];
    const upcoming=id==='nfl-sgp'?future.find(g=>odds.some(q=>q.date===g.date&&q.a===g.a&&q.h===g.h)):future[0];
    S.game=preferred||upcoming||S.games.find(g=>!final(g))||(s==='nba'&&['keys','basket'].includes(id)?S.games.at(-1):S.games[0])||null;
    rememberSgpGame();
    if(S.game){S.f.away=S.game.a;S.f.home=S.game.h;}
    if(id==='shotcharts'&&S.game){S.f.offense=S.game.a;S.f.defense=S.game.h;}
    if(isMulti(id)){
      if(id==='ice'){
        const groups={};S.games.forEach(g=>(groups[g.iso]??=[]).push(g));
        S.f.multi=(Object.values(groups).sort((a,b)=>b.length-a.length)[0]||[]).map(g=>g.id);
      }else S.f.multi=S.games.map(g=>g.id);
      S.f.teamFilter=null;
    }
    if(id==='nba-props'&&!S.f.touchedPricing&&odds.length&&odds.some(x=>S.route.title==='All Props'||x.market===(S.route.title==='Assist Spots'?'Assists':S.route.title)))S.f.pricing='With A Line';
    S.loaded=true;
    S.f.proFailures=0;
    render({scrollGame:true});
    if(id==='nfl-preview'&&S.f.view==='Matchup Map'&&preferred) $('.duel')?.scrollIntoView({block:'start'});
    if(jumpToField)$('.film')?.scrollIntoView({block:'start'});
    loadLineStats();
    tickScores();
  }catch(e){if(token!==req)return;proLoadFailed('The public data could not load.');console.error(e);}
}
// The published injury report is usually minutes old, so the first live check can wait until it is ten. Within two hours
// of a kickoff it still runs at once: inactives post about 90 minutes before the game.
function scheduleNflCheck(checkedAt,now=Date.now()){
  const age=now-Date.parse(checkedAt);
  const near=(S.data.schedule||[]).some(g=>{const until=Date.parse(kickoff(g.date,g.time))-now;return until>0&&until<2*3600000;});
  if(near||!(age<10*60000))return;
  S.f.nflParlayNext=now+10*60000-Math.max(0,age);
  S.f.nflProjectionNext=S.f.nflParlayNext;
}
function proLoadFailed(message){
  const retry=S.route.sport==='nba'||S.route.sport==='nfl';
  S.f.proFailures=(S.f.proFailures||0)+1;
  S.f.proRetry=Date.now()+Math.min(5,2**(S.f.proFailures-1))*60000;
  S.error=failed(message+(retry?' This page will retry automatically when online.':' Try again in a moment.'));
  render();
}
function rememberSgpGame(){
  if(S.route.id!=='nfl-sgp')return;
  const url=new URL(location.href);
  if(S.game)url.searchParams.set('game',S.game.id);else url.searchParams.delete('game');
  if(url.href!==location.href)history.replaceState(history.state,'',url);
}
function chooseGame(g,scroll=false){
  if(!g)return;
  // GOING YARD: a game filters the page; tapping the same game again shows every game.
  if(S.route.sport==='mlb'){S.f.allGames=!S.f.allGames&&S.game?.id===g.id;S.game=S.f.allGames?null:g;render({scrollGame:scroll});return;}
  if(S.route.id==='nfl-preview'&&g.id!==S.game?.id){
    for(const field of ['filmPlayer','filmYard','filmOffer','filmQB'])delete S.f[field];
    const url=new URL(location.href);
    url.searchParams.set('game',g.id);
    history.replaceState(history.state,'',url);
  }
  S.game=g;savedGames[S.route.sport]=g.id;
  rememberSgpGame();
  S.lineStats={};
  S.f.away=g.a;S.f.home=g.h;
  if(S.route.id==='nhl-props'||S.route.id==='nba-props')S.f.allGames=false;
  if(S.route.id==='shotcharts'){S.f.offense=g.a;S.f.defense=g.h;S.f.player=null;}
  render({scrollGame:scroll});
  loadLineStats();
}
function loadLineStats(){
  if(S.route.id!=='nhl-lines'||!S.game)return;
  const g=S.game,token=req,d=S.day;
  S.lineStats={};
  // The line file exists only once lineups are posted: ask the manifest first so a game without one is not a 404.
  get(dataURL('live/manifest.json'),null).then(m=>{const name='nhl-lines-'+d+'-'+g.a+'-'+g.h+'.json';return !m||JSON.stringify(m).includes(name)?get(dataURL('live/'+name),{}):{};}).then(x=>{
    if(token!==req||S.game?.id!==g.id)return;
    S.lineStats=x;render();
  });
}
function updateField(k,v){
  if(['christmasSearch','christmasSport','christmasType'].includes(k))S.f.christmasPoolLimit=24;
  const mapTop=k==='mapSide'||k==='mapStat'?$('.duel')?.getBoundingClientRect().top:null;
  if(k==='mapSide')S.f.filmSide=v;
  if(k==='view'&&S.route.id==='nfl-preview'){
    const url=new URL(location.href);
    if(v==='Matchup Map')url.searchParams.set('view','map');else url.searchParams.delete('view');
    history.replaceState(history.state,'',url);
  }

  if(k==='filmGame'){
    const game=upcomingNflGames(S.games,Date.now()).find(g=>g.id===v);
    if(!game){render();return;}
    chooseGame(game);
    $('.film')?.scrollIntoView({block:'start'});
    return;
  }
  if(k==='date'){
    if(v&&v!==S.day){S.day=v;S.f.nbaFollowToday=v===dateKey();S.f.gameFilter='All games';S.sort=null;load();}
    return;
  }
  if(k==='notes'){store('note:'+notesKey(),v);return;}
  if(k==='away'||k==='home'){
    const a=k==='away'?v:S.f.away,h=k==='home'?v:S.f.home;
    if(a===h){toast('Choose two different teams.');render();return;}
    S.f[k]=v;S.game=S.games.find(g=>g.a===a&&g.h===h)||null;
    render();return;
  }
  if(k==='offense')S.f.player=null;
  if(k==='filmSide'||k==='mapSide'||k==='filmPlayer'){delete S.f.filmYard;delete S.f.filmOffer;}
  if(k==='filmSide'||k==='mapSide'){delete S.f.filmPlayer;delete S.f.filmQB;}
  if(k==='filmPlayer'&&['QB links','Injuries','Defense DNA'].includes(S.f.filmPanel))S.f.filmPanel='Touchdowns';
  if(k==='pricing')S.f.touchedPricing=true;
  S.f[k]=v;
  if(S.route.id==='tracker'){
    S.f.trackerHistoryLimit=40;
    if(k.startsWith('tracker'))S.sort=null;
  }
  if(S.route.sport==='cbb'&&S.route.id==='college-slate'&&['collegeDay','cbbForecastFilter','cbbForecastOrder','cbbWinnerOdds','search'].includes(k))delete S.f['rows:cbb-forecast'];
  if(S.route.id==='myplays'&&lastDialog==='wheel'&&$('#dialog').open){wheel(false);return;}
  render();
  if(mapTop!=null&&$('.duel'))window.scrollBy(0,$('.duel').getBoundingClientRect().top-mapTop);
  if(k==='filmPlayer'&&matchMedia('(max-width:950px)').matches)
    $('.film-right')?.scrollIntoView({block:'start'});
}
function clearForecastLink(){
  const url=new URL(location.href);
  if(!url.searchParams.has('match'))return;
  for(const key of ['match','issued','day'])url.searchParams.delete(key);
  history.replaceState(history.state,'',url);
}
function changePeriod(n){
  if(isModel(S.route.id)){if(M.models?.modelStep(n)){clearForecastLink();render();}return;}
  if(S.route.sport==='nfl'){
    const list=[...new Set((S.data.schedule||[]).filter(g=>+g.id.slice(0,4)===S.year).map(g=>g.week))].sort((a,b)=>a-b);
    const next=list[list.indexOf(S.week)+n];if(next==null)return;
    S.week=next;
  }else{
    S.day=dateAdd(S.day,n);
    S.f.nbaFollowToday=S.day===dateKey();
  }
  S.f.gameFilter='All games';S.sort=null;load();
}
const showLine=p=>{
  const label=[p.line==null?'No market line':(p.side||'Over')+' '+p.line,p.odds??'No price',p.provider].filter(Boolean).join(' · ');
  dialog(p.title,`<p class="subtle">${esc(label)}</p>`+grid(2,[card('Season Average',esc(round(p.average,2))),card('Projection',esc(round(p.projection,2)))])+
    `<p><label class="field">${playCheck(p)} Save to My Plays</label></p>`);
};
function savePlay(p,on){
  const list=local('plays',[]),i=list.findIndex(x=>playKey(x)===playKey(p));
  if(on&&i<0){list.push({...p,saved:Date.now()});if(store('plays',list))toast('Saved to My Plays');}
  if(!on&&i>=0){const [gone]=list.splice(i,1);if(store('plays',list))toast('Removed from My Plays',{label:'Undo',run:()=>{const now=local('plays',[]);now.splice(Math.min(i,now.length),0,gone);store('plays',now);document.querySelectorAll('[data-play]').forEach(x=>{if(playKey(JSON.parse(x.dataset.play))===playKey(gone))x.checked=true;});if(S.route.id==='myplays'||document.querySelector('.notes'))render();toast('Back in My Plays');}});}
  document.querySelectorAll('[data-play]').forEach(x=>{if(playKey(JSON.parse(x.dataset.play))===playKey(p))x.checked=on;});
  if(S.route.id==='myplays'||document.querySelector('.notes'))render();
}
// Bets from your slip. Returns how many were new.
function saveBets(legs,price=null,book=null){
  const list=local('plays',[]), have=new Set(list.map(playKey));let n=0;
  for(const x of legs){const p=playOf(x,price,book,x.start?dateKey(new Date(x.start)):dateKey());if(!have.has(playKey(p))){list.push({...p,saved:Date.now()});have.add(playKey(p));n++;}}
  if(n&&!store('plays',list))return 0;
  if(S.route.id==='myplays')load();
  return n;
}
function graded(p){
  const y=seasonFor(p.sport,p.date),data=playArchive[p.sport+':'+y];
  if(!data)return {value:null,label:'Pending'};
  const old=S.data;S.data=data;
  let value;
  try{value=M[p.sport]?M[p.sport].result(p):null;}finally{S.data=old;}
  if(value===undefined)return {value:null,label:'Tracked'};   // a bet type My Plays keeps but cannot grade
  if(value==null||p.line==null)return {value,label:value==null?'Pending':'Tracked'};
  const threshold=Number(p.line)*(p.market==='Spread'?-1:1);
  return {value,label:value===threshold?'Push':(p.side==='Under'?value<threshold:value>threshold)?'Won':'Lost'};
}
function playList(rows=local('plays',[]).map(p=>({p,r:graded(p)}))){
  const terms=(S.f.search||'').toLowerCase().trim().split(/\s+/);
  return rows.filter(({p,r})=>(S.f.when==='Everything'||S.f.when===p.date)&&(S.f.playType==='Every Type'||S.f.playType===p.market)
    &&(S.f.grade==='All'||S.f.grade===r.label)&&terms.every(word=>[p.title,p.team,p.sport,p.market,p.provider].join(' ').toLowerCase().includes(word)))
    .sort((a,b)=>b.p.saved-a.p.saved);
}
// A saved bet whose game is still ahead opens at the book again.
function playLink(p){
  if(!['nba','nfl'].includes(p.sport)||p.date<dateKey()||p.line==null)return '';
  const own=p.slip?{sport:p.sport,player:p.slip.player,market:p.slip.q.m,side:p.side,line:p.line}:{sport:p.sport,player:String(p.title).split(' · ')[0],market:p.market,side:p.side||'Over',line:p.line};
  return p.slip?.a?'':slipBet({...own,day:p.date,book:p.provider||undefined,price:p.odds??undefined})+' ';
}
function myPlays(){
  const all=local('plays',[]),rows=all.map(p=>({p,r:graded(p)}));
  const counts={All:all.length};
  for(const {r} of rows)counts[r.label]=(counts[r.label]||0)+1;
  // Removing the last play in a filter must not leave an invisible filter applied.
  if(!counts[S.f.grade])S.f.grade='All';
  if(!all.some(p=>p.date===S.f.when))S.f.when='Everything';
  if(!all.some(p=>p.market===S.f.playType))S.f.playType='Every Type';
  const show=playList(rows);
  const head=`<h1>My Plays ${info('Check the box next to a player line to save it. When the public archive has a result, priced plays are graded against the saved line.')}</h1>`;
  const backupTools=btn('Back up','backup','')+`<button type="button" class="pill" data-act="restorePlays">Restore</button><input type="file" accept=".json,application/json" data-restore hidden>`;
  const exports=btn('Parlay Wheel','wheel','')+btn('Photo Export','photo','');
  if(!all.length)return head+box('Your first play',
    `<p>Tap <strong>+</strong> beside a price to put it on your slip, then save it here. The line, price and result stay on this page.</p>
    <nav class="start-plays" aria-label="Find player props"><a class="pill primary" href="${href('up/all-props.html')}">NBA props →</a><a class="pill" href="${href('long/player-props.html#receiving')}">NFL props →</a></nav>
    <p class="subtle">Plays stay in this browser. Restore a backup to bring them over from another device.</p>`+tools(backupTools+exports,'play-actions'));
  const grades=['All','Pending','Won','Lost','Push','Tracked'].filter(k=>counts[k]);
  return head+tools(grades.map(k=>btn(k+' ('+counts[k]+')','set','grade:'+k,S.f.grade===k?'on':'')).join(''),'play-grades')+
    tools(search('Player, team or book')+select('When','when',['Everything',...new Set(all.map(p=>p.date))])+
      select('Type','playType',['Every Type',...new Set(all.map(p=>p.market))])+btn('Clear filters','clearPlaysView',''),'play-filters')+
    tools(exports+backupTools,'play-actions')+
    box('',show.length?table(['Play','League','Date','Line','Price','Result','Status',''],show.map(({p,r})=>[
      esc(p.title),esc(p.sport.toUpperCase()),esc(p.date),esc(p.line==null?p.side||'—':(p.side||'Over')+' '+p.line),
      cell((r.label==='Pending'?playLink(p):'')||(esc(p.odds??'—')+' '+esc(p.provider||''))+' '+btn('Edit','editPlayPrice',playKey(p),'outline')),
      esc(r.value??'—'),cell(r.label,r.label==='Won'?'good heat':r.label==='Lost'?'bad heat':''),btn('Remove','remove',playKey(p))]),
      {sort:'myplays',wrap:'box',cls:'standard record-list saved-plays'}):
      empty('No saved plays match these filters.'));
}
// Backups hold every GOING setting saved in this browser: plays, picks, notes, saved parlays and filters.
const PREFIX='suite:';
function backup(){
  try{localStorage.length;}catch{toast('This browser blocks saved data, so there is nothing to back up.');return;}
  const data={};
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(PREFIX))data[k.slice(PREFIX.length)]=localStorage.getItem(k);}
  // The MLB bet journal and its settings use hr-board's own names.
  const yard={};
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^gy_/.test(k))yard[k]=localStorage.getItem(k);}
  const blob=new Blob([JSON.stringify({app:'GOING',version:1,saved:new Date().toISOString(),data,yard},null,1)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`going-backup-${today}.json`;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast(`Backed up ${local('plays',[]).length} plays and ${Object.keys(data).length} saved settings${yard.gy_bets?', with your MLB bets':''}.`);
}
// Restoring merges: plays from the file are added to the ones here, and other settings fill in only where this browser has none.
async function restore(file){
  let parsed;
  try{parsed=JSON.parse(await file.text());}catch{toast('That file is not a GOING backup.');return;}
  if(parsed?.app!=='GOING'||typeof parsed.data!=='object'){toast('That file is not a GOING backup.');return;}
  let added=0,filled=0;
  const put=(k,v)=>{try{if(localStorage.getItem(k)!=null)return false;localStorage.setItem(k,v);return true;}catch{return false;}};
  for(const [k,raw] of Object.entries(parsed.data)){
    if(typeof raw!=='string')continue;
    if(k==='plays'){
      let incoming=[];try{incoming=JSON.parse(raw);}catch{}
      const list=local('plays',[]),have=new Set(list.map(playKey));
      for(const p of Array.isArray(incoming)?incoming:[])if(p&&!have.has(playKey(p))){list.push(p);have.add(playKey(p));added++;}
      if(!store('plays',list))return;
    }else if(put(PREFIX+k,raw))filled++;
  }
  // The MLB bet journal: bets from the file join the ones here; its settings fill in only where this browser has none.
  let bets=0;
  for(const [k,raw] of Object.entries(parsed.yard||{})){
    if(!/^gy_\w+$/.test(k)||typeof raw!=='string')continue;
    if(k!=='gy_bets'){if(put(k,raw))filled++;continue;}
    const read=x=>{try{const v=JSON.parse(x);return Array.isArray(v)?v.filter(b=>b?.id!=null):[];}catch{return [];}};
    const list=read(localStorage.getItem(k)),have=new Set(list.map(b=>String(b.id)));
    for(const b of read(raw))if(!have.has(String(b.id))){list.push(b);have.add(String(b.id));bets++;}
    if(bets)localStorage.setItem(k,JSON.stringify(list));
  }
  toast(`Restored ${added} new ${added===1?'play':'plays'}${bets?`, ${bets} MLB ${bets===1?'bet':'bets'}`:''} and ${filled} ${filled===1?'setting':'settings'}.`);
  load();
}
const wheelState={checked:new Set(),pending:true,legs:2,result:[]};
function wheel(reset=true){
  lastDialog='wheel';const p=playList().filter(x=>!wheelState.pending||x.r.label==='Pending').map(x=>x.p);
  if(reset){wheelState.checked=new Set(p.map(playKey));wheelState.result=[];}
  dialog('Parlay Wheel',`<p class="subtle">Pick the plays that go on your wheel.</p>`+
    tools(select('When','when',['Everything',...new Set(local('plays',[]).map(p=>p.date))])+`<label class="field"><input type="checkbox" data-field="wheelPending" ${wheelState.pending?'checked':''}> Pending Plays Only</label>`+btn('Check All','wheelAll','yes')+btn('Uncheck All','wheelAll','no'))+
    (p.length?p.map(x=>`<div><label class="field"><input type="checkbox" data-wheel="${esc(playKey(x))}" ${wheelState.checked.has(playKey(x))?'checked':''}> ${esc(x.title)}</label></div>`).join(''):empty('No plays for this filter. Uncheck Pending Plays Only to use graded ones.'))+
    tools(`<label class="field">Legs <input type="number" min="1" max="12" value="${wheelState.legs}" data-field="wheelLegs"></label>`+btn('Spin Wheel','spin','','primary')+`<span class="subtle">${p.filter(x=>wheelState.checked.has(playKey(x))).length} plays</span>`)+
    (wheelState.result.length?grid(1,wheelState.result.map(x=>card(esc(x.title),esc(x.side||'')+' '+esc(x.line??'')))):''));
}
const photoState={results:false,columns:'Auto'};
function photo(){
  lastDialog='photo';const show=playList(),n=photoState.columns==='Auto'?Math.max(1,Math.min(3,Math.ceil(show.length/6))):Number(photoState.columns);
  dialog('Photo Export',`<p class="subtle">Every play shown (${show.length}).</p>`+tools(`<label class="field"><input type="checkbox" data-field="photoResults" ${photoState.results?'checked':''}> Show results</label><span class="subtle">Columns:</span>`+
    ['Auto','1','2','3','4'].map(k=>btn(k,'photoCol',k,photoState.columns===k?'on':'')).join('')+btn('Save image','export','My Plays','primary'))+
    `<div id="photo-preview">${show.length?grid(n,show.map(({p,r})=>`<div class="card"><h3>${esc(p.title)}</h3><p>${esc(p.side||'')} ${esc(p.line??'')} ${esc(p.odds??'')}${photoState.results?' · '+esc(r.label):''}</p></div>`)):empty('No plays to show.')}</div>`,true);
}
function performance(s){
  const rows=local('plays',[]).filter(p=>p.sport===s.toLowerCase()).map(p=>[p,graded(p)]);
  dialog('YTD Play Performance',`<p class="subtle">Results of the plays you saved in this browser.</p>`+
    grid(3,['Won','Lost','Push'].map(k=>card(k,String(rows.filter(([,r])=>r.label===k).length))))+
    table(['Play','Line','Price','Result','Grade'],rows.map(([p,r])=>[esc(p.title),esc(p.line??'—'),esc(p.odds??'—'),r.value??'—',r.label])),true);
}
// Internal links are real hrefs under BASE; intercept them so the shell is not reloaded.
const internal=a=>{
  if(!a||a.target||a.origin!==location.origin||!a.pathname.startsWith(BASE))return false;
  const rel=decodeURIComponent(a.pathname.slice(BASE.length)).replace(/(^|\/)index\.html$/,'$1');
  return routes.some(r=>r.path===rel+a.hash||r.path===rel||(rel&&r.path.split('#')[0]===rel));
};
// Links to a part of the page that is already open. They scroll; from another page, the link opens its page as usual.
const jumps={picksGo:'#tonight-picks',safeGo:'#build-parlay',lagGo:'#open-book-lag'};
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href]'), spot=a&&jumps[a.dataset.act]&&$(jumps[a.dataset.act]);
  if(spot&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();spot.scrollIntoView({behavior:'smooth',block:'start'});return;}
  if(a&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&internal(a)){e.preventDefault();routeTo(a.pathname+a.search+a.hash);return;}
  const t=e.target.closest('[data-act]');
  if(!t){if(menu&&!e.target.closest('.nav')){menu=null;header();}return;}
  const {act,v}=t.dataset;
  if(act==='navToggle'){
    navExpanded=!navExpanded;menu=null;header();
    $(navExpanded?'#tools-nav .navbutton':'.nav-toggle').focus({preventScroll:true});
    return;
  }
  if(act==='menu'){menu=menu===v?null:v;header();focusNavMenu(v);return;}
  if(act==='arena'){switchGame(v);return;}
  if(act.startsWith('safe')){homeParlayAction(act,v);return;}
  if(act==='explore'){if(menu){menu=null;header();}directory(v==='props'?'props':'',S.route.sport);return;}
  if(act==='theme'){const theme=document.documentElement.dataset.theme==='light'?'dark':'light';store('theme',theme);document.documentElement.dataset.theme=theme;header();if(S.route.sport==='nhl'||S.route.id==='home')render({keepPosition:true});window.dispatchEvent(new Event('going:palette'));return;}
  if(act==='copyTicket'){navigator.clipboard?.writeText(v).then(()=>toast('Ticket copied'),()=>toast('This browser blocked copying.'))??toast('This browser blocked copying.');return;}
  if(act==='close'){$('#dialog').close();return;}
  if(act==='info'){dialog('How to read this','<p class="subtle">'+esc(v)+'</p>');return;}
  if(act==='compareBout'){
    S.f.fightBout=v;render();
    const section=$('#fight-comparison');
    section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});return;
  }
  if(act==='modelBoard'){
    const active=$('#main .game.on');
    active?.focus({preventScroll:true});active?.scrollIntoView({block:'center',inline:'center'});return;
  }
  if(act==='step'){changePeriod(+v);return;}
  if(act==='retry'){S.error=null;load();return;}
  if((S.route.id==='nfl-trends'||S.route.id==='fbs-trends')&&act.startsWith('trends')){if(M.nflTrends.trendsAction(act,v))render();return;}
  if(S.route.id==='nba-trends'&&act.startsWith('nbaTrend')){if(M.nbaTrends.nbaTrendsAction(act,v))render();return;}
  if(S.route.id==='going-ladders'&&act.startsWith('ladders')){
    if(act==='laddersRefresh'){S.f.laddersNext=0;void tickScores();return;}
    if(M.goingLadders.goingLaddersAction(act,v,S.goingLadders))render({keepPosition:true});
    return;
  }
  if(S.route.id==='christmas-ladder'&&act.startsWith('christmas')){
    if(act==='christmasRefresh'){S.f.christmasNext=0;void tickScores();return;}
    if(act==='christmasPool'){
      $('#christmas-prop-pool')?.scrollIntoView({block:'start'});
      $('[data-field="christmasSearch"]')?.focus({preventScroll:true});
      return;
    }
    M.christmasLadder.ladderAction(act,v,S.christmasLadder);
    if(!$('#dialog').open)render({keepPosition:true});
    if(act==='christmasMode')$('[data-act="christmasMode"][aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }
  if(act==='nflParlayCheck'){if(S.loaded&&nflLiveViews.has(S.route.id))tickNflInputs(true);return;}
  if(act==='parlayTargetRefill'&&S.route.id==='nfl-target-odds'){runTargetBuild(act,v);return;}
  if(act==='nbaParlayCheck'){if(S.loaded&&nbaDraftPricing(S.route.id))tickNbaInputs(true);return;}
  if(act==='nbaCourtCheck'){if(S.loaded&&S.route.id==='court'&&S.day===dateKey())tickNbaInputs(true);return;}
  if(isModel(S.route.id)&&M.models?.modelAction(act,v)){clearForecastLink();render();return;}
  if(S.route.id==='sources'&&M.sources?.sourcesAction(act,v)){render();return;}
  if(S.route.id==='tracker'&&M.tracker?.trackerAction(act,v)){
    render();
    if(['trackerBack','trackerDrill','trackerRestore','trackerReset'].includes(act)){
      const section=$(act==='trackerBack'?'#tracker-compare':'#tracker-summary');
      section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});
    }
    return;
  }
  if(trackerOf(S.route.id)&&M[trackerOf(S.route.id)]?.parlayTrackerAction(act,v)){render();return;}
  if(act==='game'){chooseGame(S.games.find(g=>g.id===v));return;}
  if(act==='gameStep'){chooseGame(S.games[S.games.indexOf(S.game)+Number(v)],true);return;}
  if(act==='set'){
    const i=v.indexOf(':'),k=v.slice(0,i);let val=v.slice(i+1);
    if(k==='plays')val=val==='1';
    trackFilters(()=>updateField(k,val));return;
  }
  if(act==='sort'){
    const i=v.lastIndexOf(':'),key=v.slice(0,i),col=Number(v.slice(i+1));
    const scroll=t.closest('.tablewrap')?.scrollLeft??0;
    S.sort={table:key,col,desc:S.sort?.table===key&&S.sort?.col===col?!S.sort.desc:true};
    render({keepPosition:true});
    const button=$(`#main [data-act="sort"][data-v="${CSS.escape(v)}"]`);
    if(button){button.closest('.tablewrap').scrollLeft=scroll;button.focus({preventScroll:true});}
    return;
  }
  if(act==='flip'){trackFilters(()=>{S.f[v]=!S.f[v];render();});return;}
  if(act==='slipAdd'){const on=toggleLeg(JSON.parse(t.dataset.add));if(on)toast('Added to your slip');return;}
  if(act.startsWith('slip')&&slipAction(act,v,saveBets))return;
  if(act==='rowMore'){const row=t.closest('tr'),open=row.classList.toggle('open');t.textContent=open?'Less':'Details';return;}
  if(act==='moreRows'){const i=v.lastIndexOf(':');S.f['rows:'+v.slice(0,i)]=Number(v.slice(i+1));render();return;}
  if(act==='player'){M[S.route.sport]?.player(v);return;}
  if(act==='line'){showLine(JSON.parse(v));return;}
  if(act==='export'){
    toast('Making your picture');
    import('./save-image.mjs').then(m=>m.saveImage(v,lastDialog==='photo'?$('#photo-preview'):m.pictureOf(t,$('#main')))).then(()=>toast('Picture ready'),()=>toast('The picture could not be made. Please try again.'));
    return;
  }
  if(act==='performance'){performance(v);return;}
  if(act==='shotMatch'){[S.f.offense,S.f.defense]=v.split(':');S.f.player=null;render();return;}
  if(act==='typeOpen'){S.f.typeFilter=v;S.f.view='Every Player';render();return;}
  if(act==='marketFilter'){
    const list=new Set(S.f.markets|| (S.route.sport==='nba'?['Points','Threes','Assists','Rebounds']:['Shots on Goal','Anytime Goals','Points','Saves']));
    if(list.has(v))list.delete(v);else list.add(v);
    trackFilters(()=>{S.f.markets=[...list];render();});return;
  }
  if(act==='multi'||act==='allmulti'||act==='clearmulti'||act==='multiTime'){
    const list=new Set(S.f.multi||[]);
    S.f.multi=act==='allmulti'?S.games.map(g=>g.id):act==='clearmulti'?[]:act==='multiTime'?S.games.filter(g=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}).format(new Date(g.iso))===v).map(g=>g.id):(list.has(v)?list.delete(v):list.add(v),[...list]);render();return;
  }
  if(act==='teamPromo'){S.f.teamFilter=S.f.teamFilter===v?null:v;render();return;}
  if(act==='pick'||act==='confidence'){
    const i=v.indexOf(':'),key=v.slice(0,i),val=v.slice(i+1),all=local('picks',{}),g=(all[S.game.id]??={}),p=(g[key]??={});
    p[act==='pick'?'label':'confidence']=val;store('picks',all);render();return;
  }
  if(act==='editPlayPrice'){
    const play=local('plays',[]).find(p=>playKey(p)===v);
    if(!play)return;
    dialog('Edit saved price',`<label class="field">American odds <input type="text" data-play-price="${esc(v)}" value="${esc(play.odds??'')}" placeholder="+125 or -110" autocomplete="off"></label>`+
      tools(btn('Save price','savePlayPrice',v,'primary'))+'<p class="tiny" data-price-error role="status"></p>');
    return;
  }
  if(act==='savePlayPrice'){
    const dialogNode=$('#dialog'),input=dialogNode.querySelector('[data-play-price]');
    const value=americanNumber(input?.value);
    if(!Number.isSafeInteger(value)){
      dialogNode.querySelector('[data-price-error]').textContent='Enter American odds such as +125 or -110.';
      input?.focus();
      return;
    }
    const plays=local('plays',[]),play=plays.find(p=>playKey(p)===v);
    if(play){play.odds=value;if(store('plays',plays))toast('Saved price updated');}
    dialogNode.close();
    render();
    return;
  }
  if(act==='restorePlays'){$('[data-restore]')?.click();return;}
  if(act==='clearPlaysView'){S.f=viewSetup(S.route,'');S.sort=null;render();return;}
  if(act==='remove'){const p=local('plays',[]).find(p=>playKey(p)===v);if(p)savePlay(p,false);return;}
  if(act==='wheel'){wheel();return;}
  if(act==='wheelAll'){wheelState.checked=v==='yes'?new Set(playList().filter(x=>!wheelState.pending||x.r.label==='Pending').map(x=>playKey(x.p))):new Set();wheel(false);return;}
  if(act==='spin'){
    const list=playList().filter(x=>(!wheelState.pending||x.r.label==='Pending')&&wheelState.checked.has(playKey(x.p))).map(x=>x.p);
    for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
    wheelState.result=list.slice(0,wheelState.legs);wheel(false);return;
  }
  if(act==='photo'){photo();return;}
  if(act==='backup'){backup();return;}
  if(act==='photoCol'){photoState.columns=v;photo();return;}
  if(S.route.sport==='mlb'&&M.mlb){const r=M.mlb.action(act,v);if(r){if(typeof r==='string')toast(r);render();return;}}
  if(S.route.id==='nba-jackpot'&&act.startsWith('nbaJackpot')&&M.nba?.action(act,v,t)){render({keepPosition:true});return;}
  if(S.route.id==='nba-sgp'&&act.startsWith('sgp')&&M.nba?.action(act,v,t)){render({keepPosition:true});return;}
  if(M[S.route.sport]?.action?.(act,v,t)&&(act.startsWith('parlay')||act.startsWith('fb')||act.startsWith('td')||act.startsWith('nbaProp')||act.startsWith('maker')))
    render({keepPosition:act.startsWith('maker')||act.startsWith('parlayTarget')||act==='parlayNflBuilderRange'});
});
// Image events do not bubble, so one capturing listener replaces inline handlers, which the page's content policy blocks.
document.addEventListener('error',e=>{
  const img=e.target;
  if(!img.matches?.('img[data-fail]'))return;
  if(img.srcset)img.removeAttribute('srcset');else img.remove();
},true);
document.addEventListener('load',e=>{if(e.target.matches?.('img[data-show]'))e.target.removeAttribute('data-show');},true);
document.addEventListener('submit',e=>{
  if(S.route.id==='going-ladders'&&e.target.matches('[data-going-ladder]')){
    e.preventDefault();
    if(M.goingLadders.goingLaddersSubmit(e.target,S.goingLadders)){
      $('#dialog').close();
      render({keepPosition:true});
    }
    return;
  }
  if(S.route.id==='christmas-ladder'&&e.target.matches('[data-christmas-price-form]')){
    e.preventDefault();
    const {key,price,cashReturn}=e.target.elements;
    const cash=cashReturn?.value??'';
    const saved=e.target.dataset.christmasPriceForm==='saved'?M.christmasLadder.saveLadderOdds(key.value,price.value,cash):
      M.christmasLadder.ladderAction('christmasPick',key.value,S.christmasLadder,Date.now(),price.value,cash);
    if(saved){
      $('#dialog').close();
      render({keepPosition:true});
    }
    return;
  }
  if(S.route.id==='christmas-ladder'&&e.target.matches('[data-christmas-result-form]')){
    e.preventDefault();
    const {key,result}=e.target.elements;
    if(M.christmasLadder.saveLadderResult(key.value,result.value)){
      $('#dialog').close();
      render({keepPosition:true});
      toast('Ladder result and rollover balance updated.');
    }
    return;
  }
  if(S.route.id==='christmas-ladder'&&e.target.matches('[data-christmas-restart-form]')){
    e.preventDefault();
    const {balance,goal}=e.target.elements;
    if(M.christmasLadder.saveLadderRestart(balance.value,goal.value)){
      $('#dialog').close();
      render({keepPosition:true});
      $('[data-act="christmasRestart"]')?.focus({preventScroll:true});
      toast('New Christmas Ladder run started.');
    }
    return;
  }
  if(S.route.id==='christmas-ladder'&&e.target.matches('[data-christmas-amount-form]')){
    e.preventDefault();
    const kind=e.target.dataset.christmasAmountForm;
    if(M.christmasLadder.saveLadderAmount(kind,e.target.elements.amount.value)){
      $('#dialog').close();
      render({keepPosition:true});
      $(`[data-act="christmasAmount"][data-v="${CSS.escape(kind)}"]`)?.focus({preventScroll:true});
      toast(kind==='balance'?'Rollover balance updated.':'Christmas payout target updated.');
    }
    return;
  }
  if(S.route.id!=='nfl-target-odds'||!e.target.matches('[data-nfl-target-form]'))return;
  e.preventDefault();
  runTargetBuild('parlayTargetBuild',e.target.elements.odds.value);
});
async function runTargetBuild(act,value){
  const token=req,state=S.f;
  if(!S.loaded||state.nflTargetBuilding)return;
  const age=Date.now()-Date.parse(S.nflAvailability?.checkedAt);
  if(!(age>=0&&age<45000)&&upcomingNflGames(S.games,Date.now()).length){
    state.nflTargetBuilding=true;
    render({keepPosition:true});
    try{await tickNflInputs(true,true);}
    finally{state.nflTargetBuilding=false;}
  }
  if(token===req&&M.nfl.action(act,value))render({keepPosition:true});
}
document.addEventListener('input',e=>{
  const t=e.target,k=t.dataset.field;
  if(k==='nflTargetInput'){S.f.nflTargetInput=t.value;return;}
  if(k==='notes'){store('note:'+notesKey(),t.value);return;}
  if(k==='search'||k==='christmasSearch'){
    const state=S.f;
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>{if(S.f===state)updateField(k,t.value);},125);
    return;
  }
  if(t.dataset.weight){t.nextElementSibling.textContent=t.value;}
});
document.addEventListener('change',e=>{
  const t=e.target,k=t.dataset.field;
  if(k==='nflTargetInput')return;
  if(k?.startsWith('safe')&&homeParlayField(k,t.value))return;
  if(t.dataset.nbaPropBound&&M.nba?.action('nbaPropBound',t.dataset.nbaPropBound,t)){render();return;}
  if(t.dataset.restore!=null){const f=t.files?.[0];t.value='';if(f)restore(f);return;}
  if(t.dataset.tdPrice!=null&&M.nfl){M.nfl.tdPrice(t.dataset.tdPrice,t.value);render();return;}
  if(t.dataset.fbPrice!=null&&M.nba){M.nba.fbPrice(t.dataset.fbPrice,t.value);render();return;}
  if(t.dataset.play){savePlay(JSON.parse(t.dataset.play),t.checked);return;}
  if(t.dataset.wheel){if(t.checked)wheelState.checked.add(t.dataset.wheel);else wheelState.checked.delete(t.dataset.wheel);wheel(false);return;}
  if(t.dataset.weight){const o=local('nfl-model',{Offense:35,Defense:35,'Recent form':20,'Home field':10});o[t.dataset.weight]=+t.value;store('nfl-model',o);render();return;}
  if(k==='wheelPending'){wheelState.pending=t.checked;wheel(false);return;}
  if(k==='wheelLegs'){wheelState.legs=Math.max(1,Math.min(12,+t.value||1));return;}
  if(k==='photoResults'){photoState.results=t.checked;photo();return;}
  if(k==='lean'){S.f.lean=t.checked;render();return;}
  if(k==='hideThin'){S.f.hideThin=t.checked;render();return;}
  if(S.route.sport==='mlb'&&M.mlb){const r=M.mlb.input(t);if(r){if(r!=='keep')render();return;}}
  if(t.dataset.yardPrice&&M.mlb){if(M.mlb.setPrice(t.dataset.yardPrice,t.value)===false)toast('Enter American odds such as +450 or -110.');render();return;}
  if((S.route.id==='nba-parlays'||nflDraftViews.has(S.route.id))&&t.dataset.parlay){
    M[S.route.sport].action('parlayField',JSON.stringify([t.dataset.parlay,t.type==='checkbox'?t.checked:t.value]),t);
    if(t.type!=='number'||S.route.id==='nfl-sgp'||S.route.id==='nba-parlays')render();
    return;
  }
  if(S.route.sport==='mlb'&&k&&M.mlb?.field(k,t.value)){render();return;}
  if(isModel(S.route.id)&&k&&M.models?.modelAction('field',k+':'+t.value)){clearForecastLink();render();return;}
  if(k&&!['notes','search'].includes(k))trackFilters(()=>updateField(k,t.value));
});
// A list built on opening is put in place before it shows; "toggle" covers the ones opened any other way.
document.addEventListener('click',e=>{const x=e.target.closest?.('summary')?.parentElement;if(x?.tagName==='DETAILS'&&!x.open&&fillLater(x))dressTables(x);},true);
document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS'&&e.target.open&&fillLater(e.target))dressTables(e.target);},true);
// Pages that change after an async fetch (box-score grading, backup restore) ask for a redraw.
document.addEventListener('going:render',()=>render());
watchText();
window.addEventListener('resize',positionNavMenu);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&menu&&!$('#dialog').open){
    const open=menu;
    menu=null;header();focusNavMenu(open);
  }else if(e.key==='Escape'&&navExpanded&&!$('#dialog').open){
    navExpanded=false;header();$('.nav-toggle').focus({preventScroll:true});
  }
});
window.addEventListener('popstate',()=>{
  clearTimeout(scrollTimer);
  if(steppingBack){steppingBack=false;return;}   // our own step over a dialog that was just closed
  if($('#dialog').open){$('#dialog').close();if(location.href===dialogPage)return;}
  else if(history.state?.dialog&&location.href===dialogPage){history.replaceState({...history.state,dialog:undefined},'');return;}
  dateHash=location.hash;returnTo=history.state?.y??0;start();
});
window.addEventListener('hashchange',()=>{if(dateHash!==location.hash){dateHash=location.hash;start();}});
const isEditing=()=>{
  const input=document.activeElement;
  return input?.matches('main input[type=number], main input[type=text], main textarea')&&input.value!==input.defaultValue;
};
// An open list closes when the page redraws, so a live redraw waits while one is in use, up to a minute.
let choosing=0;
for(const start of ['pointerdown','keydown'])document.addEventListener(start,e=>{choosing=e.target.matches?.('main select')?Date.now():0;});
for(const end of ['change','focusout'])document.addEventListener(end,()=>{choosing=0;});
const isChoosing=()=>Date.now()-choosing<60000&&document.activeElement?.matches('main select');
const readLive=file=>readSnapshot('live/'+file);
async function tickNbaInputs(force=false){
  const token=req,state=S.f,d=S.day,now=Date.now();
  const today=dateKey(new Date(now)),draft=S.route.id==='nba-parlays',priceView=nbaDraftPricing(S.route.id);
  const jackpot=S.route.id==='nba-jackpot';
  const courtToday=S.route.id==='court'&&d===today;
  if(state.nbaChecking||!force&&isEditing())return;
  if(state.nbaFollowToday&&d<today){S.day=today;await load();return;}
  if(!force&&(d<today||d>dateAdd(today,3)))return;
  const remaining=S.games.filter(g=>Date.parse(g.iso)>now&&!final(g)).map(g=>g.id).join('|');
  const interval=d===today?60000:180000;
  if(!force&&state.nbaCheckDay!==d){
    state.nbaCheckDay=d;state.nbaCheckNext=now+interval-60000;
    state.nbaRemaining=remaining;state.nbaChecked=now;
    return;
  }
  if(!force&&state.nbaCheckNext>now)return;
  state.nbaChecking=true;
  state.nbaCheckDay=d;
  state.nbaCheckNext=now+interval;
  try{
    const roleView=S.route.id==='nba-roles'&&d>=today;
    const injuriesRequest=roleView?nbaRoleInjuries():S.route.id==='basket'||courtToday?nbaInjuryReport().then(x=>x??readLive('injuries-nba.json')):readLive('injuries-nba.json');
    const [published,report,slate,fanatics]=await Promise.all([roleView?null:readLive(oddsFile('nba',d,S.route.id)),injuriesRequest,
      priceView?slateFor('nba',d):readLive('slate-nba-'+d+'.json'),jackpot&&d===today?readFanaticsBoard():null]);
    const lines=S.route.id==='court'?await courtQuotes(d):null;
    if(token!==req)return;
    const linesChanged=lines&&different(lines,S.courtQuotes);
    if(linesChanged)S.courtQuotes=lines;
    const games=mergeNbaSlate(S.games,slate), slateChanged=games!==S.games;
    const priceBoard=priceView?await nbaDraftPrices(d,games,published,state.nbaPriceBoard,force):null;
    const propBoard=S.route.id==='nba-props'?await nbaPropPrices(d,games,published,state.nbaPropBoard):null;
    if(token!==req)return;
    if(!force&&(document.visibilityState!=='visible'||isEditing())){state.nbaCheckNext=0;return;}
    let jackpotChanged=false;
    if(jackpot){
      state.nbaJackpotBoard=fanatics??state.nbaJackpotBoard;
      const quotes=pageCode['nba-jackpot'].nbaJackpotQuotes(state.nbaJackpotBoard,games,d);
      jackpotChanged=different(quotes,state.nbaJackpotQuotes);
      if(jackpotChanged)state.nbaJackpotQuotes=quotes;
    }
    const priorBoard=state.nbaPriceBoard;
    const sourceChanged=priceBoard&&priceBoard.source!==priorBoard?.source;
    const builderChanged=priceBoard&&different(priceBoard.builderQuotes,priorBoard?.builderQuotes);
    const comparisonChanged=priceBoard&&different(priceBoard.comparisonQuotes,priorBoard?.comparisonQuotes);
    if(priceBoard&&!builderChanged)priceBoard.builderQuotes=priorBoard.builderQuotes;
    if(priceBoard)state.nbaPriceBoard=priceBoard;
    if(propBoard)state.nbaPropBoard=propBoard;
    const odds=priceBoard?.quotes??propBoard?.quotes??published;
    const pricesChanged=Array.isArray(odds)&&different(odds,S.odds);
    const injuries=roleView?report?.injuries:report;
    const injuriesChanged=object(injuries)&&different(injuries,S.injuries);
    if(roleView&&report?.checked)state.nbaRoleInjuryChecked=report.checked;
    const expired=priceView&&quoteAgeChanged(S.odds,state.nbaChecked,now);
    const builderExpired=priceView&&quoteAgeChanged(priceBoard?.builderQuotes??[],state.nbaChecked,now);
    if(pricesChanged)S.odds=odds;
    if(injuriesChanged)S.injuries=injuries;
    if(slateChanged){
      const previous=S.game;
      S.games=games;
      S.game=games.find(g=>g.id===previous?.id)||games[0]||null;
      if(S.game?.id!==previous?.id){S.f.away=S.game?.a;S.f.home=S.game?.h;}
    }
    const draftChanged=force||linesChanged||slateChanged||pricesChanged||sourceChanged||injuriesChanged||expired||remaining!==state.nbaRemaining;
    if(draftChanged||builderChanged||builderExpired||comparisonChanged||jackpotChanged||roleView&&report?.checked&&state.nbaRoleView==='Injuries & Lineups'){
      if(draft&&draftChanged)M.nba.action('parlayRefreshDraft','');
      render({keepPosition:true});
    }
    state.nbaChecked=now;
    state.nbaRemaining=S.games.filter(g=>Date.parse(g.iso)>now&&!final(g)).map(g=>g.id).join('|');
    if(force)toast(courtToday?(object(injuries)?'NBA injury report checked':'NBA injury report unavailable'):
      jackpot?(state.nbaJackpotQuotes?.length?'Fanatics quotes and DraftKings alternates checked':'No fresh Fanatics quotes for this slate'):
      priceBoard?.source==='mirror'||priceBoard?.source==='published'?'DraftKings main lines checked':
      priceBoard?.source==='partial'?'Some DraftKings markets could not refresh':
      priceBoard?.source==='no-games'?'No upcoming games on this slate':
      'DraftKings main-line feed unavailable');
  }catch(e){console.error(e);if(force&&token===req)toast('Could not check for updates');}
  finally{state.nbaChecking=false;}
}
function tickNflInputs(force=false,quiet=false){
  const state=S.f;
  if(state.nflParlayRequest){
    if(force)state.nflParlayApply=true;
    return state.nflParlayRequest;
  }
  state.nflParlayApply=force;
  state.nflParlayRequest=refreshNflInputs(force,quiet).finally(()=>{
    state.nflParlayRequest=null;
    state.nflParlayApply=false;
  });
  return state.nflParlayRequest;
}
async function refreshNflInputs(force,quiet){
  const token=req,now=Date.now(),state=S.f,id=S.route.id;
  const draft=nflDraftViews.has(id);
  const target=id==='nfl-target-odds', builder=target||id==='nfl-parlays';
  if(!force&&!target&&isEditing())return;
  const games=upcomingNflGames(S.games,now);
  const remaining=games.map(g=>g.id).join('|'),kickoffChanged=state.nflParlayRemaining!==remaining;
  const since=state.nflParlayChecked??now;
  const jackpot=id==='nfl-td-jackpot';
  const deadlineChanged=(nflParlayViews.has(id)||jackpot||id==='nfl-preview')&&(nflDeadlineChanged(S.odds,games,since,now)||
    builder&&nflDeadlineChanged(S.nflAlternates||[],games,since,now));
  state.nflParlayChecked=now;
  state.nflParlayRemaining=remaining;
  if(!force&&(!games.length||state.nflParlayNext>now)){
    if(draft&&(kickoffChanged||deadlineChanged)){M.nfl.action('parlayRefreshDraft','');render({keepPosition:true});}
    if((jackpot||target||id==='nfl-preview')&&(kickoffChanged||deadlineChanged))render({keepPosition:true});
    return;
  }
  // GOING's own copies are about 20 minutes old at most, so a page that has just drawn them asks ESPN and Sleeper only when they are older or a game is near.
  const recent=!force&&now-Date.parse(S.nflAvailability?.checkedAt)<20*60000&&!games.some(g=>Date.parse(kickoff(g.date,g.time))-now<3*3600000);
  const nearKickoff=target&&games.some(g=>Date.parse(kickoff(g.date,g.time))-now<=110*60000);
  state.nflParlayNext=now+(nearKickoff?1:games.some(g=>g.date===dateKey(new Date(now)))?3:10)*60000;
  try{
    const fetchProjections=!recent&&nflProjectionViews.has(id)&&games.length&&(force||!state.nflProjectionNext||state.nflProjectionNext<=now);
    if(fetchProjections)state.nflProjectionNext=now+8*60000;
    const [availability,odds,projections,weather,model,alternates,fanaticsTd]=await Promise.all([
      recent?null:refreshNflAvailability(games,{...S.nflAvailability,teams:S.injuries},{now}),
      readLive('odds-nfl.json'),
      fetchProjections?fetchSleeperNfl(S.year,S.week):null,
      nflModelViews.has(id)?readLive('weather-nfl.json'):null,
      nflModelViews.has(id)?newerModel('nfl',S.models):null,
      builder?readLive('nfl-alternate-lines.json'):null,
      jackpot||id==='nfl-tdboard'?readFanaticsTd():null
    ]);
    if(token!==req)return;
    if(!state.nflParlayApply&&(document.visibilityState!=='visible'||!target&&isEditing())){
      state.nflParlayNext=0;
      state.nflParlayRemaining=null;
      state.nflParlayChecked=since;
      if(fetchProjections)state.nflProjectionNext=0;
      return;
    }
    let changed=kickoffChanged||deadlineChanged;
    if(model){S.models=model;changed=true;}
    if(object(weather)&&different(weather,S.weather)){S.weather=weather;changed=true;}
    const latestProjections=mergeSleeperNfl(S.nflProjections,projections);
    if(latestProjections!==S.nflProjections){S.nflProjections=latestProjections;changed=true;}
    if(Array.isArray(odds)&&JSON.stringify(odds)!==JSON.stringify(S.odds)){S.odds=odds;changed=true;}
    if(Array.isArray(fanaticsTd)&&JSON.stringify(fanaticsTd)!==JSON.stringify(S.fanaticsTd)){S.fanaticsTd=fanaticsTd;changed=true;}
    if(Array.isArray(alternates)&&different(alternates,S.nflAlternates)){S.nflAlternates=alternates;changed=true;}
    if(availability){
      if((jackpot||target||id==='nfl-preview')&&availability.reportAt!==S.nflAvailability?.reportAt)changed=true;
      if(JSON.stringify(availability.teams)===JSON.stringify(S.injuries))availability.teams=S.injuries;
      else{S.injuries=availability.teams;changed=true;}
      if(JSON.stringify(availability.games||{})===JSON.stringify(S.nflAvailability?.games||{}))availability.games=S.nflAvailability?.games;
      else changed=true;
      S.nflAvailability=availability;
    }
    if(draft&&(force||changed))M.nfl.action('parlayRefreshDraft','');
    if(changed||force)render({keepPosition:true});
    const checked=availability?.checkedAt===new Date(now).toISOString();
    if(target&&!changed&&!force&&checked){
      const label=$('[data-nfl-target-checked]');
      if(label)label.textContent=' · Last checked '+new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',
        day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortGeneric'}).format(new Date(now));
    }
    if(force&&(!quiet||!checked))toast(checked?'Injury reports checked':'Live injury report unavailable');
  }catch(e){console.error(e);if(force&&!quiet&&token===req)toast('Could not check for updates');}
}
// The schedule the forecast pages compare with their feed. If it cannot be read, they show no missing-forecast notice.
const forecastSchedule=(s,day)=>readSnapshot(s==='nba'?'live/slate-nba-'+day+'.json':'nfl-schedule.json',8000);
async function tickModels(s,token){
  M.models.updateModelClock();
  const now=Date.now();
  if(S.f.modelNext>now)return;
  S.f.modelNext=now+120000;
  const day=dateKey();
  const [feed,accuracy,markets,nbaMarketRecord,schedule,bestEstimates,report,winners]=await Promise.all([newerModel(s,S.model),
    s==='nba'?readSnapshot('models/nba-accuracy.json'):s==='nfl'?readSnapshot('models/nfl-accuracy.json'):null,readSnapshot('market-watch/'+s+'.json'),
        s==='nba'?readSnapshot('tracker/nba-game-markets.json'):null,s==='nba'?forecastSchedule(s,day):null,readSnapshot('best-estimate.json'),s==='nba'?nbaReport():null,s==='nba'?readSnapshot('tracker/nba-winners.json').catch(()=>null):null]);
  if(token!==req)return;
  if(document.visibilityState!=='visible'){S.f.modelNext=0;return;}
  const accuracyKey=s==='nfl'?'nflModelAccuracy':'nbaModelAccuracy';
  const changed=accuracy?.all&&accuracy?.recent&&different(S[accuracyKey],accuracy);
  if(changed)S[accuracyKey]=accuracy;
  const scheduleChanged=!!schedule&&(S.forecastDay!==day||different(S.forecastSchedule,schedule));
  if(scheduleChanged){S.forecastSchedule=schedule;S.forecastDay=day;}
  if(feed)M.models.setModelFeed(s,feed,S.game?.id);
  const marketChanged=markets?.checked!==S[s+'Markets']?.checked||bestEstimates?.updated!==S.bestEstimates?.updated||s==='nba'&&nbaMarketRecord?.updated!==S.nbaMarketRecord?.updated;
  if(marketChanged){S[s+'Markets']=markets;S.bestEstimates=bestEstimates;if(s==='nba')S.nbaMarketRecord=nbaMarketRecord;}
  const reportChanged=!!report&&(!!report.checked||!S.nbaReport)&&different(report.injuries,S.nbaReport?.injuries);
  if(reportChanged)S.nbaReport=report;
  const winnersChanged=!!winners&&winners.updated!==S.nbaWinners?.updated;
  if(winnersChanged)S.nbaWinners=winners;
  if(!feed&&!changed&&!winnersChanged&&!marketChanged&&!scheduleChanged&&!reportChanged)return;
  render({keepPosition:true});
}

// A visibility change can arrive during a timer tick. Share one refresh per open view.
let ticking=null;
async function tickLiveNow(){
  if(!S.route||!navigator.onLine||document.visibilityState!=='visible'||!await refreshLiveNow(S.route))return;
  drawLiveNow(S.route);
  if(S.route.id==='home')tickArena(Date.now());
}
setInterval(tickLiveNow,60000);
startBetSlips();
drawBar();
watchPlaced(saveBets);
document.addEventListener('visibilitychange',tickLiveNow);
async function tickScores(){
  if(document.visibilityState!=='visible'||!S.route||ticking===req)return;
  const s=S.route.sport,token=req;
  ticking=token;
  try{
    if(S.error){
      if(navigator.onLine&&(s==='nba'||s==='nfl')&&S.f.proRetry<=Date.now()){
        S.error=null;
        await load();
      }
      return;
    }
    if(!S.loaded)return;
    if(nbaTicketView(S.route.id)&&navigator.onLine)void tickNbaTicketResults(token);
    if(isModel(S.route.id)){
      if(navigator.onLine)await tickModels(s,token);
      else M.models.updateModelClock();
      return;
    }
    await tickOpenView(s,token);
  }finally{if(ticking===token)ticking=null;}
}
async function tickNbaTicketResults(token){
  const state=S.f;
  try{
    await need('nbaResults');
    if(token!==req)return;
    const changed=await M.nbaResults.refreshNbaTicketResults();
    if(token!==req)return;
    state.nbaResultsDirty=changed||state.nbaResultsDirty;
    if(state.nbaResultsDirty&&document.visibilityState==='visible'&&!isEditing()){
      state.nbaResultsDirty=false;
      render({keepPosition:true});
    }
  }catch(e){console.warn('NBA ticket results could not be checked.',e);}
}
async function tickOpenView(s,token){
  if(S.route.id==='fbs-playoff'){
    if(!navigator.onLine||Date.now()<(S.f.cfpNext??0)||isEditing())return;
    S.f.cfpNext=Date.now()+120000;
    const next=await readSnapshot('college/fbs.json');
    const prior=Date.parse(S.data?.updated)||0;
    if(token===req&&next?.sport==='fbs'&&Array.isArray(next.games)&&Date.parse(next.updated)>prior){
      S.data=next;
      render({keepPosition:true});
    }
    return;
  }
  const view=views[S.route.id];
  if(view?.load){
    if(!view.every||!navigator.onLine&&!view.offline||Date.now()<(S.f.viewNext??0)||isEditing()||isChoosing())return;
    S.f.viewNext=Date.now()+view.every-1000;
    const next=await M[view.module][view.load](...view.args||[]).catch(()=>null);
    if(token===req&&next&&!isChoosing()&&view.stamp(next)!==(S[view.key]&&view.stamp(S[view.key]))){S[view.key]=next;render({keepPosition:true});}
    return;
  }
  if(S.route.id==='going-ladders'){
    if(!navigator.onLine||Date.now()<S.f.laddersNext)return;
    const previous=S.goingLadders;
    S.f.laddersNext=Date.now()+60000;
    const [data,graded]=await Promise.all([M.goingLadders.loadGoingOffers(previous),M.goingLadders.gradeGoingLadders()]);
    if(token!==req)return;
    S.goingLadders=data;
    if(!graded&&different(previous,data))S.f.laddersChange='Refreshed the priced menu and expected settlement windows.';
    if(!$('#dialog').open&&!$('main [data-going-ladder=settings]'))render({keepPosition:true});
    return;
  }
  if(S.route.id==='christmas-ladder'){
    if(navigator.onLine&&Date.now()>=S.f.christmasNext){
      S.f.christmasNext=Date.now()+120000;
      const [data]=await Promise.all([M.christmasLadder.loadLadder(S.christmasLadder),M.christmasLadder.refreshLadderResults()]);
      if(token!==req)return;
      S.christmasLadder=data;
    }
    if(document.visibilityState==='visible')render({keepPosition:true});
    return;
  }
  if(S.route.id==='market-watch'){
    const now=Date.now();
    if(navigator.onLine&&now>=S.f.marketNext){
      const [markets,models]=await Promise.all([M.marketWatch.readMarkets(s),M.marketWatch.readMarketModels(s)]);
      if(token!==req||document.visibilityState!=='visible')return;
      S.f.marketNext=now+120000;
      if(markets)S.markets=markets;
      if(models)S.marketModels=models;
    }
    // Keep the selected matchup unless it has reached kickoff, and age the snapshot labels.
    render({keepPosition:true});
    return;
  }
  const clock=$('[data-film-clock]');
  if(clock){
    const left=Math.ceil((Number(clock.dataset.filmClock)-Date.now())/60000);
    if(left<=0)render({keepPosition:true});
    else clock.textContent=Math.floor(left/60)+'h '+left%60+'m';
  }
  if(nflLiveViews.has(S.route.id)){
    await tickNflInputs();
    if(token!==req)return;
  }
  if(s==='nba'&&!trackerOf(S.route.id)){
    await tickNbaInputs();
    if(token!==req||isEditing())return;
    // The leans follow the injury news; a new file comes about every 20 minutes.
    if(['nba-prop-leans','nba-parlays','nba-jackpot'].includes(S.route.id)&&S.day===dateKey()&&Date.now()-(S.f.leansAt??0)>5*60000&&await loadLeans(S.route.id)&&token===req&&!isEditing()&&!document.querySelector('#dialog')?.open)render({keepPosition:true});
  }
  if(S.route.id==='home'){
    if(await tickHomeClocks()&&token===req)render();
    return;
  }
  if(s==='ufc'){
    if(['ufc-cards','ufc-forecasts'].includes(S.route.id)&&await M.ufc.refresh(S.data).catch(()=>false)&&token===req)render();
    return;
  }
  const games=['nba','nhl','nfl'].includes(s)?S.games:isCollege(s)&&S.route.id!=='college-players'?S.data?.games:null;
  if(!games?.length||isEditing())return;
  const state=S.f;
  state.scoreRedraw=await refreshScores(s,games).catch(()=>false)||state.scoreRedraw;
  if(token===req&&state.scoreRedraw&&document.visibilityState==='visible'&&!isEditing()){
    state.scoreRedraw=false;
    render({keepPosition:true});
  }
}
setInterval(tickScores,60000);
setInterval(()=>{if(views[S.route?.id]?.every<60000&&document.visibilityState==='visible')void tickScores();if(S.route?.id==='nba-live'&&M.nbaLive)tickLiveAge(M.nbaLive.ageText);followLive();},1000);   // pages that ask for a faster check
// A Sunday or Thursday game that has not started: the days the TD Jackpot runs on.
const jackpotAhead=g=>[0,4].includes(new Date(g.date+'T12:00:00Z').getUTCDay())&&g.sa==null&&Date.parse(kickoff(g.date,g.time))>Date.now();
// NBA Live is told when a new file is there and loads it at once.
const followLive=()=>M.nbaLive?.keepLive(S.route?.id==='nba-live'&&document.visibilityState==='visible',()=>{S.f.viewNext=0;void tickScores();});
document.addEventListener('visibilitychange',followLive);
document.addEventListener('visibilitychange',tickScores);
addEventListener('storage',e=>{
  if(!S.loaded||!nbaTicketView(S.route.id)||e.key!=='suite:'+M.nbaResults?.nbaTicketsKey)return;
  S.f.nbaResultsDirty=true;
  if(document.visibilityState==='visible')void tickNbaTicketResults(req);
});
document.documentElement.dataset.theme=local('theme','dark');
start();
// Offline support (site/sw.js). Only built deploys register it: their module URLs carry ?v=, the unbuilt site/ does not.
if('serviceWorker' in navigator&&new URL(import.meta.url).searchParams.has('v'))
  addEventListener('load',()=>navigator.serviceWorker.register(BASE+'sw.js').catch(e=>console.warn('Offline support unavailable',e)));
addEventListener('offline',()=>toast('You are offline. Pages show the data saved on this device.'));
addEventListener('online',()=>{
  toast('Back online.');
  if(S.error){S.error=null;load();return;}
  tickScores();
});
// A phone can keep a tab or home-screen app open for days. When it comes back on a new day, or after an hour
// away, reload so it runs the current build on today's slate instead of yesterday's code and date.
let hiddenAt=null;
function reloadIfStale(){
  if(document.visibilityState==='hidden'){hiddenAt=Date.now();return;}
  const away=hiddenAt!=null&&Date.now()-hiddenAt>60*60000;
  hiddenAt=null;
  if(dateKey()!==today||away)location.reload();
}
document.addEventListener('visibilitychange',reloadIfStale);
addEventListener('pageshow',e=>{if(e.persisted&&dateKey()!==today)location.reload();});
