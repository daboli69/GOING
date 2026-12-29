// King of the Court: Trends. What nine seasons of slate leaders had in common, and which of tonight's players have it.
// The counting is in nba-king-core.mjs, the tested numbers in nba-king-trends-data.mjs, the method in research/king-trends.
import {boards,CONDITIONS,kingBoard,kingSlate,sneaky} from './nba-king-core.mjs';
import tested from './nba-king-trends-data.mjs';
import versus from './nba-king-versus.mjs';
import {current as S,badge,box,cell,empty,esc,table,team,tile,toggles} from './ui.mjs';
import {teamCode} from './market-watch-data.mjs';

const pct=(x,n=0)=>(100*x).toFixed(n)+'%', code=t=>teamCode('nba',t), times=x=>x.toFixed(2)+'x';
const keyOf=Object.fromEntries(Object.entries(boards).map(([k,l])=>[l,k]));
export function homeSpread(g){
  const m=String(g.odds?.details??'').match(/^([A-Z]+)\s+([-+−]?\d+(?:\.\d+)?)$/);
  if(!m)return /^(pk|pick|even)/i.test(g.odds?.details??'')?0:undefined;
  const line=Number(m[2].replace('−','-'));return code(m[1])===code(g.h)?line:-line;
}
// `players`: the page's players; `out(p)`: listed out tonight; `lines(p)`: his betting lines.
export function kingTonight({date,players,games,out,lines}){
  return kingSlate({date,players:players.map(p=>({...p,pos:p.rawPos??p.pos})),games:games.map(g=>({id:g.id,a:g.a,h:g.h,spread:homeSpread(g),total:Number(g.odds?.total)||undefined})),playing:p=>!out(p),linesFor:lines,
    older:(p,opp)=>{const x=versus[p.id]?.[opp];return x?{n:x[0],pts:x[1],reb:x[2],ast:x[3],pra:x[1]+x[2]+x[3]}:null;}});
}
// Mirrors ("no regular teammate is out") say the same thing twice, so a player shows the stronger half only.
const chips=(why,most=3)=>[...why].sort((a,b)=>Math.abs(Math.log(b.lift2))-Math.abs(Math.log(a.lift2))).filter(t=>!(t.id==='mate'&&why.some(x=>['star','many','fresh'].includes(x.id)))).slice(0,most).map(t=>badge(t.label.replace(/ \(.*\)$/,''),t.lift2>=1?'g':'r')).join(' ');
const named=new Map(CONDITIONS.map(c=>[c.id,c]));
function tonightList(rows){
  const top=Math.max(...rows.map(r=>r.chance));
  return `<ul class="live-better king-list">${rows.map(r=>`<li><span><span><strong>${esc(r.name)}</strong> <small class="muted">${esc(r.team)} ${r.home?'vs':'@'} ${esc(r.opp)} · projected ${r.proj.toFixed(1)}</small></span><span class="king-why">${chips(r.why)}</span></span><span>${tile(pct(r.chance,1),r.chance,r.chance/top).html}<small class="muted">${pct(r.base,1)} before trends</small></span></li>`).join('')}</ul>`;
}
const odds=new Set(['close','mid','wide','blowout','fav','dog','high','low','top','shootout']);
const gameNote={pra:'Close games did not produce more PRA leaders, and favorites did no better than underdogs. High totals helped a little before 2024, but not reliably since.',
  pts:'None of these was reliable for points once the player’s own projection is counted.',reb:'Low-total games had fewer rebound leaders both times. The spread did not matter.',ast:'High-total games had more assist leaders both times. The spread did not matter.'};
function trendTable(list){
  const color=x=>.5+Math.log(x)/1.4;
  return table(['Trend','Leaders with it','Expected','2018 to 2024','2024 to now','Result'],list.map(t=>[cell(esc(named.get(t.id).label),'left player-cell'),pct(t.share),pct(t.usual),tile(times(t.lift),t.lift,color(t.lift)),tile(times(t.lift2),t.lift2,color(t.lift2)),
    t.ok?badge('Held up','g'):t.once?badge('Did not repeat'):badge('No effect')]),{cls:'compact tiles board-teams king-trends'});
}
const weekday=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function kingTrends(input){
  S.f.kingBoard??='PRA';
  const label=boards[keyOf[S.f?.kingBoard]]?S.f.kingBoard:'PRA', k=keyOf[label], b=tested.boards[k], say=label==='PRA'?'PRA':label.toLowerCase();
  const slate=input.games.length?kingTonight(input):{rows:[]}, board=kingBoard(slate,k,b), extra=sneaky(board), near=board.filter(r=>r.place>5&&r.chance>=.01&&r.chance>r.base).slice(0,3), lined=board[0]?.lined;
  const out=Object.entries(slate.out??{}).map(([t,l])=>`${esc(t)}: ${l.map(p=>esc(p.name)+(p.fresh?' (new)':'')).join(', ')}`);
  const good=b.trends.filter(t=>t.ok&&!odds.has(t.id)).sort((x,y)=>Math.abs(Math.log(y.lift2*y.lift))-Math.abs(Math.log(x.lift2*x.lift))), game=b.trends.filter(t=>odds.has(t.id)), rest=b.trends.filter(t=>!t.ok&&!odds.has(t.id)&&t.share>0), l=b.later, each=x=>(100*x/l.sneaky).toFixed(1);
  const better=l.led>l.expected*1.25;
  return box('Who Leads the Slate: Trends',`<div class="tools">${toggles(Object.values(boards),'kingBoard')}</div>
    <p>We checked ${tested.nights.toLocaleString('en-US')} nights since 2018, every day of the week. Our top pick led ${label==='PRA'?'in PRA':'in '+say} on <b>${pct(b.rank.first)}</b> of them. The leader came from outside our top five on <b>${pct(b.rank.fifteen+b.rank.rest)}</b>.</p>`+
    (board.length?`<h3>Tonight’s best chances</h3>${tonightList(board.slice(0,8))}<p class="tiny">${lined?'Betting lines are out and count for most of this. They already know who is injured, so the trends count half.':'Betting lines are not out yet, so the trends count in full. This changes when lines and injury news arrive.'}${input.games.length<3?' The trends were tested on nights with three or more games, so read tonight with care.':''}</p>
    <h3>Sneaky picks</h3>${extra.length?tonightList(extra.slice(0,6)):near.length?'<p>Nobody clears the bar right now. The closest:</p>'+tonightList(near):empty('Nobody outside the top five stands out right now.')}
    <p class="tiny">Players outside our top five whose chance the trends raise by a quarter or more. ${better?`On ${l.nights} later nights, players like these led ${each(l.led)} times per 100, against ${each(l.expected)} expected without the trends.`:`On ${l.nights} later nights, players like these led ${each(l.led)} times per 100, about the ${each(l.expected)} expected without the trends, so this list has not proven itself for ${say}.`} Each one still loses far more often than he wins, and this is not proven against any sportsbook’s price.</p>
    ${out.length?`<details class="live-more"><summary>Regulars counted as out: ${Object.values(slate.out).flat().length}</summary><p class="subtle">${out.join('<br>')}</p></details>`:''}`:empty('No slate to rank for this day.')),
    'Chance is how often he has the most of everyone playing. Before trends is the same from his projection alone. Green labels have gone with more leaders than expected, red ones with fewer.','in-picture')+
  box(`What ${label==='PRA'?'PRA':label} Leaders Had in Common`,`<p>“Expected” is how often leaders would have it just because good players do. A trend matters when leaders have it more often than that. 1.50x means one and a half times as many leaders as expected.</p>${trendTable(good)}
    <h3>Spread and total</h3>${trendTable(game)}<p class="tiny">${gameNote[k]}</p>
    <details class="live-more"><summary>Tested, but no reliable effect: ${rest.length}</summary>${trendTable(rest)}</details>
    <h3>Day of the week</h3>${table(['Day','Nights',label==='PRA'?'Average winning PRA':'Average winning number','Top pick won','Leader outside top five'],b.days.map((d,i)=>[cell(weekday[i],'left'),d.n,d.best.toFixed(1),pct(d.win),pct(d.out)]),{cls:'compact'})}
    <p class="tiny">Most of this is the number of games. Wednesdays and Fridays average more than nine, so more players can win. Tuesdays average six.</p>`,
    `Found on ${tested.older} nights from 2018-19 to 2023-24, then checked on ${tested.newer} nights since. “Held up” means the same direction both times and stronger than luck both times, after allowing for how many trends we tried. Injuries use who actually sat out.`,'in-picture');
}
