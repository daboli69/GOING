// Tonight's Picks as visitors see them, on the Tonight page and the homepage. The bets and their order come from the Worker (`top`, chosen
// by site/tonight-picks.mjs in the Book Lag loop): nothing is chosen or sorted here.
import {bet,bookPrice} from './bet-slip.mjs';
import {href} from './config.mjs';
import {american,implied} from './math.mjs';
import {luckNote} from './plain-chance.mjs';
import {loadPlusEv,nameOf} from './plus-ev-page.mjs';
import {candidates,dayOf,joinTops,priceLimit,rowOf,staleAfter,topSince} from './tonight-picks.mjs';
import {badge,dataURL,esc,gameName,get,logo,table} from './ui.mjs';

const names={kalshi:'Kalshi',novig:'Novig',pinnacle:'Pinnacle'}, sports=['nba','nfl'];
const clock=iso=>new Date(iso).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const date=iso=>new Date(iso).toLocaleDateString('en-US',{timeZone:'America/New_York',month:'long',day:'numeric'});
const pct=(x,n=0)=>(100*x).toFixed(n)+'%', list=l=>l.length>1?l.slice(0,-1).join(', ')+' and '+l.at(-1):l[0];
const odds=n=>(n>0?'+':'−')+Math.abs(n), fairOdds=p=>american(p).replace('-','−');
const signed=x=>(x<0?'−':'+')+Math.abs(x).toFixed(1);

let kept=null, loading=null;
// One copy for both pages. A page that draws again within the minute uses it as it is.
export function loadPicks(now=Date.now()){
  if(kept&&now-kept.read<60000)return Promise.resolve(kept);
  return loading??=loadPlusEv(sports).then(d=>kept={feeds:Object.fromEntries(d.feeds.map(f=>[f.sport,f])),record:d.record,read:Date.now()}).finally(()=>{loading=null;});
}
// What there is to show. `games`: today's NBA and NFL games as {sport,start}, or null when that is not known.
export function picksState(d,{now=Date.now(),games=null,since=topSince}={}){
  const feeds=d?.feeds??{}, fresh=s=>now-Date.parse(feeds[s]?.updated)<=staleAfter, top=joinTops(...sports.map(s=>feeds[s]?.top));
  const ahead=s=>!games||games.some(g=>g.sport===s&&g.start>now), old=sports.filter(s=>!fresh(s)&&ahead(s));
  const known=sports.some(fresh)&&!!top&&now-Date.parse(top.at)<=staleAfter;
  const cards=known?top.now.map(ref=>rowOf(feeds,ref,now)).filter(r=>r&&Date.parse(r.tip)>now):[];
  const open=new Set(candidates(feeds,now).map(r=>r.ref)), shown=new Set(cards.map(r=>r.ref)), results=new Map([...(d?.record?.recent??[]),...(d?.record?.top?.picks??[])].filter(r=>r.result).map(r=>[r.ref,r.result]));
  // Only picks visitors could see. A bet missing from the last list is never called withdrawn: the price may just not have been read.
  const earlier=since?(top?.log??[]).filter(x=>x.at>=since&&!shown.has(x.ref)).flatMap(x=>{
    const t=feeds[x.sport]?.tracked?.find(t=>t.ref===x.ref);
    if(!t||dayOf(t.tip)!==dayOf(now))return [];
    const status=results.get(x.ref)??(Date.parse(t.tip)<=now?'started':!fresh(x.sport)?'unread':open.has(x.ref)?'good':'off');
    return [{...t,...x,status}];
  }).sort((a,b)=>b.at.localeCompare(a.at)):[];
  return {state:!known?'unknown':cards.length?'open':games&&!games.length?'none':games&&games.every(g=>g.start<=now)?'started':'quiet',cards,earlier,old,top,
    checked:known?sports.filter(fresh).map(s=>feeds[s].updated).sort()[0]:null,lastRead:s=>feeds[s]?.updated??null};
}
// "Kalshi 58%, Novig 57% and Pinnacle 57% all put this above the 52% that −110 needs."
export function reason(r){
  const by=Object.entries(r.by);
  return `${list(by.map(([b,p])=>names[b]+' '+pct(p)))} ${by.length===2?'both':'all'} put this above the ${pct(implied(r.american))} that ${odds(r.american)} needs.`;
}
const opened=new Set(), research=new Map();
const details=(r,limit)=>{
  const need=implied(r.american), by=Object.entries(r.by);
  return `<details data-pick-more="${esc(r.ref)}"${opened.has(r.ref)?' open':''}><summary>Why it qualified, and the numbers</summary>
    <ul class="pick-checks"><li>${by.length===2?'Both sharp markets with a usable price':'All three sharp markets'} put its chance at least 2 in 100 above what the price needs.</li>
      <li>It was there in two checks in a row. It was first confirmed at ${esc(clock(r.found))} ET.</li><li>The game is today and has not started${r.team||r.milestone!=null?', and the player is not listed as questionable or out':''}.</li></ul>`+
    table(['Market','Chance','Above the Price'],by.map(([b,p])=>[esc(names[b]),pct(p,1),'+'+(100*(p-need)).toFixed(1)+' in 100']),{cls:'compact'})+
    `<dl class="pick-facts"><div><dt>${esc(odds(r.american))} needs</dt><dd>${pct(need,1)}</dd></div><div><dt>Average chance</dt><dd>${pct(r.fair,1)}</dd></div><div><dt>Fair odds</dt><dd>${esc(fairOdds(r.fair))}</dd></div><div><dt>Average return</dt><dd>+${pct(r.ev,1)}</dd></div></dl>
    <p class="tiny">At any price worse than ${esc(odds(limit))} the lead is smaller than 2 in 100, so the bet would no longer qualify. The ${esc(r.book)} price was read at ${esc(clock(r.checked))} ET. Kalshi and Novig are markets where people trade against each other, and Pinnacle is a sportsbook known for accurate prices. These chances can be wrong.</p>
    <div class="pick-research" data-pick-research="${esc(r.ref)}">${research.get(r.ref)??''}</div></details>`;
};
function card(r){
  const limit=priceLimit(r), teams=String(r.game).split('@');
  return `<li class="pick-card"><p class="pick-game">${teams.map(t=>logo(t,r.sport)).join('')}<span>${esc(r.sport.toUpperCase()+' · '+gameName(r.game,r.sport))}</span><time datetime="${esc(r.tip)}">${esc(clock(r.tip))} ET</time></p>
    <h3>${esc(nameOf(r))}</h3>
    <div class="pick-prices">${bet({sport:r.sport,player:r.player,market:r.stat,side:r.side,line:r.line,milestone:r.milestone,tip:r.tip,game:r.game,book:r.book,price:r.american,fair:r.fair,both:true,limit})}</div>
    <p class="pick-limit">Worth taking down to <strong>${esc(odds(limit))}</strong></p>
    <p class="pick-reason">${esc(reason(r))}</p>${details(r,limit)}</li>`;
}
const words={won:['Hit','g'],lost:['Miss','r'],push:['Push',''],void:['No Action',''],started:['Started',''],good:['Still Good','g'],off:['Pass','']};
function earlierList(s){
  if(!s.earlier.length)return '';
  return `<div class="pick-earlier"><h3>Earlier today</h3><ul>${s.earlier.map(x=>`<li><span><strong>${esc(nameOf(x))}</strong><small>${esc(x.sport.toUpperCase()+' · '+gameName(x.game,x.sport))} · picked at ${esc(clock(x.at))} ET, ${esc(x.book+' '+odds(x.american))}</small></span>${
    x.status==='unread'?badge('Not checked since '+(s.lastRead(x.sport)?clock(s.lastRead(x.sport))+' ET':'the last update')):badge(...words[x.status])}${
    ['good','off'].includes(x.status)?(x.status==='off'?'<small class="pick-pass">No longer qualifies</small>':'')+bet({pass:x.status==='off',sport:x.sport,player:x.player,market:x.stat,side:x.side,line:x.line,milestone:x.milestone,tip:x.tip,game:x.game,book:x.book,price:x.american,limit:x.limit,both:true}):''}</li>`).join('')}</ul></div>`;
}
const score=t=>{const n=t.won+t.lost;return n?`${t.won}-${t.lost}, ${signed(t.units)} units`:'no results yet';};
export function recordHTML(record,{since=topSince}={}){
  const t=record?.top, all=record?.all, mine=since&&t?.since?t:null, n=mine?mine.won+mine.lost:0, waiting=mine?mine.tracked-n-mine.off:0;
  const word={won:badge('Hit','g'),lost:badge('Miss','r'),push:'Push',void:'No Action'};
  return `<div class="pick-record"><p><strong>Record of these picks${since?' since '+esc(date(since)):''}:</strong> ${mine?score(mine):since?'no results yet':'not started'}${waiting?`, ${waiting} waiting`:''}. ${n?(mine.games<20?'Too few to judge.':esc(luckNote(mine.t))+'.'):''}</p>`+
    (all?`<p class="subtle">All Strong +EV bets since December 29, a separate record: ${score(all)}.</p>`:'')+
    `<details data-pick-more="record"${opened.has('record')?' open':''}><summary>Check the record</summary><p class="tiny">Each pick is saved with its time and price when it first appears here, and that entry never changes. Results come from the official stats, one unit on each bet. Every pick also counts in the record of all Strong bets, so the two are not separate proof.</p>`+
    (mine?.picks?.length?table(['Pick','Result','Price','Shown At'],mine.picks.map(x=>[esc(nameOf(x))+` <span class="tiny subtle">${esc(x.sport.toUpperCase()+' · '+gameName(x.game,x.sport))}</span>`,word[x.result]??'Waiting',bookPrice(x.book,x.american),esc(date(x.at)+', '+clock(x.at))]),{cls:'compact',cards:'TSPs'}):'<p class="tiny">The first pick is added after the next site update.</p>')+
    `<p class="tiny"><a href="${esc(dataURL('tracker/top-picks.json'))}">The saved log</a> also has trial picks from before the record started. They never count.</p></details>
    <p class="pick-link"><a href="${href('plus-ev.html')}">See all +EV bets and the full record</a></p></div>`;
}
// A damaged row hides the picks, never the page around them.
export function picksSection(d,o){
  try{return drawPicks(d,o);}catch(e){console.error(e);return drawPicks(null,o);}
}
// Where to look when there is no pick. Neither link leads to one of these picks, and the page says so.
const next={
  quiet:`<p class="pick-none"><strong>When to look again:</strong> most NBA bets that met this test since December 29 turned up between noon and 9 PM ET.</p><div class="tools"><a class="pill" href="${href('tonight.html')}#open-book-lag" data-act="lagGo">See open Book Lag bets</a><a class="pill" href="${href('')}#build-parlay" data-act="safeGo">Build a parlay</a></div><p class="tiny">Book Lag compares a price with Kalshi only, and the parlay builder looks for likely legs. Neither is one of these picks.</p>`,
  later:`<div class="tools"><a class="pill" href="${href('plus-ev.html')}">See +EV bets for coming games</a></div>`};
function drawPicks(d,{now=Date.now(),games=null,since=topSince}={}){
  const s=picksState(d,{now,games,since}), said=s.old.map(k=>`<p class="pick-note" role="status">No fresh ${k.toUpperCase()} prices${s.lastRead(k)?' since '+esc(clock(s.lastRead(k)))+' ET':' right now'}, so ${k.toUpperCase()} bets are not shown.</p>`).join('');
  const line={open:()=>`<ul class="pick-cards">${s.cards.map(card).join('')}</ul>`,
    quiet:()=>`<p class="pick-none"><strong>No pick right now${s.old.length?' in the prices we could check':''}.</strong> A pick appears here when at least two sharp markets beat a book’s price by enough. We would rather show nothing than a weaker bet.</p>${next.quiet}`,
    started:()=>'<p class="pick-none"><strong>Tonight’s games have started.</strong> New picks come with the next day’s prices.</p>'+next.later,
    none:()=>'<p class="pick-none"><strong>No NBA or NFL games left today.</strong></p>'+next.later,
    unknown:()=>'<p class="pick-none" role="status"><strong>Prices could not be checked.</strong> Picks are hidden until the next good check, so you never see an old price as if it were new.</p>'}[s.state]();
  return `<section class="panel tonight-picks" id="tonight-picks" data-state="${s.state}"><div class="pick-head"><h2 class="heading">Tonight’s Picks</h2>${badge('Promising, Not Proven')}${s.checked?`<span class="pick-checked">Checked at ${esc(clock(s.checked))} ET</span>`:''}</div>${line}${s.state==='unknown'?'':said}${earlierList(s)}${recordHTML(d?.record,{since})}</section>`;
}
// The homepage draws at once. The picks fill their own section when they arrive, and again every five minutes.
let todayGames=()=>null, drawn=0;
// One line under the homepage title, so a phone's first screen says whether there is a pick. It jumps to the cards.
export function picksLine(){
  let s=null;if(kept||drawn)try{s=picksState(kept,{games:todayGames()});}catch{s=picksState(null);}
  const n=s?.cards.length;
  const text=!s?'Checking the prices…':n?n+(n===1?' pick':' picks')+' open now':{quiet:'No pick right now',started:'Tonight’s games have started',none:'No NBA or NFL games left today',unknown:'Prices could not be checked'}[s.state];
  return `<a class="picks-line${n?' on':''}" id="picks-line" href="#tonight-picks" data-act="picksGo"><strong>Tonight’s Picks</strong><span>${text}</span><b aria-hidden="true">↓</b></a>`;
}
const swap=()=>{const el=document.getElementById('tonight-picks');if(el?.closest('main')&&el.dataset.home)el.outerHTML=homeHTML();const line=document.getElementById('picks-line');if(line)line.outerHTML=picksLine();};
const homeHTML=()=>kept||drawn?picksSection(kept,{games:todayGames()}).replace('id="tonight-picks"','id="tonight-picks" data-home="1"'):
  '<section class="panel tonight-picks" id="tonight-picks" data-home="1" aria-busy="true"><div class="pick-head"><h2 class="heading">Tonight’s Picks</h2></div><p class="pick-none">Checking the prices…</p></section>';
function refresh(){return loadPicks().catch(()=>null).then(()=>{drawn=Date.now();swap();});}
export function homePicks(){if(!kept&&typeof document!=='undefined')void refresh();return homeHTML();}
export const setPickGames=f=>{todayGames=f;};
export const tickPicks=(now=Date.now())=>{if(drawn&&now-drawn>=5*60000&&!document.hidden){drawn=now;void refresh();}};
// GOING's own view of an NBA player, read only when someone opens the card. It is context: it plays no part in the pick.
async function addResearch(ref){
  const r=kept&&rowOf(kept.feeds,ref);
  if(!r||research.has(ref))return;
  const more=(path,text)=>`<p><a href="${href(path)}">${text}</a></p>`;
  let html=r.sport==='nfl'?more('long/player-props.html','Open NFL Player Props'):more('up/all-props.html','Open NBA Player Props');
  if(r.sport==='nba')try{
    const [L,{nbaName}]=await Promise.all([import('./nba-prop-leans.mjs'),import('./nba-names.mjs')]), file=await get(dataURL('tracker/nba-stat-leans.json'),null);
    const k=Object.keys(L.leanStats).find(k=>L.leanStats[k][0]===r.stat), p=k&&L.leanDay(file,dayOf(r.tip))?.players.find(p=>nbaName(p.name)===nbaName(r.player)), x=p?.s[k]&&L.read(p.s[k]);
    if(x){
      const over=L.chanceOver(file,k,x.mean,r.milestone!=null?r.milestone-.5:r.line), own=over==null?null:r.side==='Over'?over:1-over, same=x.lean&&(x.lean>0)===(r.side==='Over');
      html=`<h4>GOING’s own projection</h4><dl class="pick-facts"><div><dt>Projected ${esc(r.stat.toLowerCase())}</dt><dd>${x.mean.toFixed(1)}</dd></div>${own==null?'':`<div><dt>Chance of this bet</dt><dd>${pct(own)}</dd></div>`}<div><dt>Prop lean</dt><dd>${x.lean?L.leanWord[x.lean]:'None'}</dd></div></dl>`+
        `<p class="tiny">${x.lean?(same?'The lean agrees with this pick':'<strong>The lean goes against this pick</strong>')+(x.why.length?': '+esc(x.why.join(', ')):'')+'. ':''}${own!=null&&own<implied(r.american)?'<strong>GOING’s own projection does not support this pick:</strong> its chance is below the '+pct(implied(r.american))+' the price needs. ':''}This is background only. It played no part in the pick, and the lean is not proven against book prices.</p>`+html;
    }
  }catch(e){console.error(e);}
  research.set(ref,html);
  for(const el of document.querySelectorAll('[data-pick-research]'))if(el.dataset.pickResearch===ref)el.innerHTML=html;
}
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('toggle',e=>{
  const ref=e.target?.dataset?.pickMore;if(!ref)return;
  if(e.target.open){opened.add(ref);if(ref!=='record')void addResearch(ref);}else if(e.target.isConnected)opened.delete(ref);
},true);
