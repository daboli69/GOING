// NBA Live: scores, players against their pregame lines, and live book prices next to Kalshi. The file comes from GOING's live Worker
// (workers/live-prices), written every ten seconds during games by scripts/nba-live.mjs. A socket says when a new one is there.
// Scores, and the box score of the opened game, are read from ESPN by the page itself as soon as ESPN has a new copy (nba-live-game.mjs).
import {bet,bookMark,bookPrice,teamBet} from './bet-slip.mjs';
import {action,btn,current as S,badge,dataURL,get,local,dateKey,box,cell,empty,esc,et,select,table,team,toggles,tools} from './ui.mjs';
import {readJson} from './pro-refresh.mjs';
import {howToRead} from './plain-chance.mjs';
import {edge,isBacked,quarterOf,TARGET} from './nba-live-core.mjs';
import {espnReader,freshen,gamePanel,racePanel,readGame,readScores} from './nba-live-game.mjs';
import {betName} from './book-lag-names.mjs';
import {todayPlays} from './book-lag-page.mjs';

export const liveURL='https://live.goingplaybook.com/nba', lateAfter=3*60000, WORTH=.005;
const books=['Fanatics','DraftKings'], odds=n=>(n>0?'+':'')+n, pct=x=>x==null?'—':Math.round(100*x)+'%', extra=x=>(x>=0?'+':'−')+Math.abs(100*x).toFixed(1);
const clockET=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET';
const ageOf=(d,now)=>d?.updated?now-Date.parse(d.updated):null;
export const ageText=ms=>ms<90000?Math.max(1,Math.round(ms/1000))+' sec ago':Math.round(ms/60000)+' min ago';

// Tonight's Book Lag picks, read again every five minutes, plus the visitor's own saved NBA plays.
let bookLag={at:0,list:[]};
async function tonight(now){
  if(now-bookLag.at>5*60000){
    bookLag.at=now;
    const [d,sent,more]=await Promise.all(['book-lag.json','alert-record.json','book-lag-more.json'].map(f=>get(dataURL(f),null).catch(()=>null)));
    if(d||sent)bookLag.list=todayPlays({today:d?.today,open:d?.open,alerts:sent?.today?.nba,more:more?.nba});
  }
  return bookLag.list;
}
const plain=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]/g,'');
export function followed(picks,plays,d){
  const day=dateKey(new Date(Date.parse(d.updated??0)-6*36e5)), mine=(plays||[]).filter(p=>p.sport==='nba'&&p.date===day&&p.line!=null&&p.title).map(p=>({name:p.title,stat:p.market,side:p.side||'Over',line:Number(p.line),american:p.odds,book:p.provider,mine:true}));
  const rows=[];
  for(const g of d.games)for(const f of [...mine,...picks||[]]){
    const x=g.players.find(p=>p.stat===f.stat&&(f.mine?plain(f.name).startsWith(plain(p.name)):plain(p.name)===plain(f.name)));
    if(x&&!rows.some(r=>r.p===x&&r.side===f.side&&r.line===Number(f.line)))rows.push({...f,line:Number(f.line),p:x,g});
  }
  return rows;
}
// Where a bet stands: an Over is hit once he passes the line, an Under is lost then. Nothing else is settled before the end.
export const standing=(f,p,over)=>p.have>f.line?f.side==='Over'?'hit':'lost':over?f.side==='Over'?'lost':'hit':p.heading==null?'open':(p.heading>f.line)===(f.side==='Over')?'ahead':'behind';
// The socket: open only while this page is on screen. When it is down the page asks every 30 seconds, as before.
// A phone can lose the connection without being told, so one that has been silent for 25 seconds while games are on is opened again.
let socket=null, retry=0, heard=0, news=true, ask=null;
export function keepLive(open,onNews){
  ask=onNews;
  if(typeof WebSocket==='undefined')return;
  if(!open){if(socket){const s=socket;socket=null;s.onclose=null;s.close();}return;}
  if(socket&&Date.now()-heard>25000&&slots.file.value?.games.length){const s=socket;socket=null;s.onopen=s.onmessage=s.onclose=null;s.close();}
  if(socket||Date.now()<retry)return;
  retry=Date.now()+10000;heard=Date.now();
  try{
    const s=socket=new WebSocket(liveURL.replace('https','wss')+'/live');
    s.onopen=s.onmessage=()=>{heard=Date.now();news=true;onNews();};
    s.onclose=s.onerror=()=>{if(socket===s)socket=null;};
  }catch{socket=null;}
}
// The game whose box score is open: the one picked, or the only one on.
const nameOf=g=>g.a+' at '+g.h;
const chosen=(games,f=S.f||{})=>{const live=games.filter(g=>g.status==='LIVE');return games.find(g=>nameOf(g)===f.liveGame)??(live.length===1?live[0]:null);};
// The live file, the scores and the opened game are read side by side, each on its own clock. What has arrived is shown at once and nothing waits
// for a slow answer: when one comes in, the page is told (`ask`).
export function slot(run,wait){
  const s={value:null,at:0,next:0,busy:null,pull(now=Date.now(),force=false){
    if(!s.busy&&(force||now>=s.next))s.busy=Promise.resolve().then(()=>run(now)).catch(()=>null).then(v=>{s.busy=null;s.at=Date.now();s.next=s.at+wait(v);if(v!=null)s.value=v;ask?.();});
    return s.busy;
  }};
  return s;
}
const scoreReader=espnReader(), gameReader=espnReader(), quiet=v=>v?.games.length&&!v.games.some(g=>g.status==='LIVE')?20000:0;
let read=readJson, gameId=null;
const slots={file:slot(now=>loadFile(read,now),()=>29000),scores:slot(now=>readScores(scoreReader.read,now),v=>Math.max(scoreReader.wait(),quiet(v))),
  game:slot(now=>readGame(gameReader.read,gameId,now),v=>v?.status==='FINAL'?10*60000:gameReader.wait())};
export async function loadNbaLive(reader=readJson,now=Date.now(),direct=typeof document!=='undefined'){
  if(!direct)return loadFile(reader,now);
  read=reader;
  // The live file only when the socket says there is a new one, or every 30 seconds without it.
  const back=now-slots.file.at>=29000, fresh=news&&!slots.file.busy;if(fresh)news=false;
  const waiting=[slots.file.pull(now,fresh),slots.scores.pull(now)];
  // First visit, or back after a while: give the answers a moment instead of drawing old numbers first.
  if(back)await Promise.race([Promise.all(waiting),new Promise(r=>setTimeout(r,2000))]);
  if(!slots.file.value)await slots.file.busy;
  const file=slots.file.value??{games:[],soon:[],updated:null,failed:true}, scores=slots.scores.value;
  const all=[...scores?.games??[],...scores?.earlier??[]], pick=chosen(all);
  if((pick?.id??null)!==gameId){gameId=pick?.id??null;slots.game.next=0;}
  if(gameId&&pick.status!=='FUT')slots.game.pull(now);
  const open=slots.game.value?.id===gameId?slots.game.value:null, good=now-(scores?.at??0)<60000, games=good?freshen(file.games,{scores:scores.games,open}):file.games;
  return {...file,games,late:ageOf(file,now)>lateAfter,open,done:all.filter(g=>g.status==='FINAL'),statsAt:good?scores.at:null,
    mark:[file.updated,...games.map(g=>[g.status,g.sa,g.sh,g.detail]),open?.id,open?.plays.length,...Object.values(open?.plays.at(-1)??{}),open?.status,open?.sa,open?.sh,open?.detail,...(open?.players??[]).map(p=>p.min+p.have['Pts+Reb+Ast']+p.pf)].join()};
}
async function loadFile(read,now){
  const [d,picks]=await Promise.all([read(liveURL).catch(()=>null),typeof document==='undefined'?[]:tonight(now).catch(()=>[])]);
  if(!Array.isArray(d?.games))return S.nbaLive?.updated?{...S.nbaLive,failed:true,late:ageOf(S.nbaLive,now)>lateAfter}:{games:[],soon:[],updated:null,failed:true};
  return {...d,picks,failed:false,late:ageOf(d,now)>lateAfter};
}
// The best gap over Kalshi among the two books, for one offer {chance, prices, apart}. Fanatics wins a tie. Prices seen at different
// times are not compared.
// A price that beats Kalshi counts once it has been confirmed (`held`); until then it may be a price the book has not updated yet.
export const bestGap=o=>o?books.filter(b=>!o.apart?.includes(b)).map(b=>({book:b,gap:edge(o.chance,o.prices?.[b])})).filter(x=>x.gap!=null&&(x.gap<WORTH||o.held?.includes(x.book))).sort((x,y)=>y.gap-x.gap)[0]??null:null;
const state=g=>g.detail||[g.period&&'Q'+g.period,g.clock].filter(Boolean).join(' ')||'Live';
const lineBet=l=>l.market==='Moneyline'?l.team+' to win':l.market==='Spread'?`${l.team} ${l.line>0?'+'+l.line:l.line}`:`${l.side} ${l.line} total`;
let since=0;   // how long ago the file on screen was written: a price gets older while nobody reloads it
const old=o=>o?.age*1000+since>75000?` <small class="muted">${ageText(o.age*1000+since)}</small>`:'';
// `q` says which bet it is, so a tap can open it at that book.
const price=(o,b,mark,q,bare)=>{
  if(o?.prices?.[b]==null)return '—';
  const chip=bet({...q,sport:'nba',book:b,price:o.prices[b],bare,live:true});
  return mark?`<strong>${chip}</strong>`:chip;
};
const propBet=(p,g,side,line)=>({player:p.name,market:p.stat,side,line,game:g.a+'@'+g.h});
const lineOf=(l,g)=>l.market==='Total'?{player:g.a+'@'+g.h,market:'Total',side:l.side,line:l.line,game:g.a+'@'+g.h}:teamBet({team:l.team,a:g.a,h:g.h,market:l.market,line:l.line??0,sport:'nba'});

const toGo=p=>p.pre==null||p.have>p.pre?Infinity:(p.pre-p.have)/p.pre;
export function playerRows(d,f={}){
  return d.games.filter(g=>g.status!=='FINAL'&&(!f.liveGame||f.liveGame==='All games'||f.liveGame===nameOf(g))).flatMap(g=>g.players.map(p=>({...p,g})))
    .filter(p=>(!f.liveStat||f.liveStat==='All'||p.stat===f.liveStat)&&(f.liveShow==='At half their line or less'?p.pre!=null&&p.have<=p.pre/2:f.liveShow==='Already passed their line'?p.pre!=null&&p.have>p.pre:f.liveShow==='On the court now'?p.on:f.liveShow==='Targets'?!!p.target:true))
    .sort((x,y)=>backed(y,y.g)-backed(x,x.g)||!!y.target-!!x.target||(f.liveSort==='Closest to his line'?toGo(x)-toGo(y):0)||(y.pre??y.now[0]?.line??0)-(x.pre??x.now[0]?.line??0)||x.name.localeCompare(y.name));
}
// Every live price above Kalshi's chance right now: player bets (both sides, pregame and new lines) and game lines.
export function betterPrices(d){
  const out=[];
  for(const g of d.games.filter(g=>g.status!=='FINAL')){
    for(const l of g.lines)out.push({bet:lineBet(l),g,o:l,q:lineOf(l,g)});
    for(const p of g.players)for(const at of [p.at,...p.now].filter(Boolean))for(const side of ['over','under'])
      out.push({bet:`${p.name} ${side==='over'?'Over':'Under'} ${at.line} ${p.stat.toLowerCase()}`,note:`has ${p.have}`,g,o:at[side],q:propBet(p,g,side==='over'?'Over':'Under',at.line)});
  }
  return out.map(x=>({...x,best:bestGap(x.o)})).filter(x=>x.best?.gap>=WORTH).sort((a,b)=>b.best.gap-a.best.gap);
}
const offerLine=(label,o,q)=>{
  const best=bestGap(o);
  return `<div class="live-offer"><span>${esc(label)}</span>${books.map(b=>o?.prices?.[b]==null?'':`<span>${price(o,b,best?.gap>0&&best.book===b,q)}</span>`).join('')}${o?.chance==null?'':`<span><small>Kalshi</small> ${pct(o.chance)}</span>`}${best?`<span><small>Extra wins</small> ${extra(best.gap)} <small>at</small> ${bookMark(best.book)}</span>`:''}${old(o)}</div>`;
};
const say={hit:['Hit','g'],lost:['Lost','r'],ahead:['On pace','g'],behind:['Behind pace',''],open:['Open','']};
const targetText=t=>`${t.side} ${t.line} at ${odds(t.american).replace('-','−')}`;
const backed=(p,g)=>isBacked(p.target,g?.period), backedTag='<span class="backed">Kalshi Strongly Agrees</span>';
const goldLine=p=>{const t=p.target, strong=backed(p,p.g);return `<div class="live-target${strong?' strong':''}">${strong?backedTag:''}<b>★ Target</b> ${esc(targetText(t))} ${bookMark(t.book)}<span>GOING gives it ${pct(t.going)}, Kalshi ${pct(t.kalshi)}. The price needs ${pct(t.need)}.</span></div>`;};
const card=(p,all,picks=[])=>{
  const passed=p.pre!=null&&p.have>p.pre, unit=all?' '+p.stat.toLowerCase():'';
  const tags=[p.on?badge('On court'):'',passed?badge('Hit','g'):'',p.idle?badge('Has not played in 10+ min','r'):'',p.pf>=4?badge(p.pf+' fouls','r'):''].filter(Boolean).join(' ');
  const offers=[...(p.at?[['pregame line',p.at]]:[]),...p.now.map(x=>['new line',x])];
  return `<article class="live-player${p.target?' gold':''}"><header><strong>${esc(p.name)}</strong> <span class="muted">${esc(p.team)} · ${esc(state(p.g))}</span> ${tags}</header>${p.target?goldLine(p):''}
    <p><b>${p.have}</b>${p.pre==null?unit:` of ${p.pre}${unit}`}${p.heading==null?'':` <span class="muted">· projected</span> ${p.heading}`} <span class="muted">· ${p.min} min${p.going==null?'':' · ours before tip '+p.going}</span></p>
    ${picks.map(f=>{const [t,c]=say[standing(f,p)];return `<p class="live-pick">${f.mine?'Your play':'Book Lag pick'}: ${esc(f.side)} ${f.line}${f.american==null||f.american===''?'':' at '+esc(String(f.american).replace(/^(?=\d)/,'+').replace('-','−'))} ${badge(t,c)}</p>`;}).join('')}
    ${offers.map(([what,x])=>(Object.keys(x.over.prices).length?offerLine('Over '+x.line,x.over,propBet(p,p.g,'Over',x.line)):'')+(Object.keys(x.under.prices).length?offerLine('Under '+x.line,x.under,propBet(p,p.g,'Under',x.line)):'')).join('')||(passed?'':'<p class="subtle">No live price right now.</p>')}</article>`;
};
function gameBox(g){
  const near=m=>[...new Set(g.lines.filter(l=>l.market===m).map(l=>Math.abs(l.line??0)))];
  const main=[], more=[];
  for(const m of ['Moneyline','Spread','Total']){
    const rows=g.lines.filter(l=>l.market===m), even=l=>Math.abs((rows.find(x=>Math.abs(x.line??0)===l)?.chance??.99)-.5);
    const keys=near(m), pick=keys.some(l=>even(l)<.49)?[...keys].sort((a,b)=>even(a)-even(b))[0]:keys[Math.floor(keys.length/2)];
    for(const k of keys)(k===pick?main:more).push(...rows.filter(x=>Math.abs(x.line??0)===k));
  }
  const rows=list=>table([{t:'Bet',cls:'player-cell'},...books.map(b=>bookMark(b)),bookMark('Kalshi'),'Extra wins'],list.map(l=>{const b=bestGap(l);return [cell(esc(lineBet(l))+old(l),'left player-cell'),...books.map(k=>price(l,k,b?.gap>0&&b.book===k,lineOf(l,g),true)),pct(l.chance),b?extra(b.gap):'—'];}),{cls:'compact',wrap:'box'});
  return box(`${team(g.a)} ${g.sa} <span class="muted">at</span> ${team(g.h)} ${g.sh} <span class="muted">· ${esc(state(g))}</span>`,
    main.length?rows(main)+(more.length?`<details class="live-more"><summary>${g.a} at ${g.h}: ${more.length} more spreads and totals</summary>${rows(more)}</details>`:''):empty('No open game lines right now.'));
}
const help='Big number: what he has now, next to his main line before tip. Projected: where he may finish, from that line, tonight’s stats, the minutes we expected, the score and fouls. It is a guide, not a pick. Kalshi: the chance of that side from Kalshi’s prices. Extra wins: how many more of 100 such bets should win than the price needs, if Kalshi is right; it is for the book whose logo follows, and only for a price that was still there at the next check. New line: the book moved its main line. Hit: he already passed his pregame line.';
// The gold cards, and how they have done.
function targetBox(d,shown){
  if(!d.record)return '';
  const now=shown.flatMap(g=>g.players.filter(p=>p.target).map(p=>({p,g}))), r=d.record, list=(d.targets||[]).filter(t=>!t.void), b=TARGET.bar;
  const settled=t=>t.won==null?badge('Waiting'):t.won?badge('Hit','g'):badge('Miss','r');
  return box('★ Targets right now',(now.length?`<ul class="live-better gold">${now.sort((x,y)=>backed(y.p,y.g)-backed(x.p,x.g)||(y.p.target.going-y.p.target.need)-(x.p.target.going-x.p.target.need)).map(({p,g})=>`<li><span><strong>${esc(p.name)} ${esc(p.target.side)} ${p.target.line} ${esc(p.stat.toLowerCase())}</strong> <small class="muted">${esc(nameOf(g))} · has ${p.have}, projected ${p.heading}</small>${backed(p,g)?backedTag:''}</span><span>${bet({...propBet(p,g,p.target.side,p.target.line),sport:'nba',book:p.target.book,price:p.target.american,live:true})} <small class="muted">GOING ${pct(p.target.going)} · needs ${pct(p.target.need)}</small></span></li>`).join('')}</ul>`:empty('No player qualifies right now.'))+
    (list.length?`<details class="live-more" data-keep="targets"><summary>Tonight’s targets: ${list.length}</summary>${table(['Bet','Price','When','Result'],list.map(t=>[cell(esc(betName({player:t.name,market:t.stat,side:t.side,line:t.line,matchup:t.a+'@'+t.h}))+(isBacked(t,quarterOf(t.when))?' '+backedTag:''),'left'),bookPrice(t.book,t.american),esc(t.when),settled(t)]),{cls:'compact',wrap:'box'})}</details>`:'')+
    `<p class="tiny"><strong>Not proven.</strong> ${r.n?`Record so far: ${r.won}-${r.n-r.won}, ${extra((r.won-r.needed)/r.n)} extra wins per 100. They won ${pct(r.won/r.n)}; the prices needed ${pct(r.needed/r.n)}${r.claimed?` and GOING expected ${pct(r.claimed/r.n)}`:''}.`:'The record starts tonight.'} On 196 past games, checked at halftime and twice in the third quarter, the rule made 122 bets and won 52%; the prices needed 50%, and in the newest 81 games it fell short. Live, it looks all game long and finds many more, so the two records are not the same test. It counts as proven after ${b.bets} bets in ${b.games} games if luck can be ruled out.</p>
    <p class="tiny"><strong>Kalshi Strongly Agrees</strong> marks Fanatics targets where Kalshi’s chance beats the price by 3 or more per 100, before the fourth quarter. From December 28 to 30 they went 51-31, which is why they are marked, so those games prove nothing. ${r.backed?.n?`Since December 31: ${r.backed.won}-${r.backed.n-r.backed.won}, ${extra((r.backed.won-r.backed.needed)/r.backed.n)} extra wins per 100.`:'Their own record starts with the games of December 31.'} Live prices often change within a minute, so bet only if the slip still shows this price or better.</p>`,
    'A player turns gold when GOING’s live projection gives a bet at least 5 more wins per 100 than its price needs, Kalshi’s chance beats the price too, and the price was still there at the next check. He must play at least 18 minutes a night, have 3 fouls or fewer, and the game must be within 18 points and not in its last six minutes. Each player and stat is logged once a game, at the first price.');
}
function followBox(picks){
  if(!picks.length)return '';
  const rows=picks.map(x=>({x,s:standing(x,x.p,x.g.status==='FINAL')})), n=k=>rows.filter(r=>r.s===k).length, order={ahead:0,open:1,behind:2,hit:3,lost:4}, most=6;
  rows.sort((a,b)=>!!b.x.mine-!!a.x.mine||order[a.s]-order[b.s]);
  const list=l=>`<ul class="live-better">${l.map(({x,s})=>`<li><span><strong>${esc(betName({player:x.p.name,market:x.stat,side:x.side,line:x.line,matchup:x.g.a+'@'+x.g.h}))}</strong>${x.mine?' '+badge('Yours'):''} <small class="muted">has ${x.p.have}${x.p.heading==null?'':' · projected '+x.p.heading}</small></span><span>${badge(...say[s])}</span></li>`).join('')}</ul>`;
  return box('Tonight’s picks in these games',`<p>${n('hit')} hit, ${n('lost')} lost, ${rows.length-n('hit')-n('lost')} still open.</p>`+list(rows.slice(0,most))+(rows.length>most?`<details class="live-more"><summary>${rows.length-most} more picks</summary>${list(rows.slice(most))}</details>`:''),
    'Book Lag picks and your saved plays on these players. On pace means his projected finish is on the right side of the line.');
}
export function nbaLivePage(d,now=Date.now()){
  since=Math.max(0,ageOf(d,now)??0);
  const f=S.f||{}, live=d.games.filter(g=>g.status!=='FINAL'), game=[...live,...d.done??[]].some(g=>nameOf(g)===f.liveGame)?f.liveGame:'All games', stats=['Points','Rebounds','Assists','Threes','Pts+Reb+Ast','Steals','Blocks','All'], picks=followed(d.picks,local('plays',[]),d);
  const top='<h1>NBA Live</h1><p class="subtle">Pick a game for its box score and plays. Scores and that box score come in as soon as ESPN has them, usually 5 to 25 seconds behind the court. Prices follow the books, which send new ones about once a minute. For tracking only: none of this is a proven pick.</p>';
  const chip=(v,html)=>`<button type="button" class="live-chip ${game===v?'on':''}" aria-pressed="${game===v}" ${action('set','liveGame:'+v)}>${html}</button>`, done=d.done??[], gameChip=g=>chip(nameOf(g),`<b>${esc(g.a)} ${g.sa}–${g.sh} ${esc(g.h)}</b><small>${esc(state(g))}</small>`);
  const chipRow=html=>`<div class="live-chips" role="group" aria-label="Pick a game">${html}</div>`;
  const ended=done.find(g=>nameOf(g)===f.liveGame), panel=g=>{if(d.open?.id!==g.id)globalThis.setTimeout?.(()=>ask?.(),0);return gamePanel(d.open?.id===g.id?d.open:null);};
  if(ended&&!live.some(g=>nameOf(g)===f.liveGame))return top+chipRow((live.length?chip('All games','<b>All games</b>'):'')+live.map(gameChip).join('')+done.map(gameChip).join(''))+panel(ended);
  if(!live.length){
    if(done.length)return top+box('Finished games',(d.soon?.length?`<p>Starting soon: ${d.soon.map(g=>esc(nameOf(g))).join(' · ')}.</p>`:'')+chipRow(done.map(gameChip).join('')))+racePanel(d.race);
    if(d.failed)return top+'<div class="callout" role="status"><strong>Live prices can’t be loaded right now.</strong> Games may still be on. This page keeps trying.</div>';
    return top+box('',empty(d.soon?.length?'Starting soon: '+d.soon.map(g=>nameOf(g)+(g.iso?', '+et(g)+' ET':'')).join(' · ')+'.':'No NBA game is being played right now. This page fills in by itself when one starts.'));
  }
  const view={...f,liveGame:game}, rows=playerRows(d,view), shown=live.filter(g=>game==='All games'||nameOf(g)===game);
  const status=d.late||ageOf(d,now)>lateAfter?`<div class="callout" role="status"><strong>${d.statsAt?'These prices are':'These numbers are'} old.</strong> The last update was at ${esc(clockET(d.updated))}. Do not bet from them.</div>`:
    `<p class="live-status"><span class="badge g">Live</span> ${d.statsAt?'Scores':'Updated'} <span data-live-age="${d.statsAt??Date.parse(d.updated)}">${ageText(Math.max(0,now-(d.statsAt??Date.parse(d.updated))))}</span>${d.statsAt?', prices sent '+esc(ageText(ageOf(d,now))):''}${d.problems?.length?' · <span class="subtle">some data was missing in the last check</span>':''}</p>`;
  const chips=chipRow((live.length>1||done.length?chip('All games','<b>All games</b>'):'')+live.map(gameChip).join('')+done.map(gameChip).join(''));
  const one=shown.length===1&&d.statsAt!=null?panel(shown[0]):'';
  const good=betterPrices({games:shown}), most=6;
  const better=box('Better than Kalshi right now',(good.length?`<ul class="live-better">${good.slice(0,most).map(x=>`<li><span><strong>${esc(x.bet)}</strong> <small class="muted">${esc(nameOf(x.g))}${x.note?' · '+esc(x.note):''}</small></span><span>${price(x.o,x.best.book,true,x.q)} <small class="muted">${extra(x.best.gap)} per 100</small>${old(x.o)}</span></li>`).join('')}</ul>${good.length>most?`<p class="tiny">${good.length-most} more below.</p>`:''}`:empty('No live price beats Kalshi right now.'))+
    '<p class="tiny">Not an edge so far. We tested player bets like these on 81 past games and they won less often than their prices needed.</p>','A price is listed when Kalshi’s chance is higher than the price needs. It must still be there after both have been checked again, because many live gaps are only a price the book has not updated yet.');
  const limit=f.liveAll==='yes'?Infinity:24;
  const players=box('Players',tools(toggles(stats,'liveStat'))+tools(select('Show','liveShow',['Everyone','Targets','On the court now','At half their line or less','Already passed their line'])+select('Sort','liveSort',['Highest line','Closest to his line']))+
    (f.liveShow==='At half their line or less'?'<div class="callout">In 196 past games, betting the Over at Fanatics on players this far behind at halftime lost money: those bets won about 24% of the time and needed about 31%.</div>':'')+
    (rows.length?`<div class="live-players">${rows.slice(0,limit).map(p=>card(p,view.liveStat==='All',picks.filter(x=>x.p===d.games.find(g=>g.id===p.g.id)?.players.find(q=>q.name===p.name&&q.stat===p.stat)))).join('')}</div>${rows.length>limit?tools(btn(`Show all ${rows.length}`,'set','liveAll:yes')):''}`:empty('No players match these filters.')),help);
  const lines=`<div class="live-games">${shown.map(gameBox).join('')}</div>`;
  return top+status+chips+one+(one?'':racePanel(d.race))+targetBox(d,shown)+followBox(picks.filter(x=>shown.some(g=>g.id===x.g.id)))+better+(shown.length===1?lines+players:players+lines)+howToRead+
    '<p class="tiny">Live prices change within seconds, so check the price on your slip. No live rule has passed our test yet. Live scores and stats: ESPN.</p>';
}
