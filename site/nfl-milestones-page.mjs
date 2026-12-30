// GOING LONG Incentives & Milestones: who still needs what for a contract bonus, a record or a round number, his chance to get there this
// week, and the bet at Fanatics or DraftKings that would mean he did. Data: scripts/nfl-milestones.mjs.
import {bet} from './bet-slip.mjs';
import {badge,box,current as S,dataURL,empty,esc,get,logo,metric,select,toggles,tools} from './ui.mjs';

export async function loadMilestones(){
  const d=await get(dataURL('nfl-milestones.json'));
  if(!Array.isArray(d?.players))throw new Error('Milestones unavailable');
  return d;
}
const WORDS={passY:['passing yard','passing yards'],passTD:['passing TD','passing TDs'],rushY:['rushing yard','rushing yards'],rushTD:['rushing TD','rushing TDs'],rec:['catch','catches'],recY:['receiving yard','receiving yards'],
  recTD:['receiving TD','receiving TDs'],scrimY:['scrimmage yard','scrimmage yards'],td:['rushing or receiving TD','rushing or receiving TDs'],sack:['sack','sacks'],int:['interception','interceptions'],tkl:['tackle','tackles']};
const DEFENSE=new Set(['sack','int','tkl']), KINDS={Bonuses:'bonus',Records:'record',Season:'season',Career:'career'};
const words=(stat,n)=>WORDS[stat][n<=1?0:1], count=n=>Number(n).toLocaleString('en-US');
export const money=x=>x>=1e6?'$'+(x/1e6).toLocaleString('en-US',{maximumFractionDigits:2})+'M':'$'+Math.round(x/1e3)+'K';
// This week's chance: Kalshi's price at the exact number. Without one, how often he has done it in a game this season (six games or more).
export const rate=n=>n.need<=0?null:n.chance??(n.gp>=6?n.did/n.gp:null);
const goal=n=>n.kind==='bonus'?`<b class="ms-money">${money(n.pays)}</b> ${n.raise?'raise':'bonus'} at ${count(n.target)}${n.also?` <small>${esc(n.also)}</small>`:''}`:
  n.kind==='record'?`<b class="ms-mark">${esc(n.label)}</b> at ${count(n.target)}`:`${count(n.target)} ${n.kind==='season'?'this season':'in his career'}`;
const tone=p=>p>=.6?'g':p>=.4?'':'r';
const chance=n=>{
  const p=rate(n);if(p==null)return '<span class="ms-chance"><small>No price yet</small></span>';
  return `<span class="ms-chance ${tone(p)}"><b>${n.chance!=null?Math.round(100*p)+'%':n.did+' of '+n.gp}</b><small>${n.chance!=null?'this week':'games this season'}</small></span>`;
};
const slip=(p,n)=>!n.bet||!p.game||out(p)?'':`<span class="ms-bet"><small>${esc(n.bet.market==='Anytime TD'?'Anytime TD':n.bet.market==='2+ TDs'?'2+ TDs':`${n.bet.line+.5}+ ${n.bet.market.toLowerCase()}`)}</small> ${
  bet({sport:'nfl',player:p.name,market:n.bet.market,side:'Over',line:n.bet.line,tip:p.game.iso,game:p.game.a+'@'+p.game.h})}</span>`;
const out=p=>/^(out|injured reserve|doubtful|suspen)/i.test(p.status??''), doubt=p=>p.status&&!/^active$/i.test(p.status)?badge(p.status,'r'):'';
const face=p=>`<h3 class="ms-name">${logo(p.team,'nfl')} ${esc(p.name)} <small>${esc(p.pos)}</small> ${doubt(p)}</h3>`;
const need=(p,n)=>n.need<=0?`<li class="done"><span class="ms-need"><b>Reached</b> ${count(n.have)} ${words(n.stat,n.have)}</span><span class="ms-goal">${goal(n)}</span></li>`:
  `<li><span class="ms-need">Needs <b>${count(n.need)}</b> ${words(n.stat,n.need)}</span>${chance(n)}<span class="ms-goal">${goal(n)}</span>${slip(p,n)}</li>`;
const order={bonus:0,record:1,season:2,career:3};
// Needs worth a look now: a bonus or a mark he has a real but not certain chance at this week, with a bet that matches. Bonuses first, then the likelier ones.
export const worth=(players,most=8)=>players.filter(p=>p.game&&!out(p)).flatMap(p=>{
  const l=p.needs.filter(n=>n.bet&&rate(n)>=.45&&rate(n)<=.9).sort((a,b)=>order[a.kind]-order[b.kind]||rate(b)-rate(a));return l.length?[{p,n:l[0]}]:[];
}).sort((a,b)=>(a.n.kind!=='bonus')-(b.n.kind!=='bonus')||rate(b.n)-rate(a.n)).slice(0,most);
const when=g=>{const d=new Date(g.iso);return new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(d)+' ET';};

export function milestonesPage(d,now=Date.now()){
  const kind=S.f.msKind||'Bonuses', side=S.f.msSide||'Both', weeks=[...new Set(d.players.map(p=>p.game?.week).filter(Boolean))].sort((a,b)=>a-b);
  const games=[...new Map(d.players.filter(p=>p.game).map(p=>[p.game.id,p.game])).values()], options=['All games',...games.map(g=>g.a+' @ '+g.h)], game=options.includes(S.f.msGame)?S.f.msGame:'All games';
  const show=d.players.map(p=>({...p,needs:p.needs.filter(n=>(kind==='All'||n.kind===KINDS[kind])&&(side==='Both'||(side==='Defense')===DEFENSE.has(n.stat))).sort((a,b)=>order[a.kind]-order[b.kind]||a.need-b.need)}))
    .filter(p=>p.needs.length&&(game==='All games'||p.game&&p.game.a+' @ '+p.game.h===game)).sort((a,b)=>order[a.needs[0].kind]-order[b.needs[0].kind]);
  const by=new Map();for(const p of show){const k=p.game?.id??'done';(by.get(k)??by.set(k,[]).get(k)).push(p);}
  const list=[...by].sort(([,a],[,b])=>(a[0].game?.iso??'9').localeCompare(b[0].game?.iso??'9'));
  const paid=d.players.flatMap(p=>p.needs.filter(n=>n.kind==='bonus'&&n.need>0)), top=worth(show.filter(p=>!p.game||Date.parse(p.game.iso)>now));
  const cards=list=>`<div class="ms-cards">${list.join('')}</div>`;
  return `<h1>Incentives & Milestones</h1><p class="subtle">What each player still needs for a contract bonus, a record or a round number, and his chance to get there this week.</p>`+
    tools(toggles([...Object.keys(KINDS),'All'],'msKind')+toggles(['Both','Offense','Defense'],'msSide')+select('Game','msGame',options))+
    (top.length?box('Worth a Look This Week',cards(top.map(({p,n})=>`<article class="ms-card">${face(p)}<p class="tiny">${esc(p.game.a)} @ ${esc(p.game.h)} · ${esc(when(p.game))}</p><ul>${need(p,n)}</ul></article>`))+
      '<p class="tiny">Bonuses first, then the likelier marks. The bet shown gets him there: books post yards in steps, so it can ask for a few more than he needs.</p>','A 45% to 90% chance this week, with a bet that matches. Players ruled out are left off.'):'')+
    box('Does Needing It Help?',`<div class="grid three">${metric('Round Numbers','+3 per 100','more often than expected')}${metric('10-Sack Seasons','+10 per 100','the strongest case')}${metric('10-TD Seasons','No help','if anything, less often')}</div>
      <p>A little. In the last two weeks of 27 seasons, players who needed a round number got it 47% of the time, when similar players needing an ordinary number got it 44%. It is a reason to like a bet you already like. It has not been tested against the odds, and books know these numbers too.</p>
      <p class="tiny">1,325 chances at a round number, 1999 to 2025. Contract bonuses could not be tested, because past terms are not on record. Watch for teams resting starters.</p>`)+
    (list.length?list.map(([id,players])=>{const g=players[0].game;
      return box(g?`${logo(g.a,'nfl')} ${esc(g.a)} @ ${esc(g.h)} ${logo(g.h,'nfl')}`:'Season Over',(g?`<p class="tiny">Week ${g.week} · ${esc(when(g))}</p>`:'')+cards(players.map(p=>`<article class="ms-card">${face(p)}<ul>${p.needs.map(n=>need(p,n)).join('')}</ul></article>`)));}).join(''):empty('Nobody matches these filters.'))+
    box('About These Numbers',`<ul><li><b>Totals</b> run through Week ${d.through} and update the morning after each game. ${weeks.length?'Every player has '+(18-d.through===1?'one game':18-d.through+' games')+' left, unless his team rests him.':''}</li>
      <li><b>This week</b> is Kalshi’s chance of exactly the number he needs. Where Kalshi has no price, you see how many games this season he reached it in.</li>
      <li><b>Bonuses</b> (${paid.length} still open) come from public contract reports as of December 29. The totals were checked against official stats; the contract terms were not. A raise adds to a future salary.</li>
      <li><b>Playoff bonuses:</b> ${d.teams.map(t=>`${esc(t.name)} gets ${money(t.pays)} if ${esc(t.team==='LA'?'the Rams':t.team==='MIN'?'the Vikings':t.team)} make the playoffs`).join('; ')}.</li></ul>`);
}
