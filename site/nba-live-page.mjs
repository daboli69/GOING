// NBA Live: scores, players against their pregame lines, and live book prices next to Kalshi. The file comes from GOING's live Worker
// (workers/live-prices), written once a minute during games by scripts/nba-live.mjs.
import {current as S,badge,box,cell,empty,esc,select,table,team,tools} from './ui.mjs';
import {readJson} from './pro-refresh.mjs';
import {per100} from './plain-chance.mjs';
import {edge} from './nba-live-core.mjs';

export const liveURL='https://live.goingplaybook.com/nba', lateAfter=3*60000;
const books=['Fanatics','DraftKings'], odds=n=>(n>0?'+':'')+n, pct=x=>x==null?'—':Math.round(100*x)+'%';
const clockET=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',second:'2-digit'})+' ET';
const ageOf=(d,now)=>d?.updated?now-Date.parse(d.updated):null;

export async function loadNbaLive(read=readJson,now=Date.now()){
  const d=await read(liveURL).catch(()=>null);
  if(!Array.isArray(d?.games))return S.nbaLive?.games?{...S.nbaLive,failed:true,late:ageOf(S.nbaLive,now)>lateAfter}:{games:[],soon:[],updated:null,failed:true};
  return {...d,failed:false,late:ageOf(d,now)>lateAfter};
}
// The best gap over Kalshi among the two books, for one offer {chance, prices}.
export const bestGap=o=>o?books.map(b=>({book:b,gap:edge(o.chance,o.prices?.[b])})).filter(x=>x.gap!=null).sort((x,y)=>y.gap-x.gap)[0]??null:null;
const gapCell=g=>g==null?cell('—'):{...cell(g.gap>=.03?badge(per100(g.gap),'g'):esc(per100(g.gap)),'',g.book+' against Kalshi'),value:g.gap};
const price=(o,b)=>o?.prices?.[b]==null?'—':esc(odds(o.prices[b]));
const lineBet=l=>l.market==='Moneyline'?team(l.team):l.market==='Spread'?`${team(l.team)} ${esc(l.line>0?'+'+l.line:l.line)}`:esc(`${l.side} ${l.line}`);
const state=g=>g.status==='FINAL'?'Final':g.detail||[g.period&&'Q'+g.period,g.clock].filter(Boolean).join(' ');

export function playerRows(d,f={}){
  return d.games.filter(g=>g.status!=='FINAL'&&(!f.liveGame||f.liveGame==='All games'||f.liveGame===g.a+' at '+g.h)).flatMap(g=>g.players.map(p=>({...p,g,gap:bestGap(p.at)})))
    .filter(p=>(!f.liveStat||f.liveStat==='All'||p.stat===f.liveStat)&&(f.liveShow==='Better than Kalshi'?p.gap?.gap>0:f.liveShow==='Behind their line'?p.pre!=null&&p.have<=p.pre/2:true))
    .sort((x,y)=>(y.gap?.gap??-9)-(x.gap?.gap??-9)||(y.pre??0)-(x.pre??0));
}
export function nbaLivePage(d,now=Date.now()){
  const f=S.f||{}, live=d.games.filter(g=>g.status!=='FINAL'), rows=playerRows(d,f), stats=['Points','Rebounds','Assists','Threes','All'];
  const top='<h1>NBA Live</h1><p class="subtle">Scores, players against their pregame lines, and live prices next to Kalshi. New numbers about every minute during games.</p>';
  const status=d.failed&&!d.updated?'<div class="callout"><strong>Live prices are not connected right now.</strong> This page keeps trying.</div>':
    live.length&&(d.late||now-Date.parse(d.updated)>lateAfter)?`<div class="callout"><strong>These numbers are old.</strong> The last update was at ${esc(clockET(d.updated))}. Do not bet from them.</div>`:
    live.length?`<p><span class="badge g">Live</span> Updated ${esc(clockET(d.updated))}${d.problems?.length?' · <span class="subtle">Some data was missing in the last check.</span>':''}</p>`:'';
  if(!live.length)return top+status+box('',empty(d.soon?.length?'Starting soon: '+d.soon.map(g=>g.a+' at '+g.h).join(', ')+'.':'No NBA game is being played right now. This page fills in by itself when one starts.'));
  const games=live.map(g=>box(`${team(g.a)} ${g.sa} <span class="muted">at</span> ${team(g.h)} ${g.sh}`,`<p class="subtle">${esc(state(g))}</p>`+(g.lines.length?table(['Bet',...books,'Kalshi','Against Kalshi'],
    g.lines.map(l=>[cell(lineBet(l),'left'),...books.map(b=>price(l,b)),pct(l.chance),gapCell(bestGap(l))]),{cls:'compact',wrap:'box'}):empty(g.priced?'No open game lines right now.':'No live prices for this game right now.')))).join('');
  const players=box('Players',tools(select('Stat','liveStat',stats)+select('Game','liveGame',['All games',...live.map(g=>g.a+' at '+g.h)])+select('Show','liveShow',['Everyone','Better than Kalshi','Behind their line']))+
    (rows.length?table(['Player','Has','Pregame line','On pace for','Fanatics Over','DraftKings Over','Kalshi','Against Kalshi','GOING pregame','Line now','Min','Fouls'],rows.map(p=>[
      cell(`${esc(p.name)}<br><span class="subtle">${esc(p.team+(f.liveStat==='All'?' · '+p.stat:''))}</span>`,'left'),`<strong>${p.have}</strong>`,p.pre==null?'—':p.have>p.pre?cell(p.pre+' '+badge('Hit','g')):p.pre,p.heading??'—',
      price(p.at,'Fanatics'),price(p.at,'DraftKings'),pct(p.at?.chance),gapCell(p.gap),p.going??'—',p.now.length?esc(p.now.map(x=>x.line).join(', ')):'—',p.min,p.pf>=4?badge(p.pf,'r'):p.pf]),{cls:'compact',wrap:'box',sort:'nba-live',limit:60}):empty('No players match these filters.')),
    'Over prices are for the player’s pregame line. “Line now” is the book’s current main line when it moved. “On pace for” blends his pregame line with tonight, using his usual minutes, the score and fouls.');
  return top+status+players+games+
    '<p class="tiny">“Against Kalshi” is how many more of 100 such bets should win than the price needs, if Kalshi’s chance is right. This page is for tracking: no live rule has passed our test yet. In the first 76 games we replayed, betting the Over on players who were behind at halftime lost money. Live prices change within seconds, so check the price on your slip.</p>';
}
