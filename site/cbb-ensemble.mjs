// GOING CBB Ensemble Forecasts page. Forecasts are built by scripts/cbb-model-data.mjs (site/data/cbb-model.json)
// and graded by scripts/cbb-record.mjs (site/data/tracker/cbb-record.json).
import {current as S,esc,get,dataURL,today,dateLabel,tools,select,table,box,empty,pct,cell,grid,metric,espnLogo,badge} from './ui.mjs';
import {cbbGap,cbbForwardStart} from './cbb-forward.mjs';

export const cbbEnsembleLoad=async()=>{
  const [feed,record]=await Promise.all([get(dataURL('cbb-model.json'),null),get(dataURL('tracker/cbb-record.json'),null)]);
  return {feed,record};
};
const logo=t=>/^\d+$/.test(t.espn)?`<img class="team-mark" src="${espnLogo('ncaa/500/'+t.espn+'.png')}" alt="" loading="lazy" decoding="async" onerror="this.remove()"> `:'';
const name=t=>`<span class="team-inline">${logo(t)}${esc(t.name)}</span>`;
const tip=iso=>new Date(iso).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const stamp=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
const one=x=>(Math.round(x*10)/10).toFixed(1);
// A home margin as a betting line for the favorite: +6.2 for the home side reads "HOME −6.2".
const line=(g,margin)=>margin==null?'—':Math.abs(margin)<.05?'Pick’em':`${esc(margin>0?g.h.abbr:g.a.abbr)} −${one(Math.abs(margin))}`;
const half=x=>x==null?'—':(Math.round(x*2)/2).toFixed(1);

function gameRows(games){
  return games.map(g=>{
    const f=g.forecast,m=g.market;
    const fav=f.wpH>=.5?g.h:g.a;
    const sGap=m?.spread!=null?f.margin+m.spread:null,tGap=m?.total!=null?f.total-m.total:null;
    const lean=(gap,txt)=>gap==null?cell('—','none'):Math.abs(gap)>=cbbGap?cell(`<strong>${txt}</strong>`,'good heat',`${one(Math.abs(gap))} points from the market`):cell(`<span class="muted">${txt}</span>`,'');
    const sideTxt=sGap==null?'':`${esc(sGap>0?g.h.abbr:g.a.abbr)} ${one(Math.abs(sGap))}`;
    const totTxt=tGap==null?'':`${tGap>0?'Over':'Under'} ${one(Math.abs(tGap))}`;
    return [cell(`${name(g.a)} <span class="muted">${g.neutral?'vs':'at'}</span> ${name(g.h)}`,'left'),
      tip(g.start),
      `${esc(fav.abbr)} ${Math.max(f.wpH,1-f.wpH)>.995?'>99%':pct(Math.max(f.wpH,1-f.wpH))}`,
      line(g,f.margin),
      m?.spread!=null?line(g,-m.spread):'—',
      lean(sGap,sideTxt),
      one(f.total),
      m?.total!=null?half(m.total):'—',
      lean(tGap,totTxt),
      line(g,f.members.torvik),
      line(g,f.members.adj)];
  });
}

// Holdout results from the research (seasons the stack never saw while it was fitted). Spreads and totals are bet
// on the ensemble's side when it is 3+ points from the line, at -110.
const holdout=[
  ['2024-25',5764,'11.19 / 11.36','0.525 / 0.528','51.3% of 950','56.8% of 833','49.6% of 1,640','54.0% of 1,474'],
  ['2025-26',5752,'11.26 / 11.52','0.528 / 0.539','50.5% of 1,125','54.2% of 862','49.9% of 1,808','56.5% of 1,552'],
  ['2026-27 to Dec. 9',1702,'11.74 / 12.00','0.485 / 0.492','50.3% of 441','55.2% of 466','53.0% of 630','53.5% of 493']];

function recordBox(rec){
  if(!rec)return box('Forward tests',empty('The record starts with games on '+dateLabel(cbbForwardStart,true)+'.'));
  const s=rec.spread||{},t=rec.total||{},g=rec.games||{};
  const fig=(x)=>x.n?`${x.wins}–${x.losses}${x.pushes?'–'+x.pushes:''}`:'—';
  const roi=x=>x.n?`${x.roi>=0?'+':''}${(x.roi*100).toFixed(1)}% (95%: ${(x.lo*100).toFixed(1)} to ${(x.hi*100).toFixed(1)})`:'No bets yet';
  const moved=x=>x.n?`Line moved toward the model ${x.toward}, away ${x.away}`:'';
  const tests=table(['Test','Needs','Sample','Result'],(rec.tests||[]).map(x=>[cell(esc(x.name),'left'),esc(x.need),x.n.toLocaleString('en-US'),
    x.done?(x.pass?cell('Passed','good heat'):cell('Not passed','bad heat')):cell('Collecting','none')]));
  return box('Forward tests',
    `<p class="subtle">Games from ${dateLabel(rec.start,true)}. Bets are graded at the line shown beside the forecast the first time the site published it, at its listed price (−110 when none was listed).</p>`+
    grid(4,[metric('Graded games',(g.n||0).toLocaleString('en-US'),g.accuracy!=null?pct(g.accuracy,1)+' favorites won':''),
      metric('Spread record',fig(s),roi(s)),metric('Total record',fig(t),roi(t)),
      metric('Winner log loss',g.ll!=null?g.ll.toFixed(4):'—',g.mktLl!=null?'Market '+g.mktLl.toFixed(4):'')])+
    (s.n||t.n?`<p class="tiny">${esc([moved(s)&&'Spreads: '+moved(s),moved(t)&&'Totals: '+moved(t)].filter(Boolean).join('. '))}.</p>`:'')+tests,
    'Each test was set before the first graded game. A test is judged once it reaches its sample size.');
}

export function cbbEnsemblePage(){
  const head=`<h1>Ensemble Forecasts <span class="muted">· CBB</span></h1>`;
  const {feed,record}=S.data||{};
  if(!feed)return head+box('',empty('The CBB ensemble has not been published yet.'));
  const withF=feed.games.filter(g=>g.forecast);
  const dates=[...new Set(withF.map(g=>g.date))].sort();
  const day=S.f.cbbEnsembleDay=dates.includes(S.f.cbbEnsembleDay)?S.f.cbbEnsembleDay:dates.includes(today)?today:dates[0];
  const games=withF.filter(g=>g.date===day);
  const meta=`<p class="subtle">Updated ${esc(stamp(feed.updated))}. <a href="https://barttorvik.com/">Barttorvik</a> results through ${esc(dateLabel(feed.torvik.through,true))}${feed.torvik.stale?' (cached copy)':''}. Lines from ESPN’s sportsbook feed.</p>`;
  const controls=dates.length?tools(select('Day','cbbEnsembleDay',dates.map(d=>[d,dateLabel(d,true)]))):'';
  const how='Four models feed one forecast: Barttorvik’s T-Rank line, GOING’s adjusted efficiency (a KenPom-style opponent-adjusted offense, defense and tempo), a margin Elo, and gradient-boosted trees over four-factor and schedule features. A stacked regression weighs them, leaning more on Torvik early in the season. Lines are for the favorite. Gap is how far the ensemble sits from the market, toward the team or side shown; gaps of 3 points or more are bold.';
  const board=games.length?table(['Game','Tip (ET)','Win chance','Ensemble line','Market line','Spread gap','Ensemble total','Market total','Total gap','Torvik line','Adj. efficiency line'],gameRows(games),{sort:'cbb-ensemble',cls:'compact'})
    :empty('No forecasts for this day.');
  const unpriced=feed.games.filter(g=>g.date===day&&!g.forecast).length;
  const ratings=table(['Rank',{t:'Team',cls:'left'},'Net','Offense','Defense','Tempo','Games'],feed.ratings.slice(0,40).map((r,i)=>[i+1,cell(esc(r.team),'left'),(r.net>0?'+':'')+r.net.toFixed(1),r.off.toFixed(1),r.def.toFixed(1),r.tempo.toFixed(1),r.gp]),{sort:'cbb-ratings',cls:'compact'});
  const research=table(['Season','Games','Margin error: market / ensemble','Log loss: market / ensemble','Spread at close, 3+ gap','Spread at open, 3+ gap','Total at close, 3+ gap','Total at open, 3+ gap'],
    holdout.map(r=>[cell(r[0],'left'),r[1].toLocaleString('en-US'),...r.slice(2)]),{cls:'compact'});
  return head+meta+controls+
    box(`Forecasts, ${esc(dateLabel(day,true))}`,board+(unpriced?`<p class="tiny">${unpriced} more ${unpriced===1?'game has':'games have'} no forecast, mostly against non-Division I teams that Barttorvik does not rate.</p>`:''),how)+
    recordBox(record)+
    box('What the research found',
      `<p>The ensemble is more accurate than Torvik’s line alone on margins, totals and winners in every holdout season. It does not beat the closing line: against the close it is right about half the time on spreads and totals, short of the 52.4% needed at −110.</p>`+
      `<p>Against opening lines it won 55.4% of 2,161 spreads with a 3+ point gap. A model audit found that result does not hold up. It depends on Torvik’s pregame line, which is published close to tip-off and may already reflect information the opening line lacked. With every input lagged two days and Torvik’s line left out, the hit rate fell to 52.7% of 3,621 bets (95% range 51.1–54.3%), about break-even at −110. On games where the line barely moved (1.5 points or less) it was 51–54% by season. The 2024-25 holdout was also used while tuning. So the opening-line result is not evidence of an edge. The forward tests grade the line shown when the forecast was first published.</p>`+research,
      'Margin error is root mean squared error in points. Log loss is for game winners, against the de-vigged closing moneyline. Each season was forecast by a stack fitted only on earlier seasons.')+
    box('Team ratings',`<p class="subtle">GOING adjusted efficiency: points per 100 possessions against an average Division I opponent on a neutral floor, with recent games weighted more. Net is offense minus defense.</p>`+ratings)+
    box('March Madness',`<p>Bracket forecasts start after Selection Sunday in March: every tournament game priced with the same ensemble on a neutral floor, and each team’s chance to reach each round from 100,000 simulated brackets.</p>`);
}
