// Prices that open a filled-in bet slip. bet() is one bet, ticket() a whole parlay, gameBets() a game's main lines. Each draws a small
// placeholder; once it is on screen, the page asks GOING's Worker which of those bets Fanatics and DraftKings are offering now, and for
// what price, and turns the answer into links. Without an answer the page's own price stays as it was, without a link. Once a game has
// started the links go away, because the book would open an in-game bet at another price. Only NBA Live (`live`) keeps them.
import {BASE} from './config.mjs';
import {BOOKS,betKeys,bookLetter,isLine,slipLink,teamKey} from './bet-links.mjs';
import {remember} from './math.mjs';

const url='https://live.goingplaybook.com/bets', freshMs=60000, keepMs=5*60000, most=60;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pack=x=>esc(JSON.stringify(x,(k,v)=>v??undefined));
const signed=n=>Number(n)>0?'+'+Number(n):String(Number(n));
const american=n=>signed(n).replace('-','−');
const files={fanatics:'fanatics',draftkings:'draftkings',kalshi:'kalshi',fanduel:'fanduel',betmgm:'betmgm',thescore:'thescore'};
const plain=name=>String(name??'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/(sportsbook|exchange)$/,'');
// The book's logo. A book without a logo file gets two letters, because several share a first one.
export function bookMark(name){
  if(!name)return '';
  const file=files[plain(name)];
  return file?`<img class="book-mark" src="${BASE}books/${file}.png" width="18" height="18" alt="${esc(name)}" title="${esc(name)}">`:
    `<span class="book-mark letter" role="img" aria-label="${esc(name)}" title="${esc(name)}">${esc(initials[plain(name)]??String(name).slice(0,2).toUpperCase())}</span>`;
}
const initials={bovada:'BV',betrivers:'BR',novig:'NV',hardrock:'HR',hardrockbet:'HR',unibet:'UB',pinnacle:'PN',caesars:'CZ',bet365:'365',betonlineag:'BO',betonline:'BO',lowvig:'LV',espnbet:'ES',polymarket:'PM',prophetx:'PX',ballybet:'BB',fliff:'FL',rebet:'RB'};
export const bookPrice=(name,price,bare)=>`<span class="bet-chip plain">${bare?'':bookMark(name)}${price==null||price===''?'':esc(american(price))}</span>`;

const names=['Points','Rebounds','Assists','Threes','Pts+Reb+Ast','Steals','Blocks','Double-double','Triple-double','First basket','First field goal','Most PRA','Pts+Reb','Pts+Ast',
  'Reb+Ast','Stl+Blk','Passing yards','Rushing yards','Receiving yards','Receptions','Passing TDs','Anytime TD','2+ TDs','First TD','Rush attempts','Pass attempts','Completions','Interceptions',
  'Moneyline','Spread','Total','Team total','1st half spread','1st half total','1st quarter spread','1st quarter total','1st half team total'];
const known=new Map(names.map(n=>[n.toLowerCase(),n]));
for(const [a,n] of Object.entries({receiving:'Receiving yards',rushing:'Rushing yards',passing:'Passing yards',pra:'Pts+Reb+Ast','points+rebounds+assists':'Pts+Reb+Ast','double double':'Double-double',
  'triple double':'Triple-double','steals+blocks':'Stl+Blk','1st basket':'First basket','points+rebounds':'Pts+Reb','points+assists':'Pts+Ast','rebounds+assists':'Reb+Ast',
  points_rebounds_assists:'Pts+Reb+Ast',double_double:'Double-double',triple_double:'Triple-double',steals_blocks:'Stl+Blk'}))known.set(a,n);
const yes=new Set(['Anytime TD','First TD','First basket','First field goal','Most PRA','Double-double','Triple-double']);
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const dayOf=remember(iso=>Number.isFinite(Date.parse(iso))?dayFormat.format(new Date(iso)):null);
const gameKey=(sport,g)=>{const [a,h]=String(g??'').split('@');return a&&h?teamKey(sport,a)+'@'+teamKey(sport,h):null;};
// {sport, player, market, side, line, milestone, tip or day, game:"AWAY@HOME"} as a question to the Worker. A spread, moneyline or total
// uses `player` the way Book Lag stores it: the home team (Over is home), or "AWAY@HOME".
export function ask(b){
  const sport=String(b?.sport??'').toLowerCase(), market=known.get(String(b?.market??'').toLowerCase()), line=yes.has(market)?.5:market==='2+ TDs'?1.5:market==='Moneyline'?0:b?.line;
  if(!['nba','nfl'].includes(sport)||!market||!b.player||b.milestone==null&&(line==null||line===''||!Number.isFinite(Number(line))))return null;
  const player=!isLine(market)?b.player:String(b.player).includes('@')?gameKey(sport,b.player):teamKey(sport,b.player);
  return {s:sport,m:market,k:betKeys({...b,player,line},market),d:b.tip?dayOf(b.tip):b.day||null,g:gameKey(sport,b.game)};
}
// A team's side of the spread or moneyline, from that team's own number ("NO +4.5").
export const teamBet=({sport,team,a,h,line=0,market='Spread',...rest})=>{
  const home=teamKey(sport,team)===teamKey(sport,h);
  return {...rest,sport,market,player:h,side:home?'Over':'Under',line:(home?-line:Number(line))||0,game:a+'@'+h};
};

// `book` with `price` is the page's own price. If the book is Fanatics or DraftKings only that book's link is shown; a Kalshi price is
// shown with its logo and then both books. `at` names the book to bet at when the price
// comes from another one (the Jackpots are Fanatics promos). `bare` leaves the logo out where a column heading has it.
const isYes=m=>yes.has(m)||m==='2+ TDs';
// What the + beside a price puts on your slip: the bet in words, and what My Plays needs to grade it.
function legOf(b,q){
  const [a,h]=String(b.game??'').split('@'), m=q.m, line=m==='2+ TDs'?1.5:yes.has(m)?.5:Number(b.milestone!=null?b.milestone-.5:b.line)||0, over=b.side!=='Under';
  if(isLine(m)){
    if(!a||!h)return null;
    const team=/total/i.test(m)?null:over?h:a, own=over?-line||0:line;   // the stored line is the away team's number
    return {player:a+' @ '+h,team,a,h,side:team??(over?'Over':'Under'),line:team&&m!=='Moneyline'?own:line,
      label:/team total/i.test(m)?`${b.player} ${m.toLowerCase()} ${over?'Over':'Under'} ${line}`:m==='Moneyline'?team+' to win':team?`${team} ${american(own)}${m==='Spread'?'':' '+m.toLowerCase()}`:`${a} @ ${h} ${over?'Over':'Under'} ${line}${m==='Total'?'':' '+m.toLowerCase()}`};
  }
  return {player:b.player,side:over?'Over':'Under',line,label:b.player+' '+(isYes(m)?m:b.milestone!=null?b.milestone+'+ '+m.toLowerCase():(over?'Over ':'Under ')+line+' '+m.toLowerCase())};
}
export function bet(b){
  const q=ask(b), own=bookLetter(b.at??b.book), start=b.book?bookPrice(b.book,b.price,b.bare):'';
  return q?`<span class="bet-chips" data-bet="${pack({q,own,book:b.book??null,price:b.price??null,bare:b.bare,live:b.live||null,fair:b.fair??null,leg:b.live?null:legOf(b,q),both:b.both||undefined,limit:b.limit??undefined,pass:b.pass||undefined})}">${start}</span>`:start;
}
export const ticket=(legs,opts)=>ticketOf(legs.map(l=>({q:ask(l),label:l.label||l.player})),opts);
export function ticketOf(list,{books=['Fanatics','DraftKings'],note='',name='bet',min=null}={}){
  if(!list.some(l=>l.q))return '';
  return `<div class="bet-ticket" data-ticket="${pack({legs:list,books:books.map(bookLetter).filter(Boolean),name,min:min||undefined})}"></div>${note?`<p class="tiny bet-note">${esc(note)}</p>`:''}`;
}
export function gameBets(sport,a,h,{day=null,tip=null}={}){
  if(!['nba','nfl'].includes(sport)||!a||!h)return '';
  return `<div class="game-bets" data-lines="${pack({q:{s:sport,main:true,d:tip?dayOf(tip):day,g:gameKey(sport,a+'@'+h)},a,h})}"></div>`;
}
// One side of a game at Fanatics' own main line, whatever that line is now. `pick` is a team, "Over" or "Under".
export function linePick(sport,a,h,{market,pick,day=null,tip=null}){
  if(!['nba','nfl'].includes(sport)||!a||!h||!pick)return '';
  const side=/^(over|under)$/i.test(pick)?pick.toLowerCase():teamKey(sport,pick)===teamKey(sport,h)?'home':'away';
  return `<span class="bet-chips" data-lines="${pack({q:{s:sport,main:true,d:tip?dayOf(tip):day,g:gameKey(sport,a+'@'+h)},a,h,pick:{market,side}})}"></span>`;
}

const begun=(r,now)=>Date.parse(r?.tip)<=now, started='<span class="bet-chip plain off">Started</span>';
let picked=()=>false;   // my-slip.mjs says which bets are on your slip
export const setPicked=f=>{picked=f;};
const plus=(leg,q,r)=>leg&&q?`<button type="button" class="bet-add${picked(q)?' on':''}" aria-pressed="${picked(q)}" data-act="slipAdd" data-add="${pack({...leg,q,start:r?.tip??null})}" aria-label="Add ${esc(leg.label)} to your slip" title="Add to your slip">${picked(q)?'✓':'+'}</button>`:'';
const link=(c,row,text,label,cls='')=>{
  const href=slipLink(c,[[row[1],row[2],row[3]]]);
  return `<a class="bet-chip ${cls}" href="${esc(href)}" target="_blank" rel="noopener" data-book="${BOOKS[c]}" data-price="${row[0]}" aria-label="${esc(label)}" title="${esc(label)}">${text}</a>`;
};
const gone=(c,x)=>`<span class="bet-chip plain off">${bookMark(BOOKS[c])}${x?.line!=null?(x.near?'closest line is ':'line is now ')+esc(x.line):'not up now'}</span>`;
// `both`: always show the other book too. `limit`: the lowest price worth taking; a price under it is gray and opens nothing. `pass`: the bet
// no longer qualifies at any price, so every price is.
// `fair` is the page's fair chance: when the price has moved, the chip says what the bet returns now.
export function drawBet({own,book,price,bare,live,leg,q,fair,both,limit,pass},r,now=Date.now()){
  if(!r)return null;   // the game is not on the Worker: say nothing about it
  if(!live&&begun(r,now))return (book?bookPrice(book,price,bare):'')+started;
  const other=own&&book&&bookLetter(book)!==own, cost=a=>a>0?100/(a+100):-a/(100-a), low=x=>pass||limit!=null&&cost(x[0])>cost(limit)+1e-9;
  const open=(c,x,text,label,cls)=>low(x)?`<span class="bet-chip plain off">${text}${pass?'':' <small>too low</small>'}</span>`:link(c,x,text,label,cls);
  const chip=c=>{
    const x=r[c];
    if(!Array.isArray(x))return own===c?(other?bookPrice(book,price):'')+gone(c,x):'';
    const was=own===c&&!other&&price!=null&&Number(price)!==x[0]?` <small>was ${esc(american(price))}${fair?', '+returns(fair,x[0])+' now':''}</small>`:'';
    return open(c,x,(bare?'':bookMark(BOOKS[c]))+esc(american(x[0]))+was,'Open this bet at '+BOOKS[c]+', '+american(x[0]));
  };
  const add=Array.isArray(r.f)||Array.isArray(r.d)?plus(leg,q,r):'';
  if(own){
    // The other book, when it pays at least 1 more win per 100 bets on the same line. A Jackpot leg (`other`) only counts at its own book.
    const c=own==='f'?'d':'f', mine=r[own], rival=r[c];
    if(both){
      const up=[mine,rival].filter(Array.isArray);
      return chip(own)+(Array.isArray(rival)?open(c,rival,bookMark(BOOKS[c])+esc(american(rival[0])),'Open this bet at '+BOOKS[c]+', '+american(rival[0])):gone(c,rival))+(up.length&&up.every(low)?pass?'':'<small class="bet-moved">Pass: the price moved.</small>':add);
    }
    const better=!other&&!live&&Array.isArray(rival)&&(!Array.isArray(mine)||cost(mine[0])-cost(rival[0])>=.01);
    return chip(own)+(better?link(c,rival,bookMark(BOOKS[c])+esc(american(rival[0]))+` <small>${Array.isArray(mine)?'pays more':'has it'}</small>`,BOOKS[c]+(Array.isArray(mine)?' pays more: ':' has it: ')+american(rival[0]),'better'):'')+add;
  }
  const chips=chip('f')+chip('d')+(chip('f')||chip('d')?add:''), at=['f','d'].filter(c=>r[c]?.line!=null).map(c=>BOOKS[c]+' '+esc(r[c].line)).join(' · ');
  return (book?bookPrice(book,price).replace('</span>',/kalshi/i.test(book)&&chips?' <small>for reference</small></span>':'</span>'):'')+(chips||`<span class="bet-chip plain off">${at||'not at Fanatics or DraftKings now'}</span>`);
}
const returns=(fair,a)=>{const r=100*(fair*decimal(a)-1);return (r<0?'−':'+')+Math.abs(r).toFixed(1)+'%';};
const decimal=a=>a>0?1+a/100:1+100/-a, toAmerican=d=>d>=2?Math.round((d-1)*100):Math.round(-100/(d-1));
// On a computer Fanatics sends its slip links to its own website, which leaves the bets out.
const onComputer=()=>typeof navigator!=='undefined'&&!!navigator.userAgent&&!/iphone|ipad|ipod|android|mobile/i.test(navigator.userAgent)&&!(navigator.maxTouchPoints>1)&&typeof document!=='undefined';
export function drawTicket({legs,books,name,min},replies,now=Date.now(),computer=onComputer()){
  const parts=books.map(c=>{
    const found=[], missing=[];
    legs.forEach((l,i)=>{const over=begun(replies[i],now), x=over?null:replies[i]?.[c];if(Array.isArray(x))found.push({x,game:replies[i].g});else missing.push(l.label+(over?' (game started)':x?.line!=null?(x.near?' (closest line is ':' (line is now ')+x.line+')':''));});
    const all=!missing.length, book=BOOKS[c], one=legs.length===1;
    if(!found.length)return `<p class="tiny">${bookMark(book)} ${esc(book)} has ${one?'not posted this bet':'none of these legs up'} right now.</p>`;
    // Legs from one game are priced together by the book, so only separate games are multiplied.
    const apart=all&&!one&&new Set(found.map(f=>f.game)).size===found.length, total=apart?' '+american(toAmerican(found.reduce((v,f)=>v*decimal(f.x[0]),1))):one&&all?' '+american(found[0].x[0]):'';
    const href=slipLink(c,found.map(({x})=>[x[1],x[2],x[3]])), low=min&&apart&&toAmerican(found.reduce((v,f)=>v*decimal(f.x[0]),1))<min;
    return `<div><a class="bet-button${all?low?' low':'':' part'}" href="${esc(href)}" target="_blank" rel="noopener">${bookMark(book)}<span>${all?'Open this '+esc(name)+' at '+esc(book)+`<b>${esc(total)}</b>`:`Open ${found.length} of ${legs.length} legs at `+esc(book)}</span></a>`+
      (computer&&c==='f'?'<p class="tiny warn"><strong>On a computer, Fanatics opens its website without your bets.</strong> Open this page on your phone, with the Fanatics app installed, to get the filled-in slip.</p>':'')+
      (low?`<p class="tiny warn"><strong>Under ${esc(american(min))} at these prices, so it would not count for the Jackpot.</strong> Use another ticket.</p>`:'')+
      (apart?`<p class="tiny">Pays${esc(total)} there, so it breaks even if it hits ${(100/found.reduce((v,f)=>v*decimal(f.x[0]),1)).toFixed(1)}% of the time.</p>`:'')+
      (all?'':`<p class="tiny">Not up at ${esc(book)} now: ${missing.map(esc).join(', ')}.</p>`)+'</div>';
  });
  return parts.join('')+'<p class="tiny">Opens a filled-in slip at your book. Check every leg and the price there before you place it'+(legs.length>1?'; a book can refuse some legs from the same game':'')+'.</p>';
}
export function drawLines({a,h},r,now=Date.now()){
  if(!r||begun(r,now))return null;
  const rows=['f','d'].filter(c=>r[c]).map(c=>{
    const x=r[c], one=(row,text)=>row?link(c,row,`<span>${esc(text)}</span> ${esc(american(row[0]))}`,'Open '+text+' at '+BOOKS[c]+', '+american(row[0])):'';
    return `<div class="game-bet-row">${bookMark(BOOKS[c])}${one(x.away,a+' to win')}${one(x.home,h+' to win')}${x.s==null?'':one(x.sa,a+' '+signed(x.s))+one(x.sh,h+' '+signed(-x.s||0))}${x.t==null?'':one(x.o,'Over '+x.t)+one(x.u,'Under '+x.t)}</div>`;
  });
  return rows.length?'<p class="tiny">Lines now. Tap one to open it on your slip.</p>'+rows.join(''):null;
}
export function drawPick({q,a,h,pick:{market,side}},r,now=Date.now()){
  if(!r||begun(r,now))return null;
  const x=r.f??{}, home=side==='home', t=home?h:a;
  const [row,text]=market==='su'?[x[side],t+' to win']:market==='ats'?[home?x.sh:x.sa,x.s==null?'':t+' '+signed(home?-x.s||0:x.s)]:[side==='over'?x.o:x.u,(side==='over'?'Over ':'Under ')+x.t];
  const pickLeg=()=>{
    if(!q)return '';
    const total=market==='ou', b=total?{sport:q.s,market:'Total',player:a+'@'+h,side:side==='over'?'Over':'Under',line:x.t,game:a+'@'+h,tip:r.tip}
      :{...teamBet({sport:q.s,team:t,a,h,line:market==='su'?0:home?-x.s||0:x.s,market:market==='su'?'Moneyline':'Spread'}),tip:r.tip}, own=ask(b);
    return own?plus(legOf(b,own),own,r):'';
  };
  return row?link('f',row,`${bookMark(BOOKS.f)}<span>${esc(text)}</span> ${esc(american(row[0]))}`,'Open '+text+' at '+BOOKS.f+', '+american(row[0]))+pickLeg():gone('f');
}

const cache=new Map(), waiting=new Map(), seen=new WeakSet(), onScreen=new Set();
const keyOf=q=>JSON.stringify(q), fresh=q=>{const x=cache.get(keyOf(q));return x&&Date.now()-x.at<freshMs?x:null;};
const spec=el=>el.going??=JSON.parse(el.dataset.bet??el.dataset.ticket??el.dataset.lines);
const questions=el=>{const x=spec(el);return x.legs?x.legs.map(l=>l.q).filter(Boolean):[x.q];};
function draw(el){
  const x=spec(el), get=q=>q?cache.get(keyOf(q))?.r??null:null;
  if(!questions(el).every(q=>cache.has(keyOf(q))))return;
  // Answers that could not be renewed for five minutes are dropped, and the page's own price comes back.
  const old=questions(el).some(q=>Date.now()-cache.get(keyOf(q)).at>keepMs);
  const html=old?null:x.legs?drawTicket(x,x.legs.map(l=>get(l.q))):x.pick?drawPick(x,get(x.q)):el.dataset.lines?drawLines(x,get(x.q)):drawBet(x,get(x.q));
  if(html==null){if(el.shown!=null){el.innerHTML=el.own;el.shown=null;}}
  else if(el.shown!==html){el.own??=el.innerHTML;el.innerHTML=html;el.shown=html;}
}
// The current price of many bets at once, for a page that fills in "Your price": [{price,book} or null].
export async function pricesFor(bets){
  const list=bets.map(ask), out=list.map(()=>null), real=list.flatMap((q,i)=>q?[[q,i]]:[]);
  await Promise.all(Array.from({length:Math.ceil(real.length/most)},async(_,n)=>{
    const part=real.slice(n*most,(n+1)*most);
    const r=await fetch(url,{method:'POST',body:JSON.stringify(part.map(x=>x[0])),signal:AbortSignal.timeout(8000)}).then(x=>x.ok?x.json():[]).catch(()=>[]);
    part.forEach(([q,i],k)=>{const x=r[k];if(x)cache.set(keyOf(q),{at:Date.now(),r:x});out[i]=prices(x);});
  }));
  for(const el of onScreen)if(el.isConnected)draw(el);   // the slip buttons show the same answer as the page that asked
  return out;
}
const prices=x=>x&&!begun(x,Date.now())?{f:Array.isArray(x.f)?x.f[0]:null,d:Array.isArray(x.d)?x.d[0]:null}:null;
// The last answer for one bet, whoever asked: {at, now: {f,d} or null}. A page that built something from prices uses it to stay in step with
// its own slip buttons; 'going:prices' is sent each time new answers arrive.
export const priceNow=b=>{const q=ask(b), x=q&&cache.get(keyOf(q));return x?{at:x.at,now:prices(x.r)}:null;};
let timer=null, failed=0;
async function flush(){
  timer=null;
  const list=[...waiting.values()].slice(0,most);
  if(!list.length)return;
  for(const q of list)waiting.delete(keyOf(q));
  if(waiting.size)timer=setTimeout(flush,50);
  try{
    const r=await fetch(url,{method:'POST',body:JSON.stringify(list),signal:AbortSignal.timeout(8000)});   // plain text, so the browser asks only once
    if(!r.ok)throw 0;
    const found=await r.json(), at=Date.now();
    list.forEach((q,i)=>cache.set(keyOf(q),{at,r:found[i]}));
    failed=0;
    for(const el of onScreen)if(el.isConnected)draw(el);else onScreen.delete(el);
    document.dispatchEvent(new Event('going:prices'));
  }catch{failed=Date.now();}
}
function want(el){
  for(const q of questions(el))if(!fresh(q))waiting.set(keyOf(q),q);
  if(waiting.size&&!timer&&Date.now()-failed>15000)timer=setTimeout(flush,60);
}
// Fills in every bet inside `root`, also the ones nobody has scrolled to yet (for a saved picture).
export async function fillBets(root){
  const list=[...root.querySelectorAll('[data-bet],[data-ticket],[data-lines]')], need=new Map(list.flatMap(questions).filter(q=>!fresh(q)).map(q=>[keyOf(q),q])), all=[...need.values()];
  await Promise.all(Array.from({length:Math.ceil(all.length/most)},async(_,n)=>{
    const part=all.slice(n*most,(n+1)*most), r=await fetch(url,{method:'POST',body:JSON.stringify(part),signal:AbortSignal.timeout(8000)}).then(x=>x.ok?x.json():null).catch(()=>null);
    if(r)part.forEach((q,i)=>cache.set(keyOf(q),{at:Date.now(),r:r[i]}));
  }));
  list.forEach(draw);
}
// Watches the page for new prices, and asks again once a minute for the ones on screen.
export function startBetSlips(){
  if(typeof IntersectionObserver==='undefined'||typeof MutationObserver==='undefined')return;
  // A whole table row counts as on screen, so the prices off to the side of a wide table are ready before anyone scrolls to them.
  const inside=new WeakMap(), rowOf=el=>el.closest('tr,li')??el;
  const eyes=new IntersectionObserver(list=>{for(const {target,isIntersecting} of list)for(const el of inside.get(target)??[]){if(isIntersecting){onScreen.add(el);draw(el);want(el);}else onScreen.delete(el);}},{rootMargin:'400px'});
  const look=()=>{for(const el of document.querySelectorAll('[data-bet],[data-ticket],[data-lines]'))if(!seen.has(el)){seen.add(el);draw(el);const row=rowOf(el);inside.set(row,[...inside.get(row)??[],el]);eyes.unobserve(row);eyes.observe(row);}};
  new MutationObserver(look).observe(document.body,{childList:true,subtree:true});
  look();
  const again=()=>{if(document.hidden)return;for(const el of onScreen)if(el.isConnected){draw(el);want(el);}else onScreen.delete(el);};
  setInterval(again,freshMs);
  document.addEventListener('visibilitychange',again);
}
