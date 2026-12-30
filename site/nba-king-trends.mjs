// King of the Court: Trends. What nine seasons of slate leaders had in common, and which of tonight's players have it.
// The counting is in nba-king-core.mjs, the tested numbers in nba-king-trends-data.mjs, the method in research/king-trends.
import {boards,CONDITIONS,kingBoard,kingSlate,sneaky} from './nba-king-core.mjs';
import tested from './nba-king-trends-data.mjs';
import versus from './nba-king-versus.mjs';
import {current as S,badge,box,cell,dateLabel,empty,esc,headshot,logo,table,team,tile,toggles} from './ui.mjs';
import {calls,countCalls,kingCalls,slateSizes,tested as callTest,winningGroups,winningPra} from './nba-king-calls.mjs';
import {reviewBox} from './nba-night-review.mjs';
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
// The call on each player of the chart: id -> {call, chance}.
export function callsTonight(input,rows){
  const slate=input.games.length?kingTonight(input):{rows:[]};
  return kingCalls({rows,board:kingBoard(slate,'pra',tested.boards.pra),leans:input.leans,totals:input.totals,date:input.date});
}
// Who has a raised chance of a new season high (research/king-leans/HIGHS-PREREG.md). `rows`: the chart, with the final chance to win the slate.
export function highsBox(leans,date,rows=[]){
  const list=leans?.days?.[date]?.highs;if(!list)return '';
  const by=new Map(rows.map(p=>[String(p.id),p])), r=leans.highs, on=list.filter(p=>p.mark&&by.has(String(p.id))).map(p=>({...p,win:by.get(String(p.id)).chance??0})).filter(p=>p.win>=.002).sort((a,b)=>b.win-a.win), x=n=>n.toFixed(1);
  const show=l=>`<ul class="live-better king-list">${l.map(p=>`<li><span><span><strong>${esc(p.name)}</strong> <small class="muted">${esc(p.team)} vs ${esc(p.opp)} · season high ${p.high}${p.chance>=.02?` · ${pct(p.chance,1)} to beat it`:''}</small></span><span class="king-why">${(p.why.length?p.why:['Several Small Signs']).map(w=>badge(w,'g')).join('')}</span></span><span>${tile(pct(p.win,1),p.win,Math.min(1,p.win/.1)).html}<small class="muted">Final %</small></span></li>`).join('')}</ul>`;
  const long=on.filter(p=>p.win<.04), top=on.filter(p=>p.win>=.04);
  return box('Big Night Watch',`<p>Players with a raised chance of a big night, up to a new season high in PRA. About 3 in 10 slate winners set a new high the night they won.</p>
    <h3>Long Shots on Watch</h3>${long.length?show(long)+'<p class="tiny">If you want a long shot, start here. On test nights they won the slate 2.4% of the time each, other long shots 1.6%. Still long odds, and thinner for anyone colored Avoid.</p>':empty('No long shot is on watch right now.')}
    ${top.length?`<h3>Favorites on Watch</h3>${show(top)}<p class="tiny">More likely to set a new high, but they did not win the slate more often than their Final % says.</p>`:''}
    <p class="tiny"><b>What raises the chance:</b> regular teammates out. With three or more out, new highs came 1.6 times as often as usual. A full lineup, a slow opponent or a long layoff lowers it. Hot streaks, a “lucky” old high and being home made no clear difference.</p>
    <p class="tiny"><b>Tested:</b> 354 nights since October 2024 that had no part in finding this. Marked players set 110 new highs when 55 were expected, about 1 in 19 tries. The mark does not change Final %.</p>
    <p class="tiny"><b>Live since December 29:</b> ${r?.marked?.players?`${r.marked.beat} new ${r.marked.beat===1?'high':'highs'} from ${r.marked.players} marked players, ${x(r.marked.expected)} expected. Everyone else: ${r.rest.beat} from ${r.rest.players}, ${x(r.rest.expected)} expected.`:'no finished nights yet.'}</p>`,
    '“Expected” already counts how close he is to his high, his projection and how many games he has played. Players need a projection of 20 or more and 10 games this season. It uses tonight’s injury report and updates until tip.');
}
// The picture for sending to friends ("Save image"): one tall sheet at phone width with only what helps to pick a player. Kept out of view on the page.
const plainWhy={'Shares the Ball With Stars':'Shares With Stars','Better Over a Longer Stretch':'Better Long Term','Worse Over a Longer Stretch':'Worse Long Term','Does Well Shorthanded':'Good Shorthanded'};
export function shareSheet({date,leans,totals,rows=[]},count,when){
  const shown=calls.filter(c=>c.id!=='avoid').map(c=>[c,rows.filter(p=>p.call===c.id).slice(0,5)]).filter(([,l])=>l.length);if(!shown.length)return '';
  const day=new Map((leans?.days?.[date]?.players??[]).map(p=>[String(p.id),p])), top=Math.max(...rows.map(p=>p.chance||0)), need=winningPra[Math.min(13,count)], tag=(w,good)=>`<b class="${good?'good':'bad'}">${esc(plainWhy[w]??w)}</b>`;
  const why=p=>{
    const game=totals?.games?.[p.g?.id], on=[...(p.watch?.mark?p.watch.why:[]).map(w=>[w,1]),...(day.get(String(p.id))?.why??[]),...(game?.lean&&game.date===date?[['Game Leans '+game.lean,game.lean==='Over']]:[])];
    const said=on.some(([w])=>/^\d+ Regulars Out$/.test(w));   // the same news once
    return on.filter(([w],i)=>on.findIndex(x=>x[0]===w)===i&&!(said&&/^(Regulars Out,|Big Hole|Does Well)/.test(w))).slice(0,2).map(([w,good])=>tag(w,good>0)).join('');
  };
  const head=p=>p.img&&/^https:\/\//.test(p.img)?`<img class="head" src="${esc(headshot(p.img))}" alt="">`:'<i></i>', num=(text,shade)=>tile(text,0,shade).html;
  const line=(p,c)=>`<div class="share-row call-${c.id}">${head(p)}<span class="share-who"><strong>${esc(p.name)}</strong><small>${logo(p.team)} ${esc(p.team)} ${p.g?.a===p.team?'at':'vs'} ${esc(p.opp)}</small>${c.id==='long'?'':`<em>${why(p)}</em>`}</span>
    ${num(Math.round(p.projected),(p.projected-14)/28)}${p.high?num(p.high.pra,p.high.shade):'<span class="tile"></span>'}${num(pct(p.chance,p.chance<.0995?1:0),p.chance/top)}</div>`;
  const watch=rows.filter(p=>p.watch?.mark&&p.chance>=.002).slice(0,3), over=Object.values(totals?.games??{}).filter(g=>g.date===date&&g.lean==='Over').sort((a,b)=>Math.abs(b.size)-Math.abs(a.size)).slice(0,3);
  return `<div class="share-sheet" hidden><div class="share-top"><span><b class="share-name">King of the Court</b><small>${esc(dateLabel(date,true))} · ${count} ${count===1?'game':'games'}</small></span><small>goingplaybook.com</small></div>
    <p class="share-ask">Who will have the most <b>points + rebounds + assists</b> tonight?${need?` It usually takes about <b>${Math.round(need[1])}</b> to win.`:''}</p>
    ${shown.map(([c,l],i)=>`<div class="share-group call-${c.id}"><span><h3>${c.name==='Worth a Look'?c.name:c.many}</h3><small>${{target:'Start here',consider:'Good second choice',long:'Need a big night'}[c.id]}</small></span>${i?'':'<small>Expected</small><small>Season best</small><small>Chance to win</small>'}</div>${l.map(p=>line(p,c)).join('')}`).join('')}
    ${watch.length||over.length?`<div class="share-notes">${watch.length?`<p><b>Set up for a big night:</b> ${watch.map(p=>`${esc(p.name)}${/Regulars Out$/.test(p.watch.why[0]??'')?` (${esc(p.watch.why[0].replace(' Regulars Out',''))} key teammates out)`:''}`).join(', ')}</p>`:''}${over.length?`<p><b>Games leaning high-scoring:</b> ${over.map(g=>esc(code(g.a)+' at '+code(g.h))).join(', ')}</p>`:''}</div>`:''}
    <p class="share-foot">Numbers are points + rebounds + assists. Green players won half of 354 test nights. Chances, not guarantees.${when?` Updated ${esc(when)} ET.`:''}</p></div>`;
}
// How much PRA it takes, for picking the line of a promo bet.
export function numberBox(count){
  const now=winningPra[Math.min(13,count)], shade=v=>tile(v+'%',v,.12+v/100);
  return box('How Much PRA Wins the Slate',`${now?`<p>This slate has <b>${count} games</b>. On slates ${count>12?'this big':'of that size'} the leader averaged <b>${now[1].toFixed(1)} PRA</b>, and half of them landed between ${now[2]} and ${now[3]}. A player with 50 would have led or tied on ${now[5]}% of those nights, and one with 60 on ${now[7]}%.</p>`:'<p>More games mean more players who can go off, so it takes a bigger number.</p>'}
    ${table(['Slate','Average','45','50','55','60'],winningGroups.map(([name,n,avg,,,...p])=>[cell(`${name}<small class="muted">${n} nights</small>`,'left player-cell'),tile(avg.toFixed(1),avg,.35+(avg-53)/14),...p.map(shade)]),{cls:'compact tiles board-teams king-trends king-from'})}
    <p class="tiny">The columns 45 to 60 show how often that PRA would have led or tied.</p>
    <p class="tiny"><b>Picking a line:</b> if any PRA bet on him counts for the promo, the lowest line that meets its minimum odds is the easier bet. He can still win the slate with far more. Check the promo’s rules for minimum odds and alternate lines.</p>
    <p class="tiny"><b>Tested:</b> 1,307 nights since October 2018, checked against final scores. More games meant a higher number in all nine seasons. Since October 2024, slates of 8 to 10 games averaged about 2 lower than before. Single nights vary a lot, from 38 to 95.</p>`,
    'Overtime counts. Nights with only one game are left out, and so are 7 nights whose box scores did not match the final score.');
}
// Which colors the kings came from, by the size of the slate.
export function callsBox(file){
  const live=(file?.nights??[]).filter(n=>n.kings?.length), heads=['Slate',...calls.map(c=>c.name)], word=Object.fromEntries(calls.map(c=>[c.id,c.name])), look={cls:'compact tiles board-teams king-trends king-from'};
  const lines=(count,value)=>[['all','All slates'],...slateSizes].filter(([id])=>count[id].nights).map(([id,name])=>[cell(`${name}<small class="muted">${count[id].nights} ${count[id].nights===1?'night':'nights'}</small>`,'left player-cell'),...calls.map(c=>value(count[id][c.id],count[id].nights))]);
  const share=(t,n)=>tile(pct(t[1]/n),t[1]/n,.15+1.3*t[1]/n), each=t=>t[0]?tile(pct(t[2]/t[0],t[2]/t[0]<.1?1:0),t[2]/t[0],.15+2.5*t[2]/t[0]):'—';
  const last=live.slice(-10).reverse().map(n=>{
    const p=n.players.find(x=>String(x.id)===String(n.kings[0].id)), call=p?.call??'avoid';
    return [esc(n.date),n.games,cell(n.kings.map(k=>esc(k.name)).join('<br>'),'player-cell'),n.pra,`<b class="king-call call-${call}">${word[call]}</b>`,p?pct(p.chance,1):'—'];
  });
  return box('Where the Kings Came From',`<p>How often the winner of the slate had each color, by the number of games that night.</p>
    <h3>Live Record</h3>${live.length?table(heads,lines(countCalls(live),share),look)+`<h3>Last Nights</h3>`+table(['Date','Games','King','PRA','His Color','Final %'],last,{cls:'compact'}):'<p class="subtle">Starts with the slate of December 29. The colors are saved before the first tip and graded once every game is final.</p>'}
    <h3>Tested: Share of Kings</h3>${table(heads,lines(callTest,share),look)}<p class="tiny">354 nights since October 2024, which had no part in setting the colors. An average night had ${(callTest.all.target[0]/354).toFixed(1)} top targets, ${(callTest.all.consider[0]/354).toFixed(1)} players worth a look and ${(callTest.all.long[0]/354).toFixed(1)} long shots. Everyone else was an avoid.</p>
    <h3>Tested: How Often One Player Wins</h3>${table(heads,lines(callTest,each),look)}<p class="tiny">The smallest and largest slates have 53 nights each, so those rows can move a lot. The test used who actually played and had no betting lines, so live results may differ.</p>`,
    'When players tie, they share the win in the share of kings.');
}
// Mirrors ("no regular teammate is out") say the same thing twice, so a player shows the stronger half only.
const chips=(why,most=3)=>[...why].sort((a,b)=>Math.abs(Math.log(b.lift2))-Math.abs(Math.log(a.lift2))).filter(t=>!(t.id==='mate'&&why.some(x=>['star','many','fresh'].includes(x.id)))).slice(0,most).map(t=>badge(t.label.replace(/ \(.*\)$/,''),t.lift2>=1?'g':'r')).join(' ');
const named=new Map(CONDITIONS.map(c=>[c.id,c]));
// Over/under leans (scripts/nba-totals, research/nba-totals). An Over suits points, assists and PRA; an Under suits rebounds (see `ended` below).
const suits=(lean,k)=>(lean==='Over')===(k!=='reb');
const leanChip=(g,k)=>g?.lean?badge('Game leans '+g.lean,suits(g.lean,k)?'g':'r'):'';
const methods=[['score','Team scoring'],['players','Who is playing'],['schedule','Line and schedule']];
export function totalsBox(file,date,k,board){
  const games=Object.values(file?.games??{}).filter(g=>g.date===date).sort((a,b)=>Math.abs(b.size)-Math.abs(a.size)), r=file?.record?.all, say={pra:'PRA',pts:'scoring',reb:'rebound',ast:'assist'}[k];
  if(!games.length)return '';
  const line=g=>{
    const top=board.filter(p=>String(p.game)===String(g.id)).slice(0,2).map(p=>esc(p.name)).join(' and '), agree=methods.filter(([m])=>g.lean&&(g.parts[m]>.2)===(g.lean==='Over')&&Math.abs(g.parts[m])>.2).map(([,l])=>l.toLowerCase());
    const end=g.points==null?'':` · ended ${g.points}`;
    return `<li><span><span><strong>${team(code(g.a))} @ ${team(code(g.h))}</strong> <small class="muted">total ${g.total}${end}</small></span>${g.lean?`<small class="muted">Points that way: ${agree.join(', ')||'all three, slightly'}.${top?` ${suits(g.lean,k)?'Suits a big '+say+' night from ':'Goes against a big '+say+' night from '}${top}.`:''}</small>`:''}</span><span>${g.lean?badge(g.lean+(g.strong?', strong':''),g.lean==='Over'?'g':''):'<small class="muted">No lean</small>'}${g.won==null?'':badge(g.won?'Won':'Lost',g.won?'g':'r')}</span></li>`;
  };
  return box('Over/Under Leans',`<p>Three separate methods judge each total: team scoring, who is playing, and the line with the schedule. We show a lean only when their average is strong.</p>
    <ul class="live-better king-list king-totals">${games.map(line).join('')}</ul>
    <p class="tiny"><b>Tested:</b> on 2,940 games since October 2024 that no method had seen, leans like these went 379-285 (57%). At -110 you need 52.4%. This season alone they were even, 39-39. <b>Live since December 29:</b> ${r&&r.w+r.l?`${r.w}-${r.l}, ${r.units>=0?'+':''}${r.units.toFixed(1)} units at -110`:'no finished leans yet'}. Treat it as a lean, not a proven edge.</p>
    <p class="tiny">A lean does not change anyone’s chance to lead. We tested that too, and it did not help. Use it to choose games and pair bets, and check the total and injuries again before tip.</p>`,
    'Leans use the current total and injury report, and update until tip. A strong lean is in the top tenth of games we tested. The record uses the last lean and total before tip.');
}
// Narrowing the field for the jackpot: tonight's leans (scripts/king-leans, research/king-leans) beside each player's chance to lead.
export function targetsBox(leans,totals,date,board){
  const day=leans?.days?.[date], by=new Map((day?.players??[]).map(p=>[String(p.id),p])), rows=board.filter(p=>by.has(String(p.id))).map(p=>({...p,l:by.get(String(p.id))}));
  if(!rows.length)return '';
  const ten=new Set([...rows].sort((a,b)=>b.proj-a.proj).slice(0,10).map(p=>p.id)), pick=(top,way)=>rows.filter(p=>ten.has(p.id)===top&&p.l.lean===way), high=Math.max(...rows.map(p=>p.chance));
  const show=l=>`<ul class="live-better king-list">${l.map(p=>{const g=totals?.games?.[p.game];return `<li><span><span><strong>${esc(p.name)}</strong> <small class="muted">${esc(p.team)} ${p.home?'vs':'@'} ${esc(p.opp)} · projected ${p.proj.toFixed(1)}</small></span><span class="king-why">${p.l.why.length||!p.l.lean?p.l.why.map(([w,s])=>badge(w,s>0?'g':'r')).join(''):badge('Several Small Signs',p.l.lean>0?'g':'r')}${g?.date===date?leanChip(g,'pra'):''}</span></span><span>${tile(pct(p.chance,1),p.chance,p.chance/high).html}<small class="muted">chance to lead</small></span></li>`;}).join('')}</ul>`;
  const names=l=>l.map(p=>esc(p.name)).join(', '), up=pick(true,1), mid=pick(true,0), down=pick(true,-1), long=pick(false,1).slice(0,6), cross=pick(false,-1), r=leans.record;
  return box('Players to Target Tonight',`<p>Who could win the slate, narrowed down. Four separate searches look at the matchup, the roster, the schedule and the player himself. Start at the top.</p>
    <h3>Favorites Leaning Up</h3>${up.length?show(up):empty('None of tonight’s ten highest projected players leans up right now.')}
    <p class="tiny">Ten highest projected players with a strong lean up. On 345 test nights they led 45 times, when our chances expected 27.</p>
    ${mid.length?`<h3>Favorites With No Clear Lean</h3>${show(mid)}`:''}
    ${down.length?`<h3>Favorites Leaning Down</h3>${show(down)}<p class="tiny">Do not rule these out. They still led about as often as their chance says, just without extra help.</p>`:''}
    ${long.length?`<h3>Long Shots Leaning Up</h3>${show(long)}<p class="tiny">Outside the ten highest projected. They led 18 times when 12 were expected, but each one wins less than 2 times in 100.</p>`:''}
    ${cross.length?`<h3>Cross Off</h3><p>${names(cross)}</p><p class="tiny">Outside the ten highest projected and leaning down. Players like these led 5 times in 1,823 tries.</p>`:''}
    <p class="tiny"><b>Live since December 29:</b> ${leans.nights?`${leans.nights} ${leans.nights===1?'night':'nights'} finished. Favorites leaning up led ${r.up.led} of ${r.up.players}, no clear lean ${r.mid.led} of ${r.mid.players}, leaning down ${r.down.led} of ${r.down.players}. Crossed-off players led ${r.restDown.led} of ${r.restDown.players}.`:'no finished nights yet.'}</p>`,
    'The leans were found on 2018-19 to 2023-24 and tested once on the nights since. They use tonight’s injury report and expected starters, and update until tip. Betting lines, which already count in the chances, know part of this. Only 33 nights could be checked with lines, too few to say how much the leans still add.');
}
function tonightList(rows,totals,k){
  const top=Math.max(...rows.map(r=>r.chance));
  return `<ul class="live-better king-list">${rows.map(r=>`<li><span><span><strong>${esc(r.name)}</strong> <small class="muted">${esc(r.team)} ${r.home?'vs':'@'} ${esc(r.opp)} · projected ${r.proj.toFixed(1)}</small></span><span class="king-why">${leanChip(totals?.games?.[r.game],k)}${chips(r.why)}</span></span><span>${tile(pct(r.chance,1),r.chance,r.chance/top).html}<small class="muted">${pct(r.base,1)} before trends</small></span></li>`).join('')}</ul>`;
}
const odds=new Set(['close','mid','wide','blowout','fav','dog','high','low','top','shootout']);
const gameNote={pra:'Close games did not produce more PRA leaders, and favorites did no better than underdogs. High totals helped a little before 2024, but not reliably since.',
  pts:'None of these was reliable for points once the player’s own projection is counted.',reb:'Low-total games had fewer rebound leaders both times. The spread did not matter.',ast:'High-total games had more assist leaders both times. The spread did not matter.'};
function trendTable(list){
  const color=x=>.5+Math.log(x)/1.4;
  return table(['Trend','Leaders with it','Expected','2018 to 2024','2024 to now','Result'],list.map(t=>[cell(esc(named.get(t.id).label),'left player-cell'),pct(t.share),pct(t.usual),tile(times(t.lift),t.lift,color(t.lift)),tile(times(t.lift2),t.lift2,color(t.lift2)),
    t.ok?badge('Held up','g'):t.once?badge('Did not repeat'):badge('No effect')]),{cls:'compact tiles board-teams king-trends'});
}
// How the games ended: [when he led the slate, for all top-ten projected players]. `split`: how often the game went over when a top-ten player finished 20%+
// above his projection, near it, or 20%+ below (research/king-context/after.py).
const ended={pra:{over:[0.663,0.502],cover:[0.573,0.499],won:[0.701,0.582],close:[0.332,0.259],big:[0.19,0.316],split:[0.643,0.488,0.401]},
  pts:{over:[0.68,0.505],cover:[0.576,0.496],won:[0.67,0.574],close:[0.326,0.256],big:[0.202,0.318],split:[0.634,0.497,0.401]},
  reb:{over:[0.459,0.507],cover:[0.566,0.498],won:[0.611,0.543],close:[0.307,0.257],big:[0.245,0.318],split:[0.451,0.505,0.551]},
  ast:{over:[0.637,0.504],cover:[0.633,0.501],won:[0.668,0.549],close:[0.283,0.258],big:[0.275,0.317],split:[0.598,0.505,0.424]}};
const endings=[['over','Game went over the total'],['cover','His team covered'],['won','His team won'],['close','Decided by 5 or less'],['big','Decided by 15 or more']];
const pairNote={pra:'A big PRA night and the Over go together. So do a quiet night and the Under.',pts:'A big scoring night and the Over go together. So do a quiet night and the Under.',
  reb:'Rebounds work the other way: more missed shots mean more rebounds and fewer points. A big rebound night leans to the Under.',ast:'A big assist night goes with the Over and with his team covering: assists need made shots.'};
function pairs(k,label){
  const e=ended[k], say=label==='PRA'?'PRA':label.toLowerCase(), color=x=>.5+(x-.5)*2.5;
  return box('What Goes With a Big Night',`<p>${pairNote[k]} This is for pairing bets. It does not say who will lead, because nobody knows before tip how the game will go.</p>
    ${table(['His night, against our projection','Game went over'],[['20% or more above',0],['Close to it',1],['20% or more below',2]].map(([l,i])=>[cell(l,'left player-cell'),tile(pct(e.split[i]),e.split[i],color(e.split[i]))]),{cls:'compact tiles board-teams king-trends'})}
    <h3>Games of the Slate Leader</h3>${table(['How the game ended','When he led in '+say,'Usual for top players'],endings.map(([m,l])=>[cell(l,'left'),pct(e[m][0]),pct(e[m][1])]),{cls:'compact'})}
    <p class="tiny">Same-game parlay prices usually count this already, so a pair is only worth it when the price is better than the two chances together. It also means these bets lose together.</p>
    <details class="live-more"><summary>Tested for picking the leader, but no help</summary><p class="tiny">We tried tonight’s over/under leans, team over/under and spread trends from the Trends page, 54 mixes of spread, total and defense against his position, and each player’s own record in games like tonight’s. None made the leader easier to pick on later nights, on any of the four boards, so they do not change the chances above.</p></details>`,
    'Top players are the ten highest projected on each night, since 2018-19. Overtime counts, which helps both the player and the Over.');
}
const weekday=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function kingTrends(input){
  S.f.kingBoard??='PRA';
  const label=boards[keyOf[S.f?.kingBoard]]?S.f.kingBoard:'PRA', k=keyOf[label], b=tested.boards[k], say=label==='PRA'?'PRA':label.toLowerCase();
  const slate=input.games.length?kingTonight(input):{rows:[]}, board=kingBoard(slate,k,b), extra=sneaky(board), near=board.filter(r=>r.place>5&&r.chance>=.01&&r.chance>r.base).slice(0,3), lined=board[0]?.lined;
  const out=Object.entries(slate.out??{}).map(([t,l])=>`${esc(t)}: ${l.map(p=>esc(p.name)+(p.fresh?' (new)':'')).join(', ')}`);
  const good=b.trends.filter(t=>t.ok&&!odds.has(t.id)).sort((x,y)=>Math.abs(Math.log(y.lift2*y.lift))-Math.abs(Math.log(x.lift2*x.lift))), game=b.trends.filter(t=>odds.has(t.id)), rest=b.trends.filter(t=>!t.ok&&!odds.has(t.id)&&t.share>0), l=b.later, each=x=>(100*x/l.sneaky).toFixed(1);
  const better=l.led>l.expected*1.25;
  return reviewBox(input.review)+numberBox(input.games.length)+highsBox(input.leans,input.date,input.rows)+targetsBox(input.leans,input.totals,input.date,k==='pra'?board:kingBoard(slate,'pra',tested.boards.pra))+callsBox(input.calls)+
  box('Who Leads the Slate: Trends',`<div class="tools">${toggles(Object.values(boards),'kingBoard')}</div>
    <p>We checked ${tested.nights.toLocaleString('en-US')} nights since 2018, every day of the week. Our top pick led ${label==='PRA'?'in PRA':'in '+say} on <b>${pct(b.rank.first)}</b> of them. The leader came from outside our top five on <b>${pct(b.rank.fifteen+b.rank.rest)}</b>.</p>`+
    (board.length?`<h3>Tonight’s best chances</h3>${tonightList(board.slice(0,8),input.totals,k)}<p class="tiny">${lined?'Betting lines are out and count for most of this. They already know who is injured, so the trends count half.':'Betting lines are not out yet, so the trends count in full. This changes when lines and injury news arrive.'}${input.games.length<3?' The trends were tested on nights with three or more games, so read tonight with care.':''}</p>
    <h3>Sneaky picks</h3>${extra.length?tonightList(extra.slice(0,6),input.totals,k):near.length?'<p>Nobody clears the bar right now. The closest:</p>'+tonightList(near,input.totals,k):empty('Nobody outside the top five stands out right now.')}
    <p class="tiny">Players outside our top five whose chance the trends raise by a quarter or more. ${better?`On ${l.nights} later nights, players like these led ${each(l.led)} times per 100, against ${each(l.expected)} expected without the trends.`:`On ${l.nights} later nights, players like these led ${each(l.led)} times per 100, about the ${each(l.expected)} expected without the trends, so this list has not proven itself for ${say}.`} Each one still loses far more often than he wins, and this is not proven against any sportsbook’s price.</p>
    ${out.length?`<details class="live-more"><summary>Regulars counted as out: ${Object.values(slate.out).flat().length}</summary><p class="subtle">${out.join('<br>')}</p></details>`:''}`:empty('No slate to rank for this day.')),
    'Chance is how often he has the most of everyone playing. Before trends is the same from his projection alone. Green labels have gone with more leaders than expected, red ones with fewer.')+
  totalsBox(input.totals,input.date,k,board)+
  box(`What ${label==='PRA'?'PRA':label} Leaders Had in Common`,`<p>“Expected” is how often leaders would have it just because good players do. A trend matters when leaders have it more often than that. 1.50x means one and a half times as many leaders as expected.</p>${trendTable(good)}
    <h3>Spread and total</h3>${trendTable(game)}<p class="tiny">${gameNote[k]}</p>
    <details class="live-more"><summary>Tested, but no reliable effect: ${rest.length}</summary>${trendTable(rest)}</details>
    <h3>Day of the week</h3>${table(['Day','Nights',label==='PRA'?'Average winning PRA':'Average winning number','Top pick won','Leader outside top five'],b.days.map((d,i)=>[cell(weekday[i],'left'),d.n,d.best.toFixed(1),pct(d.win),pct(d.out)]),{cls:'compact'})}
    <p class="tiny">Most of this is the number of games. Wednesdays and Fridays average more than nine, so more players can win. Tuesdays average six.</p>`,
    `Found on ${tested.older} nights from 2018-19 to 2023-24, then checked on ${tested.newer} nights since. “Held up” means the same direction both times and stronger than luck both times, after allowing for how many trends we tried. Injuries use who actually sat out.`)+pairs(k,label);
}
