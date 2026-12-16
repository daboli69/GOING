// Source Tracker page: outside picks graded on results, closing line value and calibration (data/tracker/sources.json,
// built by scripts/source-tracker.mjs from a published Google Sheet). Grading: site/source-tracker-core.mjs.
import {current as S,box,card,table,cell,esc,tools,toggles,action} from './ui.mjs';
import {pct,round} from './math.mjs';
import {readSnapshot} from './pro-refresh.mjs';
import {scorecardsSection} from './source-scorecards-view.mjs';

let report=null, scorecards=null;
export async function sourcesLoad(){[report,scorecards]=await Promise.all([readSnapshot('tracker/sources.json',20000).catch(()=>null),readSnapshot('source-scorecards.json',20000).catch(()=>null)]);}
const outside=()=>{S.f.scSource??='All sources';return scorecardsSection(scorecards,S.f.scSource);};

const sgn=(x,d=1)=>x==null?'—':(x>=0?'+':'')+pct(x,d);
const iv=r=>r?`${(r[0]*100).toFixed(1)}% to ${(r[1]*100).toFixed(1)}%`:'more dates needed';
const rec=s=>`${s.record.W}-${s.record.L}${s.record.P?'-'+s.record.P:''}`;
const clvCell=s=>s.clv==null?'—':cell(sgn(s.clv)+'<br><small>'+s.clvPicks+' with a close · beat it '+pct(s.beatClose,0)+'</small>',
  s.clvInterval&&s.clvInterval[0]>0?'good heat':s.clvInterval&&s.clvInterval[1]<0?'bad heat':'','Closing line value: expected profit per unit at the price taken, if the closing no-vig chance were true');
const roiCell=s=>s.roi==null?'—':cell(sgn(s.roi)+'<br><small>'+iv(s.roiInterval)+'</small>',s.roiInterval&&s.roiInterval[0]>0?'good heat':s.roiInterval&&s.roiInterval[1]<0?'bad heat':'');

function setup(){
  return box('Source Tracker',`<p class="lede">Track any account's picks in a Google Sheet and GOING grades them: results, return per unit, and closing line value, which shows skill within weeks while win-loss records take seasons. A source that reliably loses to the close is useful too.</p>`+
    `<p>No sheet is connected yet. Setup takes about two minutes: see <a href="https://github.com/daboli69/GOING/blob/main/docs/source-tracker.md" target="_blank" rel="noopener">docs/source-tracker.md</a>.</p>`);
}

export function sourcesPage(){
  if(!report?.configured)return outside()+setup();
  const view=S.f.sourceSplit||'Market', name=S.f.source||null;
  const rows=report.sources.map(x=>{const s=x.summary;return [
    `<button class="link" type="button" ${action('source',x.name)}>${esc(x.name)}</button>`,s.picks,rec(s),(s.units>=0?'+':'')+round(s.units)+'u',roiCell(s),
    s.winRate==null?'—':pct(s.winRate,1)+'<br><small>price implied '+pct(s.expectedWinRate,1)+'</small>',clvCell(s),
    s.statedVsHit?`${pct(s.statedVsHit.stated,1)} stated · ${pct(s.statedVsHit.hit,1)} hit<br><small>Brier ${round(s.brier,3)} vs price ${round(s.brierAtPrice,3)}</small>`:'—'];});
  const pick=name&&report.sources.find(x=>x.name===name);
  const detail=pick?card(esc(pick.name)+' · by '+esc(view.toLowerCase()),tools(toggles(Object.keys(pick.splits),'sourceSplit'))+
    table([view,'Picks','Record','Return','Win rate','Closing line value'],pick.splits[view].map(g=>[esc(g.group),g.picks,rec(g),roiCell(g),
      g.winRate==null?'—':pct(g.winRate,1)+'<br><small>implied '+pct(g.expectedWinRate,1)+'</small>',clvCell(g)]))+
    '<p class="tiny">Splits are for looking, not concluding: with many sources and many splits, some will look strong by chance. Register a pattern first; it is judged only on picks after that date.</p>'):'';
  const pats=report.patterns.length?table(['Pattern','Registered','Before (looking)','After registration','Status'],report.patterns.map(p=>[
    esc(p.id+' · '+(p.claim==='fade'?'fade ':'follow ')+(p.source||'any source')+' · '+Object.values(p.filter||{}).join(' · ')),esc(p.registered),
    `${p.evidenceBefore.picks} picks · CLV ${sgn(p.evidenceBefore.clv)}`,`${p.after.picks} picks · CLV ${sgn(p.after.clv)} (${iv(p.after.clvInterval)})`,esc(p.status)])):
    '<p>No patterns registered yet. Add one to research/sources/patterns.json with today’s date; only later picks count.</p>';
  const recent=table(['Date','Source','Pick','Price','Result','Close (no-vig)','CLV'],report.recent.slice(0,60).map(r=>[esc(r.date),esc(r.source),
    esc([r.sport,r.player,r.market,r.side,r.line].filter(x=>x!=null&&x!=='').join(' · ')),esc(r.price)+(r.book?' <small>'+esc(r.book)+'</small>':''),
    r.result?cell(r.result+(r.actual!=null?' <small>('+r.actual+')</small>':''),r.result==='W'?'good heat':r.result==='L'?'bad heat':''):'Open',
    r.closeFair==null?'—':pct(r.closeFair,1)+'<br><small>'+esc(r.closeSource)+'</small>',r.clv==null?'—':sgn(r.clv)]));
  return outside()+box('Source Tracker',`<p class="lede">${report.picks} picks from ${report.sources.length} sources, graded on results and on the closing line. Updated ${esc(new Date(report.generated).toLocaleString())}.</p>`,
      'Closing line value: the closing price on both sides with the margin removed, then the expected profit per unit at the price the source posted. NBA player props close at DraftKings’ last pregame price on the same line (GOING UP leg tracker); other markets use the closing prices typed into the sheet. Intervals resample whole dates.')+
    card('Sources',table(['Source','Picks','Record','Units','Return per unit','Win rate','Closing line value','Stated chances'],rows))+detail+
    card('Registered patterns',pats)+card('Recent picks',recent);
}

export function sourcesAction(act,v){
  if(act==='source'){S.f.source=S.f.source===v?null:v;return true;}
  return false;
}
