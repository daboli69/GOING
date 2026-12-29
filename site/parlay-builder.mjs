// Payout Builder: tickets built in the browser from the validated quote book (scripts/quote-book.mjs), so every price on the page is
// one a book was offering within the last half hour at build time, passed the gates in quote-core.mjs, and carries Kalshi's fair chance
// and the data check (season-wide record, matchup, role) beside it.
import {bet,ticket as slipTicket} from './bet-slip.mjs';
import {current as S,esc,tools,select,table,box,empty,pct,cell,copyTicket} from './ui.mjs';
import {eligibleLegs,buildTickets,needDecimal,decimalToAmerican as toAmerican} from './ticket-core.mjs';
import {imp} from './quote-core.mjs';
import {checkNotes} from './data-check.mjs';
import {patternBehind} from './prop-pattern-core.mjs';

const fv=(k,d)=>{const v=S.f[k];return v==null||v===''?d:v;};
const odds=n=>(Number(n)>0?'+':'')+Number(n);
const PRESETS={'Steady (about +250)':3.5,'Balanced (about +500)':6,'Stretch (about +1000)':11};
const agoMin=iso=>iso?Math.max(0,Math.round((Date.now()-Date.parse(iso))/60000)):null;
const tone={Supports:'good heat',Conflicts:'bad heat',Neutral:'','No data':''};
const stamp=iso=>iso?new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET':'—';

// NFL pattern plays, as quote-shaped legs priced from Kalshi (the real book's price must be confirmed on the slip).
function nflLegs(pattern,book){
  return (patternBehind(pattern?.record)?[]:pattern?.picks||[]).map(p=>{
    const am=Number(String(p.price).replace('+','')), bp=imp(am);
    if(bp==null)return null;
    return {status:'ok',sport:'NFL',book,matchup:p.game,tip:null,player:p.player,market:p.market,line:p.line,side:p.side,american:am,fair:p.chance,gap:p.chance-bp,fairSrc:'Pattern',ageMin:null,
      flags:['confirm at your book'],check:{verdict:'Pattern'}};
  }).filter(Boolean);
}

const slip=(l,q)=>({sport:q?.sport??'NBA',player:l.player,market:l.market,side:l.side,line:l.line,tip:q?.tip,game:l.matchup});
export function parlayBuilderPage(d){
  const head='<h1>Payout Builder</h1>';
  const qb=d?.quotes;
  if(!qb?.quotes?.length)return head+box('',empty(qb?.updated?'No book has usable player prices posted right now (checked '+stamp(qb.updated)+'). NBA prices usually appear the day of the games, and this board is rebuilt every 15 minutes.':'The price board could not be loaded. It is rebuilt every 15 minutes from live book prices, so try again shortly.'));
  const book=fv('bkBook','Fanatics'), fan=fv('bkFan','FanCash (winnings only)')!=='Cash', stake=Math.max(1,Number(fv('bkStake',75))||75);
  const preset=fv('bkPreset','Steady (about +250)'), target=Math.max(stake,Number(fv('bkTarget',500))||500), maxLegs=Number(fv('bkMax',5))||5;
  const needData=fv('bkData','Hide legs where the data disagrees')!=='Show all', withNfl=fv('bkNfl','No')==='Yes';
  const minDecimal=PRESETS[preset]??null, need=minDecimal??needDecimal({stake,target,fanCash:fan});
  const age=agoMin(qb.updated), now=Date.now();
  // Quotes whose game starts within 20 minutes are dropped here even if they were fine at build time.
  const live=qb.quotes.filter(q=>!q.tip||Date.parse(q.tip)-now>20*60000);
  let pool=eligibleLegs(live,{book,minChance:.3,maxChance:.93}).filter(q=>!needData||['Supports','Neutral'].includes(q.check?.verdict));
  if(withNfl)pool=pool.concat(eligibleLegs(nflLegs(d.pattern,book),{book:null,minChance:.3,maxChance:.93}));
  const tickets=pool.length?buildTickets(pool,{stake,target,fanCash:fan,maxLegs,top:3,minDecimal,groupOf:q=>q.matchup}):[];
  const form=tools(select('Book','bkBook',['Fanatics','DraftKings'])+select('Odds','bkPreset',['Custom (stake and target)',...Object.keys(PRESETS)])+
    `<label class="field">Stake $ <input type="number" min="1" step="1" data-field="bkStake" value="${esc(stake)}"></label>`+
    (minDecimal==null?`<label class="field">Return $ <input type="number" min="1" step="1" data-field="bkTarget" value="${esc(target)}"></label>`:'')+
    select('Stake type','bkFan',['FanCash (winnings only)','Cash'])+select('Max legs','bkMax',[2,3,4,5,6])+
    select('Data check','bkData',['Hide legs where the data disagrees','Show all'])+(d.pattern?.picks?.length&&!patternBehind(d.pattern.record)?select('NFL pattern legs','bkNfl',['No','Yes']):''));
  const stale=age!=null&&age>45?`<p class="callout bad"><strong>The price board is ${age} minutes old.</strong> The 15-minute refresh has not run. Treat every price as unconfirmed.</p>`:'';
  // Nothing reaches the payout asked for: show the ticket that comes nearest instead of an empty page.
  let nearest=[];
  if(!tickets.length&&pool.length)for(let part=.9;part>1e-4&&!nearest.length;part*=.85){
    const d=1+(need-1)*part;
    if(d>1.05)nearest=buildTickets(pool,{stake,target,fanCash:fan,maxLegs,top:1,minDecimal:d,groupOf:q=>q.matchup});
  }
  const drawn=list=>list.map((t,i)=>box(`#${i+1} · ${t.legCount} legs · ${t.american} · ${pct(t.chance,1)} to hit`,
    table(['Leg','Price','Must pay at least','Market chance','Price gap','Data check'],t.legs.map(l=>{
      const q=pool.find(x=>x.player===l.player&&x.market===l.market&&x.line===l.line&&x.side===l.side)||{};
      const notes=q.check?.verdict==='Pattern'?['NFL prop pattern: rush-attempt Unders and passing-yard Overs. Price is from Kalshi; confirm the line and price at your book.']:checkNotes(q.check,l);
      return [cell(`<strong>${esc(l.label)}</strong><br><span class="tiny">${esc(l.matchup||'')} · ${l.ageMin==null?'price from Kalshi':'price checked '+(l.ageMin+(age||0))+' min ago'}${(l.flags||[]).length?' · '+esc(l.flags.join(', ')):''}</span>`,'left'),
        bet({...slip(l,q),book:q.check?.verdict==='Pattern'?'Kalshi':book,price:l.american,at:book}),esc(l.floor?odds(l.floor):'—'),pct(l.fair,0),
        cell((l.gap>=0?'+':'')+(l.gap*100).toFixed(1),l.gap>=.02?'good heat':l.gap<-.03?'bad heat':''),
        cell(`<details><summary>${esc(q.check?.verdict||'No data')}</summary><ul class="tiny">${notes.map(n=>'<li>'+esc(n)+'</li>').join('')}</ul></details>`,tone[q.check?.verdict]||'')];
    }),{cls:'compact',cards:'TPmmmm'})+
    `<p class="subtle">${fan?'Pays about $'+t.payout.toFixed(0)+' in winnings':'Returns about $'+t.payout.toFixed(0)} on $${stake}. With every price 3 cents worse it still pays ${esc(t.cushionAmerican)}. Fair odds for these legs together are ${esc(t.fairOdds)}. “Must pay at least” is the worst price each leg can drift to before the ticket falls under your target.</p>`+
    slipTicket(t.legs.map(l=>({...slip(l,pool.find(x=>x.player===l.player&&x.market===l.market&&x.line===l.line&&x.side===l.side)),label:l.label})),{books:[book],name:'parlay'})+
    copyTicket('GOING ticket, '+book+' '+t.american,t.legs.map(l=>l.label+', '+odds(l.american))))).join('');
  const cards=tickets.length?drawn(tickets):
    box('No ticket reaches that payout',pool.length?`<p class="subtle">No set of at most ${maxLegs} legs from different games pays ${toAmerican(need)} or better from the ${pool.length} verified legs. Raise the leg count, lower the target${needData?', or turn off the data filter':''}.${nearest.length?' The closest ticket is below, and it pays less than you asked for.':''}</p>`:empty('No verified legs match these settings right now.'))+drawn(nearest);
  const h=qb.health||{}, hb=h[book]||{};
  const drops=Object.entries(hb.dropped||{}).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([w,n])=>`<li>${n.toLocaleString('en-US')} · ${esc(w.replace(/\bN\b/g,'…'))}</li>`).join('');
  const health=box('Price board health',`<p class="subtle">Built ${esc(stamp(qb.updated))}${age!=null?' ('+age+' min ago)':''}. ${esc(book)} board checked ${hb.checkedAgoMin??'?'} min before that. ${(hb.ok??0).toLocaleString('en-US')} of ${(hb.rows??0).toLocaleString('en-US')} ${esc(book)} lines passed every gate; ${pool.length.toLocaleString('en-US')} are in this search.</p>`+
    `<ul class="tiny">${drops}</ul><p class="tiny">A line is used only if the book is showing it on its current board (not an old archived price), it was checked within 30 minutes of the build, the game is not about to start, Kalshi has a tight price at the same line, the two sources do not disagree, and the player is not listed out. A price whose chance is more than 10% away from the market’s (say 60% against 71%) is treated as a stale row or news and dropped.</p>`);
  const rec=d.auto?.record;
  const recBox=rec?box('Forward record (the first tickets of each day, graded)',rec.tickets?
    table(['Odds level','Tickets graded','Nights','GOING’s chance','Hit rate','Return on $1'],Object.entries(rec.perPreset).filter(([,v])=>v.n).map(([k,v])=>[k,v.n,v.nights??'—',pct(v.chance,1),cell(pct(v.hit,1)+(v.hitRange?`<br><span class="tiny">${pct(Math.max(0,v.hitRange[0]),0)} to ${pct(Math.min(1,v.hitRange[1]),0)}</span>`:'')),cell(((v.roi>=0?'+':'')+(v.roi*100).toFixed(0))+'%',v.roi>0?'good heat':'')]),{cls:'compact'})+
    (Object.keys(rec.legsByVerdict||{}).length?table(['Data check','Different legs','Market chance','Hit rate'],Object.entries(rec.legsByVerdict).map(([k,v])=>[k,v.legs??v.n,pct(v.legFair??v.fair,1),pct(v.legHit??v.hit,1)]),{cls:'compact'})+'<p class="tiny">Each leg counts once a night, even when it is on several tickets.</p>':'')+
    `<p class="tiny">${rec.pending} tickets waiting on results. Tickets from one night share legs, so ranges count nights, not tickets, and appear after five nights. A hit rate near the chance means GOING’s numbers are honest. These are far too few nights to call the return a profit.</p>`:
    empty('The log started today. Tickets are graded the morning after the games.')):'';
  const near=d.auto?.recordTip, nearBox=near&&(near.tickets||near.pending)?box('Forward record, tickets built near tip-off',near.tickets?
    table(['Odds level','Tickets graded','Nights','GOING’s chance','Hit rate','Return on $1'],Object.entries(near.perPreset).filter(([,v])=>v.n).map(([k,v])=>[k,v.n,v.nights??'—',pct(v.chance,1),pct(v.hit,1),(v.roi>=0?'+':'')+(v.roi*100).toFixed(0)+'%']),{cls:'compact'}):
    empty('Waiting on results.'),'A second set is saved in the 90 minutes before the night’s first game, after most injury news. The first set is usually built overnight.'):'';
  return head+`<p class="subtle">Build the parlay most likely to hit that still pays what you need. Every price comes from a book’s current board, is compared with Kalshi’s fair chance at the same line, and is checked against the player’s whole season and tonight’s matchup. ${fan?'FanCash pays winnings only, so $'+stake+' must win $'+Math.round(minDecimal==null?target:stake*(need-1))+' ('+toAmerican(need)+' or better).':'A cash bet returns the stake with the winnings.'}</p>`+
    stale+'<div data-sheet="0">'+box('Settings',form)+'</div>'+cards+
    `<p class="callout"><strong>What the data check is.</strong> It reads a leg’s full-season record against the line, last 10 games, venue, average versus the line, the opponent’s defense against the position, pace and who is out. It does not change the chance shown, because across 135,000 graded legs those facts added nothing beyond Kalshi’s price, and where the season record disagreed with the price the price was usually right. “Hide legs where the data disagrees” removes legs that clear the line in under 40% of games or whose average sits on the wrong side, because a price gap with nothing behind it deserves a second look. The forward record below tests that choice. No parlay is a sure thing; most tickets lose.</p>`+
    health+recBox+nearBox;
}
