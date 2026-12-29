// Price Finder pages (NBA and NFL): props DraftKings or Fanatics pay more for than the other books' fair chance.
// Data: data/price-finder.json (scripts/price-finder.mjs).
import {bet,bookPrice,ticket} from './bet-slip.mjs';
import {luckNote} from './plain-chance.mjs';
import {get,dataURL,box,table,badge,esc,gameName} from './ui.mjs';

export async function loadPriceFinder(){
  const d=await get(dataURL('price-finder.json'));
  if(!d?.updated)throw new Error('Price Finder feed unavailable');
  return d;
}
const odds=n=>(Number(n)>0?'+':'')+Number(n);
const fairOdds=p=>{const o=Math.round(100*(p>=.5?p/(1-p):(1-p)/p));return o===100?'+100':(p>=.5?'-':'+')+o;};
const pct=(x,n=1)=>(100*x).toFixed(n)+'%';
const when=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'});
const legName=r=>r.stat==='Anytime TD'?r.player+(r.side==='Over'?' anytime TD':' no TD'):r.player+' '+r.side+' '+r.line+' '+r.stat;
// How the test (research/nfl-book-lag/RESULTS.md) did in each sport: flags of 2% or more, an hour before the start.
const tested={
  nba:{games:54,plays:93,clv:'+1.8',t:'5.9',results:'Results did not follow: these bets returned 9% less than they cost, which this sample cannot tell apart from bad luck.'},
  nfl:{games:25,plays:37,clv:'+1.2',t:'5.3',results:'They also won more than the price implied, but 37 plays are far too few to trust that.'}
};
export function priceFinderPage(d,sport){
  const x=d?.[sport], t=tested[sport], start=sport==='nba'?'Tip':'Kickoff';
  const head='<h1>Price Finder</h1><p class="subtle">Props where DraftKings or Fanatics pay more than the fair chance at the other books. Fair chance is the middle price, with the sportsbook’s margin removed, of three or more other books on the exact line, used only when those books’ chances are within 6% of each other.</p>'+
    `<p class="evidence-badge" data-level="1"><span class="badge">Evidence: better prices, no proven profit</span> <span class="tiny subtle">In a test of ${t.plays} plays over ${t.games} ${sport.toUpperCase()} games, prices with an expected return of 2% or more (shown in green) were better than the other books’ final price by ${t.clv.replace('+','')} extra wins per 100 bets (${luckNote(+t.t)}). ${t.results} Use it to get the best price on a bet you already like.</span></p>`;
  if(!x)return head+box('','<p class="subtle">Price Finder is not available right now.</p>');
  const now=Date.now(), rows=x.rows.filter(r=>Date.parse(r.tip)>now&&r.ev>=.005);
  const main=rows.length?table(['Prop','Expected return','Price when checked','Fair','Best price','Opened','Last 10 games',start],rows.map(r=>[
    esc(legName(r))+` <span class="tiny subtle">${esc([r.team,r.game].filter(Boolean).join(' · '))}</span>`+(r.questionable?' '+badge('Questionable'):''),
    badge('+'+pct(r.ev),r.ev>=.02?'g':''),bet({sport,player:r.player,market:r.stat,side:r.side,line:r.line,milestone:r.milestone,tip:r.tip,game:r.game,book:r.book,price:r.american,fair:r.fair}),esc(fairOdds(r.fair))+` <span class="tiny subtle">${pct(r.fair,0)}, ${r.books} books</span>`,
    r.best.american===r.american?'This one':bookPrice(r.best.book,r.best.american),
    r.open?esc((r.open.line!==r.line&&r.stat!=='Anytime TD'?r.open.line+' at ':'')+odds(r.open.american)):'—',
    r.trend?esc(`${r.side} in ${r.side==='Under'?r.trend.games-r.trend.over:r.trend.over} of ${r.trend.games}`):'—',esc(when(r.tip))]),{cls:'compact',sort:'price-finder-'+sport,cards:'TSPmmmms'}):
    '<p class="subtle">No DraftKings or Fanatics price beat the other books by half a percent or more at the last check.</p>';
  const pairs=(x.pairs||[]).filter(p=>Date.parse(p.tip)>now).map(p=>`<h3>${esc(gameName(p.game,sport))}: ${p.legs.map(l=>esc(legName(l))).join(' + ')}</h3>`+
    table(['Book','Same-game price','Chance needed'],p.quotes.map(q=>[bookPrice(q.book)+' '+esc(q.book),esc(odds(q.american)),pct(q.american>0?100/(100+q.american):-q.american/(100-q.american))]),{cls:'compact'})+
    `<p class="tiny">Multiplying the two fair chances gives ${pct(p.fair)}. That ignores how the two legs move together, so it is a guide only.</p>`+ticket(p.legs.map(l=>({...l,sport,market:l.stat,tip:p.tip,game:p.game,label:legName(l)})),{name:'pair'})).join('');
  return head+box('Best prices now',main+`<p class="tiny">Checked ${esc(when(x.updated))} ET. When a price has moved, the chip shows the old price and what the bet returns now. An expected return above 5% often means news the other books have already priced in: check injuries and lineups first. Last 10 games counts each game against the line posted that day, not today’s.</p>`)+
    (pairs?box('Same-game pairs',pairs+'<p class="tiny">Real same-game prices for the two best props in a game. The provider has no Fanatics same-game prices, so build the pair there and compare it with the chance needed.</p>'):'');
}
