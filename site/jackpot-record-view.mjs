import {box,empty,esc,table,cell} from './ui.mjs';
import {american,pct,round} from './math.mjs';

const odds=price=>Number(price)>0?'+'+Number(price):String(price);

// Shows how jackpot estimates held up on graded legs, and replays recent slates with the current method.
export function jackpotRecordBox(record,{sport}){
  const r=record?.[sport];
  if(!r?.calibration)return box('Track Record',empty('The graded record is not available yet.'));
  const {calibration:c,replay,record:now,previous}=r;
  const nfl=sport==='nfl';
  const legName=leg=>nfl?leg.name+' TD':leg.name+' '+leg.stat+' Over '+leg.line;
  const intro='<p class="subtle">'+esc(`${c.n.toLocaleString('en-US')} graded ${nfl?'Anytime TD':'player prop'} legs from GOING’s trackers. `+
    `The jackpot now estimates each leg from the ${nfl?'Kalshi':'Kalshi or DraftKings'} price with a small margin removed. `+
    `The previous estimate came from ${nfl?'the TD model':'season hit rates pulled toward 50%'}. `+
    `Lower log loss is better: ${c.market.logLoss.toFixed(3)} for the price-based estimate against ${c.model.logLoss.toFixed(3)} for the previous one.`)+'</p>';
  const bands=table(['Estimated chance','Legs','Price-based estimate','Previous estimate','Actual hit rate'],c.bands.map(b=>[
    esc(b.label),b.n.toLocaleString('en-US'),pct(b.market,1),cell(pct(b.model,1),Math.abs(b.model-b.actual)>.05?'bad':''),pct(b.actual,1)
  ]),{cls:'compact'});
  const summary='<p class="subtle">'+esc(`Replaying the last ${now.slates} ${nfl?'Sunday slates':'slates'} with the same rules `+
    `(${nfl?'three scorers from three games':'three or more legs, one leg per player stat, cross-game only'}, +2000 or longer on the tracked prices): `+
    `${now.won} of ${now.slates} tickets hit. The price-based estimates added up to ${round(now.expected,1)} expected hits. `+
    `The previous method's tickets went ${previous.won} of ${previous.slates} and claimed ${round(previous.expected,1)} expected hits.`)+'</p>'+
    (r.sets?.current?.slates?'<p class="subtle">'+esc(`Four-ticket sets on the same Sundays: the set builder used ${round(r.sets.current.players,1)} different players a Sunday `+
      `and gave an average ${pct(r.sets.current.expected/r.sets.current.slates,1)} chance that at least one ticket hits. It had a winner on ${r.sets.current.won} of ${r.sets.current.slates} Sundays. `+
      `The old top four by hit chance used ${round(r.sets.previous.players,1)} players for ${pct(r.sets.previous.expected/r.sets.previous.slates,1)}, `+
      `with a winner on ${r.sets.previous.won} of ${r.sets.previous.slates}.`)+'</p>':'');
  const slates=replay.length?table(['Date','Ticket','Odds','Estimated chance','Result'],[...replay].reverse().map(day=>[
    esc(day.date),
    cell(day.legs.map(leg=>`${leg.hit?'✓':'✗'} ${esc(legName(leg))} <small class="muted">${esc(odds(leg.price))}</small>`).join('<br>'),'player-cell'),
    american(1/day.decimal),pct(day.chance,1),cell(day.won?'Hit':'Miss',day.won?'good':'bad')
  ]),{cls:'compact'}):empty('No past slate had enough graded legs to replay.');
  const note=nfl?'Fanatics prices are not archived, so the replay uses Kalshi prices for both the odds and the estimate.':
    'Fanatics prices are not archived, so the replay uses tracked Kalshi and DraftKings prices for both the odds and the estimate.';
  return box('Track Record',intro+bands+summary+slates,
    note+' At +2000 any ticket hits about 1 time in 21 before the book’s margin, so expect long losing runs.');
}

// GOING UP Suggested Parlays: graded pool decisions against their prices.
export function poolRecordBox(record){
  const r=record?.nbaPool;
  if(!r?.groups?.length)return box('Track Record',empty('The graded record is not available yet.'));
  const rows=r.groups.map(g=>[esc(g.label),g.n.toLocaleString('en-US'),pct(g.hit,1),pct(g.price,1),pct(g.estimate,1),
    cell(pct(g.model,1),Math.abs(g.model-g.hit)>.05?'bad':''),cell((g.roi>=0?'+':'')+pct(g.roi,1),g.roi>=0?'good':g.roi<=-.03?'bad':'')]);
  return box('Track Record','<p class="subtle">'+esc(`Graded legs from ${r.from} through ${r.through}. Return per bet is the average profit or loss on a one-unit single at the tracked price. `+
    `Estimated hit chance now comes from the price; the season hit-rate estimate it replaced is shown for comparison.`)+'</p>'+
    table(['Legs','Count','Actually hit','Price implied','Estimated chance','Old hit-rate estimate','Return per bet'],rows,{cls:'compact'}),
    'Every leg gets a decision when GOING checks prices. Ticket legs since '+r.change+' use the −190 to −700 price window. Small samples swing a lot, so give the new rows a few weeks.');
}
