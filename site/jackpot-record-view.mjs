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
    `The previous method's tickets went ${previous.won} of ${previous.slates} and claimed ${round(previous.expected,1)} expected hits.`)+'</p>';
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
