// The Prop Leans page: a heat map of tonight's players by stat, the strongest leans, the likeliest legs, and the running record.
import {ticket} from './bet-slip.mjs';
import {current as S,action,badge,box,btn,dateLabel,empty,esc,headshot,info,logo,person,search,select,slate,table,tile,toggles,tools} from './ui.mjs';
import {makerBox} from './nba-parlay-maker.mjs';
import {chanceOver,gameOf,leanBet,leanDay,leanStats,leanWord,mainLine,pct,read,signedPct,whyTags} from './nba-prop-leans.mjs';

const shade={2:1,1:.72,'-1':.25,'-2':0}, keys=Object.keys(leanStats), listed=['pts','reb','ast','tpm','stl','blk','pra'];
// How each stat did on the 367 nights since October 2024 that had no part in finding the leans: share over the middle line.
export const tested={pts:[74,65,54,42,35],reb:[64,60,51,40,35],ast:[68,60,49,41,32],tpm:[62,56,50,42,35],stl:[65,62,54,45,41],blk:[null,55,49,40,null],pra:[74,67,53,39,29],pr:[74,66,53,41,32],pa:[75,67,53,41,32],ra:[70,62,51,38,31]};
const strength=(k,x,cuts)=>Math.abs(x.boost)/(cuts?.[k]?.[1]??1.5*(cuts?.[k]?.[0]??.2));
// The strongest leans, one a player and two a team, on props Fanatics has a line for, where GOING's own chance at that line is better than even.
// Without the board, the middle line of his projection stands in.
export function topLeans({day,file,board,up,n=6}){
  const all=day.players.flatMap(p=>listed.filter(k=>p.s[k]).map(k=>({p,k,...read(p.s[k])}))).filter(x=>x.lean&&(x.lean>0)===up).map(x=>({...x,main:mainLine(board,x.p.name,x.k),size:strength(x.k,x,file.cuts)})).map(x=>{const line=x.main?.line??x.line, over=chanceOver(file,x.k,x.mean,line);return {...x,line,chance:up?over:1-over};});
  const seen=new Set(), teams={}, out=[];
  for(const x of all.filter(x=>x.chance>.5&&(x.main||!board?.props?.length)).sort((a,b)=>b.size-a.size)){
    if(seen.has(x.p.id)||(teams[x.p.team]??0)>=2)continue;
    seen.add(x.p.id);teams[x.p.team]=(teams[x.p.team]??0)+1;out.push(x);if(out.length===n)break;
  }
  return out;
}
const versus=(p,games)=>{const g=gameOf(p,games);return `${logo(p.team)} ${esc(p.team)} ${g?.a===p.team?'at':'vs'} ${esc(p.opp)}`;};
const expected=x=>x.mean.toFixed(1);
function leanList(l,games){
  return l.length?`<ul class="lean-list">${l.map(x=>{const side=x.lean>0?'Over':'Under', line=x.line;
    return `<li class="${x.lean>0?'up':'down'}"><button type="button" class="lean-open" ${action('leanOpen',x.p.id+':'+x.k)}><strong>${esc(x.p.name)}</strong><small>${versus(x.p,games)}</small></button>
      <span class="lean-what"><b>${side} ${line} ${esc(leanStats[x.k][0])}</b><small>expected ${expected(x)} · ${pct(x.chance)}</small></span><span class="lean-why">${whyTags(x)}</span><span class="lean-bet">${leanBet(x.p,x.k,games,{side,line})}${btn('Alternates','leanOpen',x.p.id+':'+x.k,'outline')}</span></li>`;}).join('')}</ul>`:empty('Nothing stands out this way right now.');
}
export function heatRows(day,{stat='All',game='All games',find='',only=false}={}){
  const want=find.trim().toLowerCase();
  return day.players.map(p=>({p,x:Object.fromEntries(keys.filter(k=>p.s[k]).map(k=>[k,read(p.s[k])]))})).filter(({p,x})=>(game==='All games'||p.game===game)&&(!want||p.name.toLowerCase().includes(want))&&(!only||Object.values(x).some(v=>v.lean)));
}
function heatMap(day,faces,games){
  const f=S.f, rows=heatRows(day,{game:f.leanGame,find:f.search||'',only:f.leanOnly==='Leans Only'});
  const body=rows.map(({p,x},i)=>[i+1,person({name:p.name,img:faces.get(p.id)?.img,team:p.team,pos:'vs '+p.opp}),...keys.map(k=>{const v=x[k];if(!v)return '—';
    const inside=`<b>${expected(v)}</b><small>${v.lean?signedPct(v.boost):'·'}</small>`, cell=v.lean?tile(inside,v.mean,shade[v.lean]).html:`<span class="tile quiet">${inside}</span>`;
    return {html:`<button type="button" class="lean-tile" aria-label="${esc(p.name+', '+leanStats[k][0]+', expected '+expected(v)+(v.lean?', leans '+leanWord[v.lean]:''))}" ${action('leanOpen',p.id+':'+k)}>${cell}</button>`,value:v.lean?v.boost*1000:0};})]);
  return tools(select('Game','leanGame',['All games',...games.map(g=>[String(g.id),g.a+' @ '+g.h])])+toggles(['All Players','Leans Only'],'leanOnly')+search())+
    `<p class="lean-key"><span class="tile" style="background:rgb(176,227,184)">Strong Over</span><span class="tile" style="background:rgb(213,229,184)">Over</span><span class="tile quiet">No lean</span><span class="tile" style="background:rgb(227,202,182)">Under</span><span class="tile" style="background:rgb(227,178,182)">Strong Under</span></p>`+
    table(['#','Player',...keys.map(k=>leanStats[k][1])],body,{cls:'compact tiles lean-map',sort:'nba-prop-leans',limit:30,empty:'No players match.'});
}
const share=(h,n)=>n?pct(h/n):'—';
function likeliest(day,file,games){
  const by=new Map(day.players.map(p=>[p.id,p])), legs=(day.safe??[]).filter(l=>by.has(l[0])).map(([id,k,line,chance,game])=>({p:by.get(id),k,n:line+.5,chance,game}));
  if(!legs.length)return '';
  const apart=[...new Map([...legs].reverse().map(l=>[l.game,l])).values()].sort((a,b)=>b.chance-a.chance), r=file.legs;
  const slip=l=>({sport:'nba',player:l.p.name,market:leanStats[l.k][0],side:'Over',milestone:l.n,tip:gameOf(l.p,games)?.iso,day:S.day,label:`${l.p.name} ${l.n}+ ${leanStats[l.k][0]}`});
  const made=[3,5].filter(n=>apart.length>=n).map(n=>{const t=apart.slice(0,n);return `<div class="lean-ticket"><h3>${n} Legs, ${n} Games</h3><p>${t.map(l=>esc(`${l.p.name} ${l.n}+ ${leanStats[l.k][0]}`)).join(' · ')}</p><p><b>${pct(t.reduce((v,l)=>v*l.chance,1))}</b> to hit all ${n}</p>${ticket(t.map(slip),{name:'parlay'})}</div>`;}).join('');
  return box('Likeliest Legs Tonight',`<p>Players leaning Over, at the highest rung with at least a 75% chance. Best for filling out a parlay.</p><ul class="lean-list short">${legs.map(l=>`<li class="up"><button type="button" class="lean-open" ${action('leanOpen',l.p.id+':'+l.k)}><strong>${esc(l.p.name)}</strong><small>${versus(l.p,games)}</small></button>
      <span class="lean-what"><b>${l.n}+ ${esc(leanStats[l.k][0])}</b><small>${pct(l.chance)} chance</small></span><span class="lean-bet">${leanBet(l.p,l.k,games,{side:'Over',milestone:l.n})}</span></li>`).join('')}</ul>
    <div class="lean-tickets">${made}</div>
    <p class="tiny"><b>Tested:</b> on 367 nights since October 2024, legs picked this way hit 90%, the same as they were said to. Three from different games all hit on 79% of nights, five on 64%. Books price legs like these low, so a high chance does not mean a profit.</p>
    <p class="tiny"><b>Live since ${esc(dateLabel(file.since))}:</b> ${r?.ten?.[0]?`${r.ten[1]} of ${r.ten[0]} legs hit (${share(r.ten[1],r.ten[0])}), ${pct(r.ten[2]/r.ten[0])} expected. ${Object.entries(r.tickets).map(([n,[t,h]])=>`${n}-leg tickets ${h} of ${t}`).join(', ')}.`:'no finished nights yet.'}</p>`);
}
// What goes with an Over or an Under game (research/stat-leans/RESULTS.md), and tonight's games that lean one way.
function totalsPart(day,totals,games,file){
  const on=games.map(g=>({g,t:totals?.games?.[g.id]})).filter(x=>x.t?.lean&&x.t.date===S.day);
  const fits=(g,over)=>day.players.filter(p=>p.game===String(g.id)).flatMap(p=>(over?['pts','ast','tpm']:['pts','ast','tpm','reb','stl','blk']).filter(k=>p.s[k]).map(k=>({p,k,...read(p.s[k])}))).filter(x=>x.lean&&(over||['reb','stl','blk'].includes(x.k)?x.lean>0:x.lean<0)).sort((a,b)=>strength(b.k,b,file.cuts)-strength(a.k,a,file.cuts)).filter((x,i,l)=>l.findIndex(y=>y.p.id===x.p.id)===i).slice(0,3);
  const row=(name,a,b)=>[name,...[a,b].map(v=>tile((v>0?'+':'−')+Math.abs(v)+'%',v,.5+v/16))];
  return box('Over/Under and Props',(on.length?`<ul class="lean-list short">${on.map(({g,t})=>{const over=t.lean==='Over', l=fits(g,over);return `<li class="${over?'up':'down'}"><span class="lean-game"><strong>${esc(g.a)} at ${esc(g.h)}</strong><small>Leans ${esc(t.lean)} ${esc(g.odds?.total??'')}</small></span><span class="lean-pairs">${l.length?l.map(x=>btn(`${esc(x.p.name)} ${x.lean>0?'Over':'Under'} ${leanStats[x.k][0]}`,'leanOpen',x.p.id+':'+x.k,'outline')).join(''):'<small>No player lean fits it.</small>'}</span></li>`;}).join('')}</ul>`:empty('No game leans Over or Under right now.'))+
    `<h3 class="lean-gap">What Players Did in Over and Under Games</h3>`+table(['Stat','Over Games','Under Games'],[row('Points',6,-6),row('Assists',6,-6),row('Threes',8,-8),row('Rebounds',-3,3),row('Steals',-1,1),row('Blocks',-3.5,3.5),row('PRA',4,-4)],{cls:'compact tiles board-teams'})+
    `<p class="tiny">Against each player’s projection, once the game was over. If you like an Over, pair it with points, assists and threes. If you like an Under, rebounds hold up best. Before the game, GOING’s over/under lean was too weak to move a player’s number, so it is shown beside the leans and not counted in them.</p>`);
}
const pairs=()=>box('What Goes Together',`<table class="lean-steps wrap"><thead><tr><th>Two Legs</th><th>Hit Together</th></tr></thead><tbody>
  ${[['Same player: Over points and Over threes','12% more often'],['Same player: Over points and Over rebounds','5% more often'],['Same player: Over points and Over assists','3% more often'],['Same player: one Over, one Under','2% to 7% less often'],['Teammates: Over assists for the passer, Over points for the scorer','2% more often'],['Different games','No change']].map(([a,b])=>`<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</tbody></table>`,
  'Compared with two legs that have nothing to do with each other. From 2018-19 to 2023-24.');
export function recordTable(file){
  const live=file.record??{}, side=(k,l)=>[1,2].reduce((s,n)=>{const c=live[k]?.[String(l*n)]??[0,0];return [s[0]+c[0],s[1]+c[1]];},[0,0]);
  const cellOf=v=>v==null?'—':tile(v+'%',v,.5+(v-50)/50);
  return box('Did the Leans Work',table(['Stat','Strong Over','Over','No Lean','Under','Strong Under'],keys.map(k=>[k==='pra'?'PRA':leanStats[k][0],...tested[k].map(cellOf)]),{cls:'compact tiles board-teams lean-tested'})+
    '<p class="tiny">How often the player went over the middle line of his projection, on 367 nights since October 2024 that had no part in finding the leans. Green is an Over, red an Under. This is against a projection, not a sportsbook line. Books already know much of this, so their lines sit closer to even.</p>'+
    `<h3>Live Since ${esc(dateLabel(file.since))}</h3>`+(file.nights?table(['Stat','Over Leans','Hit','Under Leans','Hit'],keys.map(k=>{const u=side(k,1), d=side(k,-1);return [k==='pra'?'PRA':leanStats[k][0],u[0],share(u[1],u[0]),d[0],share(d[1],d[0])];}),{cls:'compact'}):empty('The first night has not finished yet.')));
}
const finished=(x)=>x.strong?.length?box('Strong Leans That Night',table(['Player','Lean','Line','Result',''],x.strong.map(([name,team,k,l,line,got])=>[`${esc(name)} <small>${esc(team)}</small>`,leanWord[l].replace('Strong ','')+' '+leanStats[k][0],line,got,badge((l>0)===(got>line)?'Hit':'Miss',(l>0)===(got>line)?'g':'r')]),{cls:'compact'})):empty('No leans were saved for this day.');
// The picture for friends: a phone-width sheet, out of view on the page.
export function leanSheet(up,down,faces,games,when){
  if(!up.length&&!down.length)return '';
  const line=x=>{const img=faces.get(x.p.id)?.img, l=x.line;return `<div class="share-row lean call-${x.lean>0?'target':'avoid'}">${img&&/^https:\/\//.test(img)?`<img class="head" src="${esc(headshot(img))}" alt="">`:'<i></i>'}<span class="share-who"><strong>${esc(x.p.name)}</strong><small>${versus(x.p,games)}</small><em>${x.why.slice(0,2).map(w=>`<b class="${x.lean>0?'good':'bad'}">${esc(w)}</b>`).join('')}</em></span><span class="share-bet"><b>${x.lean>0?'Over':'Under'} ${l}</b><small>${esc(leanStats[x.k][0])}</small></span>${tile(expected(x),0,shade[x.lean]).html}</div>`;};
  const group=(name,note,l,c)=>l.length?`<div class="share-group lean call-${c}"><span><h3>${name}</h3><small>${note}</small></span><small>Expected</small></div>${l.slice(0,5).map(line).join('')}`:'';
  return `<div class="share-sheet" hidden><div class="share-top"><span><b class="share-name">Prop Leans</b><small>${esc(dateLabel(S.day,true))} · ${games.length} ${games.length===1?'game':'games'}</small></span><small>goingplaybook.com</small></div>
    <p class="share-ask">Which players should land <b>above or below</b> their usual numbers tonight?</p>${group('Leaning Over','Set up for more',up,'target')}${group('Leaning Under','Set up for less',down,'avoid')}
    <p class="share-foot">Leans, not guarantees. They do not look at the price.${when?` Updated ${esc(when)} ET.`:''}</p></div>`;
}
export function propLeansPage({file,board,totals,players=[],games=[]}){
  const day=leanDay(file,S.day), saved=file?.days?.[S.day], faces=new Map(players.map(p=>[String(p.id),p]));
  const when=day?.at?new Date(day.at).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}):'';
  const up=day?topLeans({day,file,board,up:true}):[], down=day?topLeans({day,file,board,up:false}):[];
  return `<h1>Prop Leans ${info('Each number is what GOING expects from the player tonight. It starts from his minutes and his rate per minute, then moves for who is out or back, the matchup, his role and minutes pattern, rest and the betting lines of the game. Green leans Over, red leans Under, and a stronger color is a stronger lean. Four separate searches of older seasons agreed on the rules, and nights they had never seen confirmed them.')}</h1>`+
    tools(day?btn('Save image','export','Prop Leans','primary'):'')+slate({navOnly:true})+
    (day?`<p class="subtle">Which players should land above or below their usual numbers tonight, and why. Tap any number for the reason, alternate lines and bet buttons.${when?` Updated ${esc(when)} ET; it follows the injury news until tip.`:''}</p>`+
      box('Top Leans Tonight',`<div class="lean-two"><div><h3>Leaning Over</h3>${leanList(up,games)}</div><div><h3>Leaning Under</h3>${leanList(down,games)}</div></div>`,'The strongest leans on props Fanatics has a line for, where GOING gives the bet a better than even chance (the % shown). It does not count the price. One a player, two a team at most each way.')+
      box('Every Player',heatMap(day,faces,games),'The big number is what GOING expects. The small one is how far the leans moved it. Tap a column name to sort by it.')+likeliest(day,file,games)+makerBox({file,board,games,date:S.day})+totalsPart(day,totals,games,file)+leanSheet(up,down,faces,games,when):
      saved?.tally?finished(saved):empty(file?'No leans for this day. They come out once the games have a spread and a total.':'The leans could not load. Try again in a moment.'))+
    pairs()+(file?recordTable(file):'');
}
