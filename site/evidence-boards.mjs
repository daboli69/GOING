// Evidence boards: Best Bets by Evidence (all sports), NFL Teaser Finder, NFL Prop Pattern and the Payout-Target Builder.
// Data is built at deploy time by scripts/best-bets.mjs, scripts/nfl-teasers.mjs and scripts/nfl-prop-pattern.mjs.
import {bet,bookPrice,teamBet,ticket as slipTicket} from './bet-slip.mjs';
import {moreTimes} from './plain-chance.mjs';
import {current as S,esc,get,dataURL,tools,select,table,box,empty,pct,cell,grid,metric,badge,dateLabel,gameName} from './ui.mjs';
import {signed} from './math.mjs';
import {parlayBuilderPage} from './parlay-builder.mjs';
import {patternBehind} from './prop-pattern-core.mjs';
import {TEASER_PRICES,teaserTicket} from './teaser-core.mjs';

export const loadBoards=async()=>{
  const [best,teasers,pattern,quotes,auto]=await Promise.all([get(dataURL('best-bets.json'),null),get(dataURL('nfl-teasers.json'),null),get(dataURL('nfl-prop-pattern.json'),null),
    get(dataURL('quote-book.json'),null),get(dataURL('auto-tickets.json'),null)]);
  return {best,teasers,pattern,quotes,auto};
};
const stamp=iso=>iso?new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET':'—';
const when=iso=>iso?new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'}):'—';
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const odds=p=>p==null?'—':(Number(p)>0?'+':'')+Number(p);
const rate=r=>r==null?'—':pct(r,0);
const legend=`<p class="tiny">Evidence tiers: <strong>A</strong> evidence level 3 or better: results have beaten the price by more than luck explains. <strong>B</strong> still being tested, so a lean at most. Nothing here is ranked by raw model edge.</p>`;

// ---- Best Bets by Evidence
export function bestBetsPage(d){
  const head='<h1>Best Bets by Evidence</h1>';
  if(!d?.best)return head+box('',empty('The board has not been published yet.'));
  const b=d.best;
  const row=x=>[cell(esc(x.sport),'left'),esc(x.kind),cell(`<strong>${esc(x.label)}</strong><br><span class="tiny">${esc(x.detail)}</span>`,'left'),
    x.price==null?'—':x.bet?bet({...x.bet,sport:x.sport,tip:x.start,book:x.book,price:x.price}):x.book?bookPrice(x.book,x.price):esc(odds(x.price)),esc(when(x.start)||'—')];
  const cols=['Sport','Type','Play','Price','Starts'];
  const a=b.tierA.length?table(cols,b.tierA.slice(0,40).map(row),{cls:'compact'}):
    empty('No GOING tool has reached this level yet.');
  const bt=b.tierB.length?table(cols,b.tierB.map(row),{cls:'compact'}):empty('No Tier B plays right now.');
  return head+`<p class="subtle">Updated ${esc(stamp(b.updated))}. Plays from the angles GOING is still testing. NBA and NHL prop tools are left off because their picks have won less often than their prices needed. NFL pick tools are left off because they have not shown a profit.</p>`+legend+
    box(`Tier A · beats the price (${b.counts.a})`,a,b.notes.A)+box(`Tier B · being tested (${b.counts.b})`,bt,b.notes.B)+
    box('Where the evidence comes from',`<p class="subtle"><strong>Book Lag</strong> (NBA props priced below Kalshi): prices have moved toward its picks, but a profit is not proven. A forward test is running. <strong>FBS early lines</strong>: GOING’s play-by-play model against the opening line, backtested on 2024 to 2026; a forward test started December 19${b.fbsForward==null?'':b.fbsForward>=0?', and so far lines have moved toward our number':', and so far lines have moved away from our number'}. Bowl games are left out, because the backtest covers whole seasons and not bowls. <strong>NFL prop pattern</strong>: rush-attempt Unders and passing-yard Overs in GOING’s graded Kalshi legs.${b.held?.includes('Prop pattern')?' It is behind the price in its forward test, so its plays are off this board.':''} <strong>Teaser legs</strong>: 6-point teasers on underdogs of 1.5 to 2.5 and favorites of 7.5 to 8.5, which cover about 75% of the time. That pays only at some prices.</p>`);
}

// ---- NFL Teaser Finder
const teaserBet=l=>teamBet({sport:'nfl',team:l.team,a:l.game.split('@')[0],h:l.game.split('@')[1],line:l.line,day:l.date});
export function teaserPage(d){
  const head='<h1>Teaser Finder</h1>';
  const t=d?.teasers;
  if(!t?.classic)return head+box('',empty('The teaser board has not been published yet.'));
  const legs=t.legs.filter(l=>l.classic),c=t.classic.y2018,recent=t.classic.y2022;
  const teams=Math.min(6,Math.max(2,Number(S.f.teaserTeams)||2));
  const typed=Number(String(S.f.teaserPrice??'').replace('+','').trim()),usable=Number.isFinite(typed)&&Math.abs(typed)>=100;
  const price=usable?typed:(t.prices||TEASER_PRICES)[teams];
  const spots=t.spots?{dogs:t.spots.dogs.y2018,favorites:t.spots.favorites.y2018}:null;
  const k=teaserTicket(legs,{teams,price,rate:c.rate,low:c.low,spots});
  const signed=x=>(x>=0?'+':'−')+Math.abs(x*100).toFixed(0)+'%';
  const verdict=k.ev<=0?`<p><strong>No bet at ${esc(odds(price))}.</strong> Each leg has to cover ${pct(k.needs,1)} of the time, and ${k.legs?`these have covered about ${pct(Math.pow(k.chance,1/teams),1)}`:`these spots have covered ${pct(c.rate,1)}`}.</p>`:
    `<p><strong>${k.legs?`${teams} legs at ${esc(odds(price))}`:`Not enough legs for ${teams} teams this week.`}</strong>${k.legs?'':` ${plural(k.available,'game')} ${k.available===1?'has':'have'} a leg in these spots.`}</p>`+
      (k.legs?`<ul>${k.legs.map(l=>`<li>${esc(l.text)} → <strong>${esc(l.teased)}</strong> <span class="muted">${esc(gameName(l.game,'nfl'))}</span></li>`).join('')}</ul>${slipTicket(k.legs.map(l=>({...teaserBet(l),label:l.text})),{books:['DraftKings','Fanatics'],name:'set of legs',note:'The slip opens with the normal spreads. Choose Teaser, 6 points, on the slip before you place it.'})}<p>Chance every leg covers: ${pct(k.chance,1)}. Expected return ${signed(k.ev)}, or ${signed(k.evLow)} if the true rates are at the low end of their ranges.</p>`:'');
  const rows=legs.map(l=>[cell(esc(gameName(l.game,'nfl')),'left'),cell(`<strong>${esc(l.text)}</strong> → ${esc(l.teased)} ${bet(teaserBet(l))}`,'left'),...['y2010','y2018','y2022'].map(y=>rate(l.record[y].rate)+` <span class="tiny">(${l.record[y].n})</span>`)]);
  return head+`<p class="subtle">${esc(t.week)} · updated ${esc(stamp(t.updated))}. A 6-point teaser moves each line 6 points in your favor. This page lists only the two spots that cross both 3 and 7, the most common NFL margins: underdogs of 1.5 to 2.5 and favorites of 7.5 to 8.5. They have covered ${pct(c.rate,1)} of the time since 2018 (${c.n} legs) and ${pct(recent.rate,1)} since 2022 (${recent.n}).</p>`+
    (t.spots?`<p class="callout"><strong>The underdogs have done better.</strong> Since 2018 they covered ${pct(spots.dogs.rate,1)} (${spots.dogs.n} legs) and the favorites ${pct(spots.favorites.rate,1)} (${spots.favorites.n}). Since 2022 it is ${pct(t.spots.dogs.y2022.rate,1)} and ${pct(t.spots.favorites.y2022.rate,1)}. Part of that gap may be luck, but a two-team teaser at −135 needs 75.8% a leg. Tickets below take underdogs first.</p>`:'')+
    box('Check your price',tools(select('Teams','teaserTeams',[2,3,4,5,6].map(n=>[String(n),n+' teams']),String(teams))+`<label class="field">Your book’s price <input type="text" name="teaser-price" data-field="teaserPrice" value="${esc(S.f.teaserPrice??'')}" placeholder="${esc(odds((t.prices||TEASER_PRICES)[teams]))}" autocomplete="off" size="7"></label>`)+
      (S.f.teaserPrice&&!usable?'<p role="alert">Enter American odds such as −120 or +160. Showing DraftKings’ listed price for now.</p>':'')+verdict+
      `<p class="tiny">${esc(t.source)} Teasers cannot be mixed with straight legs, and a push drops the ticket one level. Chances assume the games are independent.</p>`)+
    box('Legs in these spots',legs.length?table(['Game','Leg → teased','Since 2010','Since 2018','Since 2022'],rows,{cls:'compact'}):empty('No game left this week has a line in these spots.'),
      'How often this exact line covered its teased number, home or road, with a similar total. Games in brackets.')+
    `<p class="tiny">Until December 22 this page rated legs Strong, OK or Avoid from their own past record. In a week-by-week test from 2018 the Strong legs covered less than a two-team ticket needs, so those ratings are gone. This is a backtest, not a forward test.</p>`;
}

// ---- NFL Prop Pattern
export function propPatternPage(d){
  const head='<h1>NFL Prop Pattern</h1>';
  const p=d?.pattern;
  if(!p)return head+box('',empty('The prop board has not been published yet.'));
  const after=x=>x.after??x.chance-x.breakeven,rows=p.picks.map(x=>[cell(esc(x.player),'left'),esc(x.market),esc(x.side+' '+x.line),esc(gameName(x.game,'nfl')),bet({sport:'nfl',player:x.player,market:x.market,side:x.side,line:x.line,day:x.date,game:x.game,book:'Kalshi',price:x.price}),pct(x.fair,1),pct(x.chance,1),cell(signed(after(x)*100,1),after(x)>0?'good heat':'')]);
  const r=p.record,record=r?box('Forward test',`<p>${r.n?`<strong>${r.won} of ${r.n}</strong> graded plays hit (${pct(r.hit,1)}), against ${pct(r.paid,1)} paid with the fee: they won ${moreTimes(r.edge)} than needed${r.low==null?'':` (likely range ${signed(r.low*100,1)} to ${signed(r.high*100,1)})`}.`:'No play has been graded yet.'} ${r.pending} waiting on results.</p>
    <p class="subtle">The rule was frozen on ${esc(dateLabel(r.since,true))}. Each play is logged once, at the first price that qualified, and ${r.n>=r.decision?`at ${r.decision} graded plays the rule ${esc(r.verdict)}.`:`the verdict comes at ${r.decision} graded plays.`}</p>`):'';
  const behind=patternBehind(r)?`<p class="callout"><strong>This rule is losing its forward test.</strong> Its plays have won less often than their prices needed, so they no longer appear on Best Bets or in the Payout Builder. They stay here only so the test can finish.</p>`:'';
  const notes=Object.entries(p.evidence).map(([k,v])=>`<li><strong>${esc(k==='Passing'?'Passing yards':'Rush attempts')}:</strong> ${esc(v.note)}</li>`).join('');
  return head+`<p class="subtle">Kalshi prices captured ${esc(stamp(p.capturedAt))}. In GOING’s graded NFL prop legs through mid-December, two kinds of line looked slightly mispriced, and the pattern held on later weeks of that sample. This board lists the main line of each player’s rush attempts and passing yards, with the market’s chance with its margin removed, GOING’s calibrated chance (the market’s chance moved by the pattern, then shrunk 25% back toward the market as a safety margin) and the gap.</p>`+behind+record+
    `<p class="callout"><strong>Why it is being tested.</strong> About five weeks of data, one season, and the pattern was found by looking, not pre-registered. The gaps in the table are estimates, not a proven edge. Use Kalshi’s price as a reference and bet only where DraftKings or Fanatics offer the same price or better. Check the player is active and in his usual role first: a backup running back or a quarterback on a short leash breaks the pattern.</p>`+
    box('Plays',rows.length?table(['Player','Market','Bet','Game','Kalshi price','Market chance','GOING chance','Extra wins the rule expected (per 100)'],rows,{cls:'compact',cards:'TssmPmmS'}):empty('No plays: the prop board has no rush-attempt or passing-yard lines where GOING’s chance is 4% or more above the market’s right now. Kalshi posts NFL props on game morning.'),'Only lines priced between −200 and +150 where GOING’s chance is at least 4% above the market’s are shown. The last column subtracts what you pay: the price plus Kalshi’s fee, rounded up to a cent per contract as when the test began.')+
    box('What the record shows',`<ul>${notes}</ul><p class="tiny">Recalibration: logit(chance) = 1.45 × logit(market) ${Object.entries(p.offsets).map(([k,v])=>`${v>0?'+':'−'} ${Math.abs(v)} for ${k==='Passing'?'passing-yard':'rush-attempt'} Overs`).join(', ')}.</p>`);
}

// ---- Parlay Builder (replaces the first Payout Builder, which priced legs from archived quotes)
export const payoutPage=d=>parlayBuilderPage(d);
