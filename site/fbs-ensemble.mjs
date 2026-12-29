// GOING FBS Ensemble Forecasts page. Built by scripts/fbs-v2.py (play-by-play model, research/fbs-v2) and
// scripts/fbs-ensemble.mjs (site/data/college/fbs-ensemble.json: v2 forecasts, v1 beside them, weather, the early-line
// forward test and the research results). Trend notes come from the FBS Trends file.
import {current as S,esc,get,dataURL,today,dateLabel,tools,select,table,box,empty,pct,cell,grid,metric,espnLogo,badge} from './ui.mjs';
import {FBS_GAP,FBS_FORWARD_N} from './fbs-forward.mjs';

export const fbsEnsembleLoad=async()=>{
  const [feed,trends]=await Promise.all([get(dataURL('college/fbs-ensemble.json'),null),get(dataURL('college/fbs-trends.json'),null)]);
  return feed?{...feed,trends}:null;
};
const logo=t=>/^\d+$/.test(t.id)?`<img class="team-mark" src="${espnLogo('ncaa/500/'+t.id+'.png')}" alt="" loading="lazy" decoding="async" data-fail> `:'';
const name=t=>`<span class="team-inline">${logo(t)}${esc(t.abbr||t.name)}</span>`;
const kick=iso=>new Date(iso).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const stamp=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
const one=x=>x==null?'—':(Math.round(x*10)/10).toFixed(1);
const two=x=>x==null?'—':(x>0?'+':'')+(Math.round(x*100)/100).toFixed(2);
const half=x=>x==null?'—':(Math.round(x*2)/2).toFixed(1);
// A home margin as a line for the favorite: +6.2 for the home side reads "HOME −6.2".
export const fbsLine=(g,margin)=>margin==null?'—':Math.abs(margin)<.05?'Pick’em':`${esc(margin>0?g.h.abbr:g.a.abbr)} −${one(Math.abs(margin))}`;
const rec=x=>`${x.w}-${x.l}${x.p?'-'+x.p:''}`;
const rate=(w,l)=>w+l?pct(w/(w+l),1):'—';

// Weather cell: the forecast, then the NFL total angle with what the college check found.
export function weatherCell(g,side){
  const w=g.weather;
  if(!w)return cell('<span class="muted">Within 7 days of kickoff</span>','left');
  if(w.roof==='dome')return cell('Indoors','left');
  const play=w.play;
  const key={'Rain likely (50%+)':'rain','Wind 20+ mph':'wind20','20°F or colder':'cold20','Snow':'snow'}[play?.label];
  const c=key&&side?.weather?.[key];
  return cell(esc(w.text)+(w.conditions?.length?`<br><strong>${esc(w.conditions.join(', '))}</strong>`:'')+
    (play?`<br>${badge('NFL '+play.side.toLowerCase()+' angle')} ${esc(play.side)} ${g.market?.total!=null?half(g.market.total):''}`+
      (c?` <span class="tiny">College check: ${pct(c.under_rate,0)} Under in ${c.n} games, not significant</span>`:''):''),'left');
}

// The strongest FBS trend for a game, if the trends file has this game this week.
export function trendNote(g,trends){
  const t=trends?.slate?.games?.find(x=>x.away===g.a.abbr&&x.home===g.h.abbr);
  const top=t?.trends?.[0];
  return top?{pick:top.pick,text:top.text,record:`${top.w}-${top.l}`,count:t.trends.length}:null;
}

export function gapCell(gap,label,early){
  if(gap==null)return '—';
  const big=Math.abs(gap)>=FBS_GAP;
  return big?cell(`<strong>${label}</strong>${early?'<br>'+badge('Early-line play','g'):''}`,'good heat',`${one(Math.abs(gap))} points from the line`):cell(`<span class="muted">${label}</span>`,'');
}

// An early line: still where GOING first saw it, first seen 3+ days before kickoff, and kickoff more than a day away.
export function isEarly(g,k,now=Date.now()){
  const start=Date.parse(g.start),first=g.first?.[k],at=Date.parse(g.first?.at);
  return g.model==='v2'&&first!=null&&g.market?.[k]===first&&start-at>=3*86400000&&start-now>86400000;
}

function rows(games,trends,side){
  return games.map(g=>{
    const f=g.forecast,m=g.market;
    const wp=f?Math.max(f.wpH,1-f.wpH):null, fav=f?(f.wpH>=.5?g.h:g.a):null;
    const gap=f&&m?.spread!=null?f.margin+m.spread:null, tgap=f?.total!=null&&m?.total!=null?f.total-m.total:null;
    const early=isEarly(g,'spread'), earlyT=isEarly(g,'total');
    const tr=trendNote(g,trends);
    return [cell(`${name(g.a)} <span class="muted">${g.neutral?'vs':'at'}</span> ${name(g.h)}`+(g.note?`<br><span class="tiny">${esc(g.note)}</span>`:''),'left'),
      kick(g.start),
      f?`${esc(fav.abbr)} ${pct(wp)}`+(m?.wpH!=null?`<br><span class="tiny">market ${pct(f.wpH>=.5?m.wpH:1-m.wpH)}</span>`:''):'—',
      f?fbsLine(g,f.margin)+(g.v1?`<br><span class="tiny">v1 ${fbsLine(g,g.v1.margin)}</span>`:''):'—',
      m?.spread!=null?fbsLine(g,-m.spread)+(g.first?.spread!=null&&g.first.spread!==m.spread?`<br><span class="tiny">first ${fbsLine(g,-g.first.spread)}</span>`:''):'—',
      gapCell(gap,gap==null?'':`${esc(gap>0?g.h.abbr:g.a.abbr)} ${one(Math.abs(gap))}`,early),
      f?.total!=null?one(f.total):'—',
      m?.total!=null?half(m.total)+(g.first?.total!=null&&g.first.total!==m.total?`<br><span class="tiny">first ${half(g.first.total)}</span>`:''):'—',
      gapCell(tgap,tgap==null?'':`${tgap>0?'Over':'Under'} ${one(Math.abs(tgap))}`,earlyT),
      tr?cell(`<strong>${esc(tr.pick)}</strong> ${esc(tr.record)}<br><span class="tiny">${esc(tr.text)}</span>`,'left'):cell('<span class="muted">None</span>','left'),
      weatherCell(g,side)];
  });
}

// What the forward test says so far, in one sentence.
export function forwardSo(fw){
  const n=(fw?.spread?.n||0)+(fw?.total?.n||0);
  if(!n)return `The forward test below has no graded bets yet; it needs ${FBS_FORWARD_N} of each kind.`;
  const clv=(fw.spread.n*(fw.spread.clv||0)+fw.total.n*(fw.total.clv||0))/n;
  return `The forward test below has graded ${n} bets so far, mostly bowl games, and lines have moved ${clv>=0?'toward':'away from'} our number. It needs ${FBS_FORWARD_N} of each kind.`;
}
function forwardBox(fw){
  if(!fw)return '';
  const line=(x,label)=>metric(label,x.n?`${rec(x)} (${rate(x.w,x.l)})`:'No graded bets yet',x.n?`Line moved toward GOING ${two(x.clv)} pts${x.t!=null?' · t '+x.t.toFixed(1):''}`:'');
  const list=fw.games?.length?table(['Game','Spread bet','Total bet'],fw.games.map(g=>[cell(`${esc(g.a)} at ${esc(g.h)}`,'left'),
    g.side?`${esc(g.side.pick)} ${g.side.line>0?'+':''}${g.side.line} → close ${g.side.close} ${g.side.result>0?badge('Won','g'):g.side.result<0?badge('Lost','r'):badge('Push')}`:'—',
    g.total?`${esc(g.total.pick)} ${g.total.line} → close ${g.total.close} ${g.total.result>0?badge('Won','g'):g.total.result<0?badge('Lost','r'):badge('Push')}`:'—']),{cls:'compact'}):'';
  return box('Forward test: early lines',
    `<p class="subtle">From ${esc(dateLabel(fw.start,true))}, each game is logged the first time GOING publishes its forecast with a line at least 2 days before kickoff, at that line. A bet is any gap of ${FBS_GAP}+ points. It is judged after ${FBS_FORWARD_N} bets of each kind: it passes if the line moved toward GOING on average with t of 3 or more. ${fw.logged} games logged so far.</p>`+
    grid(2,[line(fw.spread,'Spreads'),line(fw.total,'Totals')])+list);
}

function researchBox(r,feed){
  if(!r)return '';
  const s=r.H1.by_season||{};
  const seasons=table(['Season','GOING v2','v1 (scores only)','Closing line'],Object.entries(s).map(([y,v])=>[cell(y,'left'),one(v.v2),one(v.v1),one(v.close)]),{cls:'compact'});
  return box('How accurate it is',
    `<p><strong>GOING v2 is more accurate than v1 and gets closer to the market.</strong> In 2024 to 2026, which the model never saw while it was built, v2 missed final margins by ${one(r.H1.v2_mae)} points per game against ${one(r.H1.v1_mae)} for v1 (a significant gain, t ${r.H1.dm_t.toFixed(1)}). Totals: ${one(r.H4a.v2_mae)} against ${one(r.H4a.v1_mae)}. The closing line is still better, at ${one(r.H1.with_close.close)} on margins and ${one(r.H4a.close_mae)} on totals.</p>`+
    `<p><strong>Where it did better in the backtest: early lines.</strong> When v2 sat ${FBS_GAP}+ points from the opening line, the line moved toward v2 by ${one(r.H2.mean_move)} points on spreads (${r.H2.bets} games, t ${r.H2.t.toFixed(1)}) and ${one(r.H4b.mean_move)} points on totals (${r.H4b.bets} games, t ${r.H4b.t.toFixed(1)}). Against the closing line it has no edge: its ${FBS_GAP}+ point spread picks won ${pct(r.H3.rate,1)} of ${r.H3.bets}, short of the 52.4% needed at −110. So a gap is only worth betting when the line is still near where it opened, early in the week. This rests on the backtest. ${forwardSo(feed.forward)}</p>`+seasons,
    'Mean absolute error in points against final scores. The opening and closing lines are from ESPN’s odds feed. Settings were chosen on 2015-2023; the 2024-2026 results were scored with those settings fixed (research/fbs-v2/RESULTS.md).');
}

function trendsBox(side){
  const t=side?.trends;
  if(!t)return box('Trends',`<p>Each game shows its strongest FBS trend from the <a href="trends.html">FBS Trends</a> page. Whether those trends win against the line is being measured on every week since 2016; the result will show here.</p>`);
  const pick=(set,market)=>t.T1.find(r=>r.set===set&&r.market===market&&r.period==='holdout');
  const row=(label,x)=>x?[cell(label,'left'),x.bets.toLocaleString('en-US'),x.market==='su'?`${x.roi!=null?(x.roi>=0?'+':'')+(100*x.roi).toFixed(1)+'% per bet (t '+x.t.toFixed(1)+', not significant)':'—'}`:`${pct(x.rate,1)}`]:[label,'—','—'];
  return box('Do the trends win?',
    `<p>Every FBS trend the Trends engine would have published since 2016 was graded after it was found. ${t.T2.pass?'The strength of a trend’s record does predict the result beyond the line.':'A stronger trend record does not predict a better result once the line is known'} (holdout ${t.T2.holdout.n.toLocaleString('en-US')} bets, z ${t.T2.holdout.z.toFixed(1)}). Trends are shown as information, not as plays.</p>`+
    table(['Trend bets, 2024-2026','Bets','Won'],[row('Top trend, spread',pick('top','ats')),row('Top trend, total',pick('top','ou')),row('Top trend, moneyline (profit)',pick('top','su')),
      row('All trends, spread',pick('all','ats')),row('All trends, total',pick('all','ou'))],{cls:'compact'}),
    'Spread and total bets need 52.4% to break even at −110.');
}

export function fbsEnsemblePage(feed){
  const head=`<h1>Ensemble Forecasts <span class="muted">· FBS</span></h1>`;
  if(!feed)return head+box('',empty('The FBS ensemble has not been published yet.'));
  const dates=[...new Set(feed.games.map(g=>g.date))].sort();
  const day=S.f.fbsEnsembleDay=dates.includes(S.f.fbsEnsembleDay)?S.f.fbsEnsembleDay:dates.includes(today)?today:dates[0];
  const games=feed.games.filter(g=>g.date===day);
  const meta=`<p class="subtle">Updated ${esc(stamp(feed.updated))}.${feed.v2?.through?` Plays through ${esc(dateLabel(feed.v2.through,true))}.`:''} Lines from ESPN’s sportsbook feed (DraftKings).</p>`;
  const controls=dates.length?tools(select('Day','fbsEnsembleDay',dates.map(d=>[d,dateLabel(d,true)]))):'';
  const how=`GOING v2 rates every team’s offense and defense from each play (expected points added per play, success rate and explosive plays, with garbage time removed), adjusted for opponents, plus points and pace. Each season starts from last season’s ratings, adjusted for how much of the passing, rushing and receiving production returns. A margin Elo from scores is one more input. Gap is how far GOING sits from the current line, toward the side shown; ${FBS_GAP}+ points is bold. "Early-line play" means the line is still where GOING first saw it at least 3 days before kickoff, with kickoff more than a day away: that is where the research found the edge. Close to kickoff the line has usually moved and the edge is gone. The trend is the strongest one from FBS Trends; trends are not plays.`;
  const board=games.length?table(['Game','Kickoff (ET)','Win chance','GOING line','Market line','Spread gap','GOING total','Market total','Total gap','Top trend','Weather'],rows(games,feed.trends,feed.side),{cls:'compact'}):empty('No games on this day.');
  const w=feed.side?.weather;
  const weatherNote=`<p>The weather column applies GOING LONG’s NFL weather angles to the kickoff forecast at the stadium. GOING checked them on ${w?w.games.toLocaleString('en-US'):'10,000+'} college games since 2014 with the weather that actually happened: every condition leaned Under as in the NFL, but none was clear enough to rely on${w?` (rain ${pct(w.rain.under_rate,1)} Under in ${w.rain.n} games; wind 20+ mph ${pct(w.wind20.under_rate,1)} in ${w.wind20.n}; snow ${pct(w.snow.under_rate,1)} in ${w.snow.n}; 20°F or colder ${pct(w.cold20.under_rate,1)} in ${w.cold20.n})`:''}. Treat them as leans, not plays.</p>`;
  const r=feed.ratings||[];
  const v2r=feed.ratingsModel==='v2';
  const ratings=table(['Rank',{t:'Team',cls:'left'},'Net','Offense','Defense',...(v2r?['EPA/play off.','EPA/play def.','Pace (plays)']:[])],r.map((x,i)=>[i+1,cell(esc(x.name||x.abbr),'left'),
    (x.net>0?'+':'')+one(x.net),x.off==null?'—':(x.off>0?'+':'')+one(x.off),x.def==null?'—':(x.def>0?'+':'')+one(x.def),
    ...(v2r?[two(x.epaOff),two(x.epaDef),one(x.pace)]:[])]),{cls:'compact'});
  return head+meta+controls+
    box(`Forecasts, ${esc(dateLabel(day,true))}`,board,how)+
    researchBox(feed.research,feed)+
    forwardBox(feed.forward)+
    trendsBox(feed.side)+
    box('Weather',weatherNote)+
    box('Team ratings',`<p class="subtle">Points better than an average FBS opponent on a neutral field (offense: points scored above average; defense: points held below average), with expected points added per play on each side, all against the average FBS team. Positive is better on both sides. Pace is plays per game above or below average.</p>`+ratings);
}
