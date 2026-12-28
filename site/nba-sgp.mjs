// GOING UP Same-Game Pricer: fair prices for any line and for same-game combinations, from the Kalshi ladders.
// The math lives in fair-ladder.mjs; this module builds the ladders from the live price board and draws the page.
import {bet,bookMark,ticket as slipTicket} from './bet-slip.mjs';
import {current as S,esc,local,keep,toast,dateLabel,box,slate} from './ui.mjs';
import {implied} from './math.mjs';
import {ladderPoints,legOutcomeChances,ladderMedian,fairAmerican,jointChance,correlation,relation} from './fair-ladder.mjs';

export const sgpStats=['Points','Threes','Rebounds','Assists'];
const nameKey=name=>String(name||'').normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
const oddsText=price=>price==null?'—':Number(price)>0?'+'+Number(price):String(Number(price));
const percent=(p,digits=1)=>p==null?'—':(p*100).toFixed(digits)+'%';
const signedPercent=x=>x==null?'—':(x>0?'+':'')+(x*100).toFixed(1)+'%';
const storageKey=()=>'nba-sgp:'+S.day;
const legSet=list=>JSON.stringify(list.map(l=>JSON.stringify([l.key,l.side,l.line])).sort());
const fairLeg=p=>p&&p.win/(p.win+p.loss);
const netEv=(p,price)=>p&&implied(price)?p.win/implied(price)+p.push-1:null;

// Ladders and DraftKings prices for one slate, keyed by game, player and stat.
export function priceDesk(board,games,roster){
  const people=new Map(roster.map(p=>[nameKey(p.name),p]));
  const byGame=new Map(games.map(g=>[g.a+'|'+g.h,g]));
  const ladders=new Map(), books=new Map();
  const keyFor=q=>{
    const game=byGame.get(q.a+'|'+q.h), person=people.get(nameKey(q.player));
    if(!game||!sgpStats.includes(q.market))return null;
    const team=person?.team??q.team??null;
    if(team&&team!==game.a&&team!==game.h)return null;
    return {key:[game.id,nameKey(q.player),q.market].join('|'),game,name:person?.name??q.player,team,img:person?.img,stat:q.market};
  };
  const kalshi=[...board?.exchangeAlternates??[],...(board?.comparisonQuotes??[])].filter(q=>q?.provider==='Kalshi');
  for(const q of kalshi){
    const id=keyFor(q);if(!id)continue;
    const entry=ladders.get(id.key)??{...id,quotes:[]};
    entry.quotes.push(q);ladders.set(id.key,entry);
  }
  for(const entry of ladders.values()){
    entry.points=ladderPoints(entry.quotes);
    entry.median=ladderMedian(entry.points);
  }
  const draftKings=[...board?.quotes??[],...board?.alternates??[]].filter(q=>q?.provider==='DraftKings');
  for(const q of draftKings){
    const id=keyFor(q);if(!id)continue;
    const list=books.get(id.key)??[];
    list.push(q);books.set(id.key,list);
  }
  for(const [key,entry] of [...ladders])if(entry.points.length<2)ladders.delete(key);
  return {ladders,books};
}

export function draftKingsPrice(desk,key,line,side){
  const quotes=desk.books.get(key)??[];
  const match=quotes.find(q=>Number(q.line)===Number(line)&&(side==='Over'?q.over!=null:q.under!=null));
  return match?{price:Number(side==='Over'?match.over:match.under),milestone:match.milestone??null}:null;
}

// Fair chance for each saved leg, the chance they all hit, and the same chance if the legs were unrelated.
export function priceTicket(desk,legs,table){
  const priced=legs.map(leg=>{
    const ladder=desk.ladders.get(leg.key);
    const outcome=ladder?legOutcomeChances(ladder.points,Number(leg.line),leg.side):null;
    const book=draftKingsPrice(desk,leg.key,leg.line,leg.side);
    return {...leg,player:leg.key.split('|')[1],game:leg.key.split('|')[0],chance:outcome?.win??null,outcome,book,
      bookEdge:book?netEv(outcome,book.price):null};
  });
  const usable=priced.filter(l=>l.chance!=null);
  if(!usable.length||usable.length!==priced.length)return {legs:priced,joint:null,independent:null};
  const joint=jointChance(usable,table?{table}:{});
  const independent=usable.reduce((p,l)=>p*l.chance,1);
  const pairs=[];
  for(let i=0;i<usable.length;i++)for(let j=i+1;j<usable.length;j++){
    const r=correlation(usable[i],usable[j],table)*(usable[i].side===usable[j].side?1:-1);
    if(Math.abs(r)>=.03)pairs.push({a:usable[i],b:usable[j],r,relation:relation(usable[i],usable[j])});
  }
  return {legs:priced,joint,independent,pairs};
}

function legs(){
  if(!Array.isArray(S.f.sgpLegs))S.f.sgpLegs=local(storageKey(),[]);
  return S.f.sgpLegs;
}
function saveLegs(list){
  if(legSet(legs())!==legSet(list))S.f.sgpBook='';
  S.f.sgpLegs=list;
  try{keep(storageKey(),list);}catch{toast('This ticket lasts for this visit. Browser storage is unavailable.');}
}

export function bindSgpBook(list,date,game){
  const key=JSON.stringify([date,game,legSet(list)]);
  if(S.f.sgpBookKey!==key)S.f.sgpBook='';
  S.f.sgpBookKey=key;
}

export function sgpAction(act,value,desk){
  if(act==='sgpAdd'){
    const ladder=desk?.ladders.get(S.f.sgpKey);
    const line=Number(S.f.sgpLine);
    if(!ladder||!Number.isFinite(line))return false;
    const side=S.f.sgpSide==='Under'?'Under':'Over';
    const leg={key:ladder.key,name:ladder.name,team:ladder.team,stat:ladder.stat,side,line};
    saveLegs([...legs().filter(l=>l.key!==leg.key),leg].slice(-8));
    return true;
  }
  if(act==='sgpRemove'){saveLegs(legs().filter(l=>l.key!==value));return true;}
  if(act==='sgpClear'){saveLegs([]);return true;}
  return false;
}

// ---- Page
const field=(label,inner)=>`<label class="ledger-field"><span>${esc(label)}</span>${inner}</label>`;
const options=(list,selected)=>list.map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(t)}</option>`).join('');
const button=(text,act,value='',cls='')=>`<button type="button" class="ledger-button ${cls}" data-act="${esc(act)}" data-v="${esc(value)}">${text}</button>`;
const num=(text,cls='')=>`<td class="num ${cls}">${text}</td>`;
// Half-point lines read as milestones (Over 19.5 is 20+); whole-number lines can push, so they keep "Over".
const lineLabel=(line,side)=>side==='Over'?(Number.isInteger(line)?'Over '+line:(line+.5)+'+'):'Under '+line;

function ladderTable(ladder,desk,side){
  const quoted=new Set(ladder.points.map(p=>p[0]));
  for(const q of desk.books.get(ladder.key)??[])if(Number.isFinite(Number(q.line)))quoted.add(Number(q.line));
  const lines=[...quoted].sort((a,b)=>a-b);
  const rows=lines.map(line=>{
    const p=legOutcomeChances(ladder.points,line,side), book=draftKingsPrice(desk,ladder.key,line,side);
    const kalshi=ladder.quotes.find(q=>Number(q.line)===line);
    const ask=kalshi?(side==='Over'?kalshi.over:kalshi.under):null;
    const edge=book?netEv(p,book.price):null;
    const mark=edge==null?'':edge>=.03?'good':edge<=-.08?'poor':'';
    return `<tr${line===Number(S.f.sgpLine)?' class="current"':''}><td class="num">${lineLabel(line,side)}</td>`+
      num(percent(p?.win))+num(percent(p?.push))+num(oddsText(fairAmerican(fairLeg(p))))+num(oddsText(ask))+num(bet(slip(ladder,side,line))||(book?oddsText(book.price):'—'))+
      num(edge==null?'—':signedPercent(edge),mark)+'</tr>';
  }).join('');
  return `<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th class="num">Line</th><th class="num">Win</th><th class="num">Push</th><th class="num">Fair odds</th><th class="num">Kalshi ask</th><th class="num">Bet now</th><th class="num">DK vs fair</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Whole numbers ("15 points") are not a line a book sells, so they get no link.
const slip=(x,side,line)=>({sport:'nba',player:x.name,market:x.stat,side,line,day:S.day});
function ticketTable(ticket){
  if(!ticket.legs.length)return '<p class="ledger-empty">No legs yet. Pick a player above, set a line and add it.</p>';
  const rows=ticket.legs.map(leg=>`<tr><td>${esc(leg.name)} <span class="ledger-team">${esc(leg.team||'')}</span></td><td>${esc(leg.stat)}</td>`+
    `<td>${esc(leg.side)} ${leg.line}</td>`+num(percent(leg.chance))+num(percent(leg.outcome?.push))+num(oddsText(fairAmerican(fairLeg(leg.outcome))))+
    num(bet(slip(leg,leg.side,leg.line))||(leg.book?oddsText(leg.book.price):'—'))+num(leg.bookEdge==null?'—':signedPercent(leg.bookEdge),leg.bookEdge>=.03?'good':leg.bookEdge<=-.08?'poor':'')+
    `<td>${button('Remove','sgpRemove',leg.key,'quiet')}</td></tr>`).join('');
  return `<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th>Player</th><th>Stat</th><th>Leg</th><th class="num">Win</th><th class="num">Push</th><th class="num">Fair odds</th><th class="num">Bet now</th><th class="num">DK vs fair</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function sgpExpectedReturn(ticket,book){
  if(ticket.joint==null||!Number.isFinite(book)||Math.abs(book)<100)return null;
  if(ticket.legs.length===1)return netEv(ticket.legs[0].outcome,book);
  if(ticket.legs.some(leg=>Number.isInteger(leg.line)))return null;
  return ticket.joint/implied(book)-1;
}

function verdict(ticket){
  if(ticket.joint==null)return ticket.legs.length?'<p class="ledger-empty">A leg has no Kalshi ladder, so the ticket cannot be priced.</p>':'';
  const effect=ticket.independent>0?ticket.joint/ticket.independent-1:null;
  const book=Number(S.f.sgpBook);
  const bookValue=sgpExpectedReturn(ticket,book);
  const hasWholeLine=ticket.legs.some(l=>Number.isInteger(l.line));
  const needsRepricing=ticket.legs.length>1&&hasWholeLine;
  const figure=(label,value,note='')=>`<div class="ledger-figure"><small>${label}</small><strong>${value}</strong>${note?`<span>${note}</span>`:''}</div>`;
  const pairs=ticket.pairs?.length?'<ul class="ledger-notes">'+ticket.pairs.map(p=>`<li>${esc(p.a.name)} ${esc(p.a.stat)} and ${esc(p.relation==='same player'?'':p.b.name+' ')}${esc(p.b.stat)}: `+
    (p.r>0?'tend to hit together':'tend to split')+` (correlation ${p.r>0?'+':''}${p.r.toFixed(2)})</li>`).join('')+'</ul>':'';
  return `<div class="ledger-figures">`+
    figure('All legs hit',percent(ticket.joint),hasWholeLine?'':'fair odds '+oddsText(fairAmerican(ticket.joint)))+
    figure('If the legs were unrelated',percent(ticket.independent),hasWholeLine?'':'fair odds '+oddsText(fairAmerican(ticket.independent)))+
    figure('Correlation effect',signedPercent(effect),effect>0?'more likely than a plain parlay':'less likely than a plain parlay')+
    figure('Book price',field('',`<input type="number" step="1" inputmode="numeric" placeholder="+450" data-field="sgpBook" value="${esc(S.f.sgpBook??'')}">`),
      needsRepricing?'Expected return requires the book’s payout after each possible push.':
        bookValue==null?'Enter the book’s price for this exact ticket':`At ${oddsText(book)}: ${signedPercent(bookValue)} estimated return per bet`)+
    '</div>'+pairs;
}

export function sgpPage({desk,games,table}){
  const ladders=[...desk.ladders.values()];
  const priced=games.filter(g=>ladders.some(l=>l.game.id===g.id));
  const nav=box('',slate({navOnly:true}),'','slate');
  if(!priced.length)return nav+`<div class="ledger"><header class="ledger-head"><div class="ledger-kicker">GOING UP · Price Desk</div><h1>Same-Game Pricer</h1></header>`+
    `<p class="ledger-empty">${games.length?`No Kalshi prop ladders for ${esc(dateLabel(S.day))} yet. They usually post the morning of the games.`:`No NBA games on ${esc(dateLabel(S.day))}.`}</p></div>`;
  if(!priced.some(g=>g.id===S.f.sgpGame))S.f.sgpGame=priced[0].id;
  const game=priced.find(g=>g.id===S.f.sgpGame);
  const inGame=ladders.filter(l=>l.game.id===game.id).sort((a,b)=>String(a.name).localeCompare(String(b.name))||sgpStats.indexOf(a.stat)-sgpStats.indexOf(b.stat));
  if(!inGame.some(l=>l.key===S.f.sgpKey))S.f.sgpKey=inGame[0].key;
  const ladder=desk.ladders.get(S.f.sgpKey);
  // A new player or stat starts at the line nearest the middle of its ladder.
  if(S.f.sgpLineFor!==ladder.key||!Number.isFinite(Number(S.f.sgpLine))){
    S.f.sgpLine=String(Math.round((ladder.median??ladder.points[0][0])-.5)+.5);S.f.sgpLineFor=ladder.key;
  }
  const side=S.f.sgpSide==='Under'?'Under':'Over';
  const saved=legs();
  bindSgpBook(saved,S.day,game.id);
  const ticket=priceTicket(desk,saved,table);
  const line=Number(S.f.sgpLine);
  const chance=legOutcomeChances(ladder.points,line,side);
  const gameButtons=priced.map(g=>`<button type="button" class="ledger-tab ${g.id===game.id?'on':''}" data-act="set" data-v="${esc('sgpGame:'+g.id)}">${esc(g.a)} @ ${esc(g.h)}</button>`).join('');
  const builder=`<div class="ledger-builder">`+
    field('Player and stat',`<select data-field="sgpKey" aria-label="Player and stat">${options(inGame.map(l=>[l.key,l.name+' · '+l.stat]),S.f.sgpKey)}</select>`)+
    field('Side',`<select data-field="sgpSide" aria-label="Side">${options([['Over','Over'],['Under','Under']],side)}</select>`)+
    field('Line',`<input type="number" step="0.5" data-field="sgpLine" value="${esc(S.f.sgpLine)}" aria-label="Line">`)+
    `<div class="ledger-quote"><small>Win chance</small><strong>${percent(chance?.win)}</strong><span>${chance?.push>0?'Push '+percent(chance.push):oddsText(fairAmerican(fairLeg(chance)))}</span></div>`+
    button('Add leg','sgpAdd','','primary')+`</div>`;
  const median=ladder.median==null?'':` The ladder’s middle is ${ladder.median.toFixed(1)}.`;
  return nav+`<div class="ledger">`+
    `<header class="ledger-head"><div class="ledger-kicker">GOING UP · Price Desk · ${esc(dateLabel(S.day))}</div><h1>Same-Game Pricer</h1>`+
    `<p class="ledger-dek">Fair odds for any line, and for legs combined in one game, taken from the Kalshi prop ladders. `+
    `Use it to check what a same-game parlay is really worth before you take the book’s price.</p></header>`+
    `<nav class="ledger-tabs">${gameButtons}</nav>`+
    `<section class="ledger-section"><h2>Build a ticket</h2>${builder}</section>`+
    `<section class="ledger-section"><h2>Ticket ${legs().length?button('Clear','sgpClear','','quiet'):''}</h2>${ticketTable(ticket)}${ticket.legs.length?slipTicket(ticket.legs.map(l=>({...slip(l,l.side,l.line),label:l.name+' '+l.side+' '+l.line+' '+l.stat})),{name:'parlay'}):''}${verdict(ticket)}</section>`+
    `<section class="ledger-section"><h2>${esc(ladder.name)} · ${esc(ladder.stat)} ladder</h2>`+
    `<p class="ledger-note">Every line Kalshi or DraftKings quotes, priced from the ladder.${median} Fair odds are conditional on a win or loss. “DK vs fair” includes refunded stakes on single-leg pushes.</p>`+
    ladderTable(ladder,desk,side)+`</section>`+
    `<section class="ledger-section ledger-method"><h2>How this is priced</h2><ol>`+
    `<li><b>Fair chance at each line.</b> Kalshi quotes both sides, so each line’s fair chance is the Over price divided by Over plus Under. That removes the exchange’s spread. On 68,874 graded legs these chances were almost exactly calibrated.</li>`+
    `<li><b>Lines Kalshi doesn’t quote.</b> Chances are interpolated between quoted lines on the log-odds scale, and extended past the ladder with its overall slope. When each quoted line was hidden and predicted from the others, this beat a straight-line fit.</li>`+
    `<li><b>A small longshot correction.</b> Results run a little more extreme than the ladder says: longshots hit slightly less often and favorites slightly more. Chances are stretched by 5% on the log-odds scale, a factor fitted on the first half of the season and confirmed on the second.</li>`+
    `<li><b>Legs in the same game.</b> Each player’s result was placed on a common scale through that player’s own ladder, and the correlation was measured for every pair. One player’s points and threes move together strongly (+0.70); points and rebounds (+0.24) and assists and rebounds (+0.19) less so. Teammates’ points split the shots (−0.08), and opponents are close to unrelated. Combined chances use those correlations. On games the correlations were not fitted on, this priced same-player pairs better than treating legs as unrelated for every stat pair.</li>`+
    `</ol><p class="ledger-note">Fair odds are not a pick. A book price better than fair is worth a look; a price worse than fair is a cost you are paying for the ticket.</p></section>`+
    `</div>`;
}
