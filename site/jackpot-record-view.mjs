import {box,empty,esc,table,cell} from './ui.mjs';
import {american,pct,round} from './math.mjs';
import {playersBaseline} from './jackpot-players-record.mjs';
import {tdFirstRound} from './jackpot-forward.mjs';
import {goingAccuracy} from './nba-jackpot-players.mjs';

const odds=price=>Number(price)>0?'+'+Number(price):String(price);

// Shows how jackpot estimates held up on graded legs, and replays recent slates with the current method.
export function jackpotRecordBox(record,{sport}){
  const r=record?.[sport];
  if(!r?.calibration)return box('Track Record',empty('The graded record is not available yet.'));
  const {calibration:c,replay,record:now,previous}=r;
  const nfl=sport==='nfl';
  const legName=leg=>nfl?leg.name+' TD':leg.name+' '+leg.stat+' Over '+leg.line;
  const intro='<p class="subtle">'+esc(`${c.n.toLocaleString('en-US')} graded ${nfl?'Anytime TD':'player prop'} legs from GOING’s trackers. `+
    `The jackpot now estimates each leg from the ${nfl?'Kalshi':'Kalshi or DraftKings'} price${nfl?'':' with a small margin removed'}. `+
    `The previous estimate came from ${nfl?'the TD model':'season hit rates pulled toward 50%'}. `+
    `Lower log loss is better: ${c.market.logLoss.toFixed(3)} for the price-based estimate against ${c.model.logLoss.toFixed(3)} for the previous one.`)+'</p>';
  const bands=table(['Estimated chance','Legs','Price-based estimate','Previous estimate','Actual hit rate'],c.bands.map(b=>[
    esc(b.label),b.n.toLocaleString('en-US'),pct(b.market,1),cell(pct(b.model,1),Math.abs(b.model-b.actual)>.05?'bad':''),pct(b.actual,1)
  ]),{cls:'compact'});
  const summary='<p class="subtle">'+esc(`Replaying the last ${now.slates} ${nfl?'Sunday slates':'slates'} with the same rules `+
    `(${nfl?'three scorers from three games':'three or more legs, one leg per player stat, cross-game only'}, ${nfl?'+1000':'+2000'} or longer on the tracked prices): `+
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
  const note=nfl?'Until GOING’s Fanatics price archive has graded games, the replay uses Kalshi prices for both the odds and the estimate.':
    'Fanatics prices are not archived, so the replay uses tracked Kalshi and DraftKings prices for both the odds and the estimate.';
  return box('Track Record',intro+bands+summary+slates+(nfl&&r.forward?forwardTests(r.forward):'')+(nfl?'':playersSection(record.nbaPlayers)),
    note+(nfl?' At +1000 any ticket hits about 1 time in 11':' At +2000 any ticket hits about 1 time in 21')+' before the book’s margin, so expect long losing runs.');
}

// Forward tests written down before the games they grade. Pass rules are in jackpot-forward.mjs.
function forwardTests(f){
  const a=tdFirstRound, tone=status=>status==='Pass'?'good':status==='Fail'?'bad':'';
  const ratio=x=>x==null?'—':x.toFixed(2);
  const num=x=>x==null?'—':x.toFixed(3);
  const rows=[
    ['TD chances: the Kalshi price',`${f.legs.n} legs, ${f.legs.games??0} games`,f.legs.n?`Estimated ${pct(f.legs.mean,1)}, actual ${pct(f.legs.actual,1)}${f.legs.low==null?'':` (off by ${(100*f.legs.low).toFixed(1)} to ${(100*f.legs.high).toFixed(1)} scorers per 100)`}`:'—',
      'Within 2 scorers per 100, 600+ legs and 40+ games',f.legs.status],
    ['Players scoring together',`${f.sameGame.teammates.n} teammate pairs`,f.sameGame.teammates.n?
      `Teammates ${ratio(f.sameGame.teammates.ratio)} (model ${ratio(f.sameGame.teammates.predicted)}), opponents ${ratio(f.sameGame.opponents.ratio)} (model ${ratio(f.sameGame.opponents.predicted)})`:'—',
      'Near the model or inside its range, 600+ pairs and 40+ games',f.sameGame.status],
    ['Four-ticket sets',`${f.sets.n} Sundays`,f.sets.n?`Won ${f.sets.won}, expected ${round(f.sets.expected,1)} (range ${round(f.sets.low,1)}–${round(f.sets.high,1)})`:'—',
      'Inside the range, 12+ Sundays',f.sets.status],
    ['Late price vs early price',`${f.freshness.n} legs`,f.freshness.n?`Brier ${num(f.freshness.late)} within 30 minutes, ${num(f.freshness.early)} at 2 hours`:'—',
      'Late price scores better, 300+ legs',f.freshness.status],
    ['Fanatics vs Kalshi',`${f.fanatics.n} legs`,f.fanatics.n?`Fanatics price ${f.fanatics.gap>=0?'+':''}${pct(f.fanatics.gap,1)} against the Kalshi estimate`:'—',
      'Reported only',f.fanatics.status]];
  return '<h3>Forward tests</h3><p class="subtle">'+esc(`Written down on December 23, 2026, before the games they grade. Only games from ${f.start} count, and the pass rules do not change afterward. `+
    `The first round (${a.start} to ${a.end}) failed: ${a.legs} legs were given ${pct(a.stated,1)} and scored ${pct(a.actual,1)}. Teammates scored together ${a.teammates} times as often as independent players and opponents ${a.opponents}, but with single chances corrected those are ${a.scaledTeammates} and ${a.scaledOpponents}, close to the model.`)+'</p>'+
    table(['Test','Sample','So far','Pass rule','Status'],rows.map(([a,b,c,d,e])=>[esc(a),esc(b),esc(c),esc(d),cell(esc(e),tone(e))]),{cls:'compact'});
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

// GOING's modeled odds against the book's on graded legs: studs, legs meeting the data criteria, everyone else.
export function playersSection(p){
  const b=playersBaseline;
  const base='<p class="subtle">'+esc(`Research baseline, ${b.period} (${b.legs.toLocaleString('en-US')} graded Kalshi Overs): GOING's model alone was less accurate than the price `+
    `(log loss ${b.modelAloneVsPrice.toFixed(4)} higher), and blending it in at a ${Math.round(b.modelWeight*100)}% weight improved on the price by ${Math.abs(b.blendVsPrice).toFixed(4)}. `+
    `Studs and legs meeting the data criteria hit as often as their prices said (${b.studsHitVsPrice.toFixed(3)} and ${b.criteriaHitVsPrice.toFixed(3)} of the price's chance).`)+'</p>';
  const groups=[['Studs',p?.studs],['Meets data criteria',p?.criteria],['Everyone else',p?.others]].filter(([,g])=>g?.n);
  const live=groups.length?table(['Legs','Graded','Actually hit','GOING odds (average)','Book (average)','Closer (log loss)'],groups.map(([label,g])=>[esc(label),g.n.toLocaleString('en-US'),pct(g.hit,1),
      pct(g.model.mean,1),pct(g.book.mean,1),cell(g.model.logLoss<g.book.logLoss?'GOING':'Book','')]),{cls:'compact'}):
    '<p class="subtle">'+esc(`The live record starts with GOING's saved pregame projections from December 17, 2026, and fills in as games are graded`+(p?.days?` (${p.days} days saved so far).`:'.'))+'</p>';
  const A=goingAccuracy, stats=['Threes','Assists','Rebounds','Points'];
  const acc='<p class="subtle">'+esc(`How often legs hit at each GOING percentage, ${A.period} (graded Overs, games the model was not fit to). Closer columns mean more accurate.`)+'</p>'+
    table(['Stat','Legs','GOING said ~10%','~30%','~50%','~70%','~85%','Verdict'],stats.map(st=>[esc(st),A[st].legs.toLocaleString('en-US'),
      ...A[st].bands.map(([said,hit])=>cell(said+'% → hit '+hit+'%',Math.abs(said-hit)>=5?'bad':'')),esc(A[st].rank+': '+A[st].note)]),{cls:'compact'});
  return '<h3>GOING odds against book odds</h3>'+acc+base+live;
}
