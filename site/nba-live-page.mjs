// NBA Live: scores, players against their pregame lines, and live book prices next to Kalshi. The file comes from GOING's live Worker
// (workers/live-prices), written once a minute during games by scripts/nba-live.mjs.
import {bet,bookMark,bookPrice,teamBet} from './bet-slip.mjs';
import {action,btn,current as S,badge,box,cell,empty,esc,et,select,table,team,toggles,tools} from './ui.mjs';
import {readJson} from './pro-refresh.mjs';
import {howToRead} from './plain-chance.mjs';
import {edge} from './nba-live-core.mjs';

export const liveURL='https://live.goingplaybook.com/nba', lateAfter=3*60000, WORTH=.005;
const books=['Fanatics','DraftKings'], odds=n=>(n>0?'+':'')+n, pct=x=>x==null?'—':Math.round(100*x)+'%', extra=x=>(x>=0?'+':'−')+Math.abs(100*x).toFixed(1);
const clockET=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET';
const ageOf=(d,now)=>d?.updated?now-Date.parse(d.updated):null;
export const ageText=ms=>ms<90000?Math.max(1,Math.round(ms/1000))+' sec ago':Math.round(ms/60000)+' min ago';

export async function loadNbaLive(read=readJson,now=Date.now()){
  const d=await read(liveURL).catch(()=>null);
  if(!Array.isArray(d?.games))return S.nbaLive?.updated?{...S.nbaLive,failed:true,late:ageOf(S.nbaLive,now)>lateAfter}:{games:[],soon:[],updated:null,failed:true};
  return {...d,failed:false,late:ageOf(d,now)>lateAfter};
}
// The best gap over Kalshi among the two books, for one offer {chance, prices, apart}. Fanatics wins a tie. Prices seen at different
// times are not compared.
export const bestGap=o=>o?books.filter(b=>!o.apart?.includes(b)).map(b=>({book:b,gap:edge(o.chance,o.prices?.[b])})).filter(x=>x.gap!=null).sort((x,y)=>y.gap-x.gap)[0]??null:null;
const nameOf=g=>g.a+' at '+g.h;
const state=g=>g.detail||[g.period&&'Q'+g.period,g.clock].filter(Boolean).join(' ')||'Live';
const lineBet=l=>l.market==='Moneyline'?l.team+' to win':l.market==='Spread'?`${l.team} ${l.line>0?'+'+l.line:l.line}`:`${l.side} ${l.line} total`;
const old=o=>o?.age>90?` <small class="muted">${ageText(o.age*1000)}</small>`:'';
// `q` says which bet it is, so a tap can open it at that book.
const price=(o,b,mark,q,bare)=>{
  if(o?.prices?.[b]==null)return '—';
  const chip=bet({...q,sport:'nba',book:b,price:o.prices[b],bare,live:true});
  return mark?`<strong>${chip}</strong>`:chip;
};
const propBet=(p,g,side,line)=>({player:p.name,market:p.stat,side,line,game:g.a+'@'+g.h});
const lineOf=(l,g)=>l.market==='Total'?{player:g.a+'@'+g.h,market:'Total',side:l.side,line:l.line,game:g.a+'@'+g.h}:teamBet({team:l.team,a:g.a,h:g.h,market:l.market,line:l.line??0,sport:'nba'});

export function playerRows(d,f={}){
  return d.games.filter(g=>g.status!=='FINAL'&&(!f.liveGame||f.liveGame==='All games'||f.liveGame===nameOf(g))).flatMap(g=>g.players.map(p=>({...p,g})))
    .filter(p=>(!f.liveStat||f.liveStat==='All'||p.stat===f.liveStat)&&(f.liveShow==='At half their line or less'?p.pre!=null&&p.have<=p.pre/2:f.liveShow==='Already passed their line'?p.pre!=null&&p.have>p.pre:true))
    .sort((x,y)=>(y.pre??y.now[0]?.line??0)-(x.pre??x.now[0]?.line??0)||x.name.localeCompare(y.name));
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
  return `<div class="live-offer"><span>${esc(label)}</span>${books.map(b=>o?.prices?.[b]==null?'':`<span>${price(o,b,best?.gap>0&&best.book===b,q)}</span>`).join('')}${o?.chance==null?'':`<span><small>Kalshi</small> ${pct(o.chance)}</span>`}${best?`<span><small>Extra wins</small> ${extra(best.gap)}</span>`:''}${old(o)}</div>`;
};
const card=(p,all)=>{
  const passed=p.pre!=null&&p.have>p.pre, unit=all?' '+p.stat.toLowerCase():'';
  const tags=[passed?badge('Hit','g'):'',p.idle?badge('Has not played in 10+ min','r'):'',p.pf>=4?badge(p.pf+' fouls','r'):''].filter(Boolean).join(' ');
  const offers=[...(p.at?[['pregame line',p.at]]:[]),...p.now.map(x=>['new line',x])];
  return `<article class="live-player"><header><strong>${esc(p.name)}</strong> <span class="muted">${esc(p.team)} · ${esc(state(p.g))}</span> ${tags}</header>
    <p><b>${p.have}</b>${p.pre==null?unit:` of ${p.pre}${unit}`}${p.heading==null?'':` <span class="muted">· projected</span> ${p.heading}`} <span class="muted">· ${p.min} min${p.going==null?'':' · ours before tip '+p.going}</span></p>
    ${offers.map(([what,x])=>offerLine('Over '+x.line,x.over,propBet(p,p.g,'Over',x.line))+(Object.keys(x.under.prices).length?offerLine('Under '+x.line,x.under,propBet(p,p.g,'Under',x.line)):'')).join('')||(passed?'':'<p class="subtle">No live price right now.</p>')}</article>`;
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
const help='Big number: what he has now, next to his main line before tip. Projected: where he may finish, from that line, tonight’s stats, the minutes we expected, the score and fouls. It is a guide, not a pick. Kalshi: the chance of that side from Kalshi’s prices. Extra wins: how many more of 100 such bets should win than the price needs, if Kalshi is right; it is for the price in bold. New line: the book moved its main line. Hit: he already passed his pregame line.';
export function nbaLivePage(d,now=Date.now()){
  const f=S.f||{}, live=d.games.filter(g=>g.status!=='FINAL'), stats=['Points','Rebounds','Assists','Threes','All'];
  const top='<h1>NBA Live</h1><p class="subtle">Live scores, stats and prices, about every minute. For tracking only: these are not picks.</p>';
  if(!live.length){
    if(d.failed)return top+'<div class="callout" role="status"><strong>Live prices can’t be loaded right now.</strong> Games may still be on. This page keeps trying.</div>';
    return top+box('',empty(d.soon?.length?'Starting soon: '+d.soon.map(g=>nameOf(g)+(g.iso?', '+et(g)+' ET':'')).join(' · ')+'.':'No NBA game is being played right now. This page fills in by itself when one starts.'));
  }
  const game=live.some(g=>nameOf(g)===f.liveGame)?f.liveGame:'All games', view={...f,liveGame:game}, rows=playerRows(d,view), shown=live.filter(g=>game==='All games'||nameOf(g)===game);
  const status=d.late||ageOf(d,now)>lateAfter?`<div class="callout" role="status"><strong>These numbers are old.</strong> The last update was at ${esc(clockET(d.updated))}. Do not bet from them.</div>`:
    `<p class="live-status"><span class="badge g">Live</span> Updated <span data-live-age="${Date.parse(d.updated)}">${ageText(ageOf(d,now))}</span>${d.problems?.length?' · <span class="subtle">some data was missing in the last check</span>':''}</p>`;
  const chip=(v,html)=>`<button type="button" class="live-chip ${game===v?'on':''}" aria-pressed="${game===v}" ${action('set','liveGame:'+v)}>${html}</button>`;
  const chips=`<div class="live-chips" role="group" aria-label="Pick a game">${live.length>1?chip('All games','<b>All games</b>'):''}${live.map(g=>chip(nameOf(g),`<b>${esc(g.a)} ${g.sa}–${g.sh} ${esc(g.h)}</b><small>${esc(state(g))}</small>`)).join('')}</div>`;
  const good=betterPrices({games:shown}), most=6;
  const better=box('Better than Kalshi right now',(good.length?`<ul class="live-better">${good.slice(0,most).map(x=>`<li><span><strong>${esc(x.bet)}</strong> <small class="muted">${esc(nameOf(x.g))}${x.note?' · '+esc(x.note):''}</small></span><span>${price(x.o,x.best.book,true,x.q)} <small class="muted">${extra(x.best.gap)} per 100</small></span></li>`).join('')}</ul>${good.length>most?`<p class="tiny">${good.length-most} more below, with the better price in bold.</p>`:''}`:empty('No live price beats Kalshi right now.'))+
    '<p class="tiny">Not an edge so far. We tested player bets like these on 81 past games and they won less often than their prices needed.</p>','A price is listed when Kalshi’s chance is higher than the price needs. Prices seen more than 90 seconds apart are not compared.');
  const limit=f.liveAll==='yes'?Infinity:24;
  const players=box('Players',tools(toggles(stats,'liveStat'))+tools(select('Show','liveShow',['Everyone','At half their line or less','Already passed their line']))+
    (f.liveShow==='At half their line or less'?'<div class="callout">In 196 past games, betting the Over at Fanatics on players this far behind at halftime lost money: those bets won about 24% of the time and needed about 31%.</div>':'')+
    (rows.length?`<div class="live-players">${rows.slice(0,limit).map(p=>card(p,view.liveStat==='All')).join('')}</div>${rows.length>limit?tools(btn(`Show all ${rows.length}`,'set','liveAll:yes')):''}`:empty('No players match these filters.')),help);
  return top+status+chips+better+players+`<div class="live-games">${shown.map(gameBox).join('')}</div>`+howToRead+
    '<p class="tiny">Live prices change within seconds, so check the price on your slip. No live rule has passed our test yet. Live scores and stats: ESPN.</p>';
}
