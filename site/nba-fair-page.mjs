// Fair Price Calibration: how the NBA prop model's probabilities hold up out of sample, against DraftKings' no-vig
// price, and what betting its edges would have returned. Numbers: site/nba-fair-evidence.mjs (research/fair-price).
import {box,card,grid,table,cell,esc} from './ui.mjs';
import {pct,round} from './math.mjs';
import {nbaFairEvidence as E} from './nba-fair-evidence.mjs';

const range=r=>r?`${r[0]} to ${r[1]}`:'—';
const pp=(x,d=1)=>x==null?'—':pct(x,d);

// Reliability chart as an inline SVG: predicted chance (x) against how often it happened (y), 20% to 80%.
function reliabilityChart(series){
  const W=360,H=300,pad=36,lo=.2,hi=.8,sx=x=>pad+(x-lo)/(hi-lo)*(W-pad-10),sy=y=>H-pad-(y-lo)/(hi-lo)*(H-pad-10);
  const ticks=[.2,.3,.4,.5,.6,.7,.8];
  const grid=ticks.map(t=>`<line x1="${sx(t)}" y1="${sy(lo)}" x2="${sx(t)}" y2="${sy(hi)}" stroke="currentColor" opacity=".12"/><line x1="${sx(lo)}" y1="${sy(t)}" x2="${sx(hi)}" y2="${sy(t)}" stroke="currentColor" opacity=".12"/>`+
    `<text x="${sx(t)}" y="${H-pad+16}" text-anchor="middle" font-size="11" fill="currentColor">${t*100}%</text><text x="${pad-6}" y="${sy(t)+4}" text-anchor="end" font-size="11" fill="currentColor">${t*100}%</text>`).join('');
  const lines=series.map(({name,points,color})=>{
    const pts=points.filter(([p,o])=>p>=lo&&p<=hi&&o>=lo&&o<=hi);
    return `<polyline fill="none" stroke="${color}" stroke-width="2" points="${pts.map(([p,o])=>sx(p)+','+sy(o)).join(' ')}"/>`+
      pts.map(([p,o,n])=>`<circle cx="${sx(p)}" cy="${sy(o)}" r="${Math.max(2.5,Math.min(7,Math.sqrt(n)/6))}" fill="${color}"><title>${esc(name)}: predicted ${pp(p)}, happened ${pp(o)} (${n} lines)</title></circle>`).join('');
  }).join('');
  const legend=series.map(({name,color},i)=>`<text x="${pad+8}" y="${18+i*16}" font-size="11" fill="${color}">● ${esc(name)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Reliability chart: predicted chance against how often it happened" style="width:100%;max-width:440px;height:auto">${grid}`+
    `<line x1="${sx(lo)}" y1="${sy(lo)}" x2="${sx(hi)}" y2="${sy(hi)}" stroke="currentColor" stroke-dasharray="4 4" opacity=".5"/>${lines}${legend}`+
    `<text x="${(W+pad)/2}" y="${H-4}" text-anchor="middle" font-size="11" fill="currentColor">Predicted chance of Over</text></svg>`;
}

// Forward tests (research/fair-price/PREREG.md), committed weekly by .github/workflows/fair-price-forward.yml.
// They go to their own branch; the copy on main is from before that branch existed.
const FORWARD=['forward-results/fair-price','main/research/fair-price'].map(p=>'https://raw.githubusercontent.com/daboli69/GOING/'+p+'/forward_results.json');
let forward=null,asked=false;
function forwardHtml(){
  if(!forward)return '<p class="tiny">Loading the forward test… If this does not clear, the test has not produced results yet (see below).</p>';
  const f=forward,mark=x=>x?'Pass':f.ready?'Fail':'Not ready';
  if(!f.lines)return `<p><strong>The forward test has not scored any slates yet.</strong> It started ${esc(f.start)} and is scored by a weekly job (Tuesdays); results count once 30 slates are in, so the first read is weeks away. Until then this page’s chances are research, not a verified edge.</p>`;
  const f3=Object.entries(f.F3||{});
  return `<p>${f.lines.toLocaleString()} lines over ${f.slates} slates since ${esc(f.start)}${f.ready?'':' (results count once 30 slates are in)'}.</p>`+table(['Test','Result','95% interval','Status'],[
    ['F1 · model minus market, log loss',f.F1?.model_minus_market,range(f.F1?.interval),mark(f.F1?.pass)],
    ['F2 · recalibrated slope',f.F2?.slope,range(f.F2?.interval),mark(f.F2?.pass)],
    ...f3.map(([th,v])=>[`F3 · return betting model edges ≥ ${pp(+th,0)} (${v.bets} bets)`,v.roi==null?'—':pct(v.roi,1),range(v.interval),mark(v.pass)]),
    ['F4 · DraftKings no-vig slope',f.F4?.slope,range(f.F4?.interval),mark(f.F4?.pass)]]);
}
function loadForward(){
  if(asked)return;asked=true;
  const read=url=>fetch(url,{cache:'no-store'}).then(r=>r.ok?r.json():null);
  read(FORWARD[0]).then(x=>x||read(FORWARD[1])).then(x=>{forward=x||{start:'2026-12-15',lines:0};
    const el=document.getElementById('fair-forward');if(el)el.innerHTML=forwardHtml();}).catch(()=>{});
}

export function fairPricePage(){
  loadForward();
  const w=E.walkForward;
  const verdict=E.minimumEdge==null?'No edge size was profitable out of sample, so the model sets fair prices but does not produce bets.':
    `Edges of at least ${pct(E.minimumEdge,1)} were profitable out of sample.`;
  const summary=table(['Probability','Lines','Log loss','Brier','Calibration slope (1 = calibrated)','Intercept'],[
    ['Model, raw (no market inputs)',E.lines,E.raw.log_loss,E.raw.brier,`${E.raw.slope} <small>(${range(E.raw.slope_interval)})</small>`,`${E.raw.intercept} <small>(${range(E.raw.intercept_interval)})</small>`],
    ['Model, recalibrated (walk-forward)',w.lines,w.logLoss.recalibrated_model,'—',w.slope,'—'],
    ['DraftKings no-vig',E.lines,E.market.log_loss,E.market.brier,`${E.market.slope} <small>(${range(E.market.slope_interval)})</small>`,`${E.market.intercept} <small>(${range(E.market.intercept_interval)})</small>`]]);
  const rel=rows=>table(['Predicted','Happened','Lines','Gap 95% interval'],rows.map(([p,o,n,g])=>[pp(p),pp(o),n,
    cell(`${(g[0]*100).toFixed(1)} to ${(g[1]*100).toFixed(1)} per 100`,g[0]>0||g[1]<0?'bad heat':'')]));
  const stats=table(['Stat','Lines','Model log loss','Market log loss','Model slope','Market slope','Recalibration map'],Object.entries(E.byStat).map(([s,v])=>
    [s,v.n,v.rawLogLoss,v.marketLogLoss,`${v.rawSlope} <small>(${range(v.rawSlopeInterval)})</small>`,v.marketSlope,E.map[s]?`a ${E.map[s].a}, b ${E.map[s].b}`:'—']));
  const bt=table(['Minimum model edge','Bets','Average claimed edge','Return per unit','95% interval'],w.backtest.map(([th,n,claim,roi,ci])=>
    [pp(th,0),n,pp(claim),cell((roi>=0?'+':'')+pct(roi,1),roi<0?'bad heat':'good heat'),`${(ci[0]*100).toFixed(1)}% to ${(ci[1]*100).toFixed(1)}%`]));
  return box('Fair Price Calibration',
    `<p class="lede">A projection is only useful once it becomes a probability and a fair price, and that probability has to hold up on games the model never saw. This page checks the GOING UP prop model against ${E.lines.toLocaleString()} DraftKings two-sided main lines from ${esc(E.dates[0])} to ${esc(E.dates[1])}.</p>`+
    `<p><b>${esc(verdict)}</b> The model's raw probabilities were far too confident at the book's lines (slope ${E.raw.slope}: sides it priced near ${pp(E.rawReliability[1][0],0)} won ${pp(E.rawReliability[1][1],0)}). Recalibrating on earlier dates fixes most of that (slope ${w.slope}), but the recalibrated model is still ${w.minusMarket.mean} log loss behind DraftKings' no-vig price (interval ${range(w.minusMarket.interval)}). DraftKings' own no-vig price is too cautious (slope ${E.market.slope}): its 55 to 60% sides won about 61%.</p>`,
    'Model: minutes and per-minute rates from box scores, negative binomial distribution, fit on 2023-2024 and tuned on 2025. Market: both sides of the same DraftKings line with the margin removed in proportion. Intervals resample whole dates. These lines were also scored once for Test B (docs/handoff/VALIDATION-RESULTS.md); the forward test uses games from 2026-12-15 on.')+
    grid(2,[card('Reliability: predicted against what happened',reliabilityChart([
        {name:'Model, raw',color:'#e4572e',points:E.rawReliability},{name:'DraftKings no-vig',color:'#2e86de',points:E.marketReliability}])),
      card('Accuracy',summary)])+
    grid(2,[card('Model, raw: by predicted chance',rel(E.rawReliability)),card('DraftKings no-vig: by predicted chance',rel(E.marketReliability))])+
    card('By stat',stats)+
    card('Betting the recalibrated model at DraftKings prices (walk-forward, '+esc(w.dates[0])+' to '+esc(w.dates[1])+')',bt+
      '<p class="tiny">Each line takes the side with the larger expected profit at the listed price. Flat one-unit stakes. A minimum edge is only set when its whole interval is above zero.</p>')+
    card('Forward test: games from 2026-12-15 on (pre-registered)',`<div id="fair-forward">${forwardHtml()}</div>`+
      '<p class="tiny">Registered before any of these games were scored: research/fair-price/PREREG.md. If betting model edges of at least 2% or 5% returns more than zero across its whole interval, that size becomes the published minimum edge.</p>');
}
