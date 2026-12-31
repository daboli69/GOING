// GOING FBS Ensemble Forecasts page. Built by scripts/fbs-v2.py (play-by-play model, research/fbs-v2) and
// scripts/fbs-ensemble.mjs (site/data/college/fbs-ensemble.json: v2 forecasts, v1 beside them, weather, the early-line
// forward test and the research results). Trend notes come from the FBS Trends file.
import {current as S,esc,get,dataURL,today,dateLabel,tools,select,table,box,empty,pct,cell,grid,metric,espnLogo,badge} from './ui.mjs';
import {heat} from './math.mjs';
import {headline} from './fbs-bowls.mjs';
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

// Weather: the forecast, then the NFL total angle with what the college check found.
export function weatherText(g,side){
  const w=g.weather;
  if(!w)return 'Shown within 7 days of kickoff';
  if(w.roof==='dome')return 'Indoors';
  const play=w.play;
  const key={'Rain likely (50%+)':'rain','Wind 20+ mph':'wind20','20°F or colder':'cold20','Snow':'snow'}[play?.label];
  const c=key&&side?.weather?.[key];
  return esc(w.text)+(w.conditions?.length?`<br><strong>${esc(w.conditions.join(', '))}</strong>`:'')+
    (play?`<br>${badge('NFL '+play.side.toLowerCase()+' angle')} ${esc(play.side)} ${g.market?.total!=null?half(g.market.total):''}`+
      (c?` <span class="tiny">College check: ${pct(c.under_rate,0)} Under in ${c.n} games, not significant</span>`:''):'');
}

// The strongest FBS trend for a game, if the trends file has this game this week.
export function trendNote(g,trends){
  const t=trends?.slate?.games?.find(x=>x.away===g.a.abbr&&x.home===g.h.abbr);
  const top=t?.trends?.[0];
  return top?{pick:top.pick,text:top.text,record:`${top.w}-${top.l}`,count:t.trends.length}:null;
}

// Green only for an early line: a big gap near kickoff, above all in a bowl, usually means the market knows more.
export function gapCell(gap,label,early){
  if(gap==null)return '—';
  const big=Math.abs(gap)>=FBS_GAP;
  return big?cell(`<strong>${label}</strong>${early?'<br>'+badge('Early line','g'):''}`,early?'good heat':'',`${one(Math.abs(gap))} points from the line`):cell(`<span class="muted">${label}</span>`,'');
}

// An early line: still where GOING first saw it, first seen 3+ days before kickoff, and kickoff more than a day away.
export function isEarly(g,k,now=Date.now()){
  const start=Date.parse(g.start),first=g.first?.[k],at=Date.parse(g.first?.at);
  return g.model==='v2'&&first!=null&&g.market?.[k]===first&&start-at>=3*86400000&&start-now>86400000;
}

// "OKST: QB Drew Mestemaker, books list Broderick Vehrs". Empty when nobody is flagged.
export function outsText(outs,a,h){
  return [[outs?.a,a],[outs?.h,h]].filter(([t])=>t?.out?.length).map(([t,code])=>{
    const qb=t.out.some(p=>p.qb);
    return `<strong>${esc(code)}</strong> ${t.out.map(p=>(p.qb?'QB ':'')+esc(p.name)+(p.share?` (${pct(p.share,0)} of runs and targets)`:'')).join(', ')}`+
      (qb&&t.starter?`. Books list ${esc(t.starter)} at QB`:'');
  }).join('<br>');
}
const favored=(g,f)=>f?`${esc((f.wpH>=.5?g.h:g.a).abbr)} ${pct(Math.max(f.wpH,1-f.wpH))}`:'—';
const ownOf=g=>g.adjusted||g.forecast;
const chance=f=>Math.max(f.wpH,1-f.wpH);
// The same colored tile as the NBA and NFL boards.
const winCell=(g,f)=>f?cell(logo(f.wpH>=.5?g.h:g.a)+favored(g,f),heat(chance(f),.5,.12)):cell('—','none');
const lineChance=g=>g.market?.wpH==null?null:{wpH:g.market.wpH};

// The games of the day as a strip, like the NBA and NFL pages.
function strip(games,dates,day,picked){
  const at=dates.indexOf(day),step=(n,sign,label)=>`<button type="button" class="sq" aria-label="${label} day" ${dates[at+n]?`data-act="set" data-v="fbsEnsembleDay:${dates[at+n]}"`:'disabled'}>${sign}</button>`;
  return box('',tools(step(-1,'‹','Previous')+`<span class="period-label">${esc(dateLabel(day,true))}</span>`+step(1,'›','Next'),'tight')+
    `<div class="matchup-row">${games.map(g=>`<button type="button" class="game${g===picked?' on':''}" data-act="set" data-v="fbsEnsembleGame:${esc(g.id)}" aria-label="${esc(g.a.abbr)} ${g.neutral?'vs':'at'} ${esc(g.h.abbr)} ${kick(g.start)}" aria-pressed="${g===picked}"><span class="game-logo">${logo(g.a)||esc(g.a.abbr)}<span>${g.neutral?'·':'@'}</span>${logo(g.h)||esc(g.h.abbr)}</span><span>${kick(g.start)}</span></button>`).join('')}</div>`,'','slate');
}
function boardTable(games,picked){
  return table(['Game','Kickoff','Best Estimate','GOING Pick','GOING Spread','Current Line','GOING Total','Line Total'],games.map(g=>{const own=ownOf(g),m=g.market;return {act:'set',v:'fbsEnsembleGame:'+g.id,cls:'clickable'+(g===picked?' selection':''),cells:[
    cell(`<button type="button" class="row-open" data-act="set" data-v="fbsEnsembleGame:${esc(g.id)}">${name(g.a)} <span class="muted">${g.neutral?'vs':'@'}</span> ${name(g.h)}</button>`),
    kick(g.start),winCell(g,g.best),winCell(g,own),own?fbsLine(g,own.margin):'—',m?.spread!=null?fbsLine(g,-m.spread):'—',own?.total!=null?one(own.total):'—',m?.total!=null?half(m.total):'—']};}),{wrap:'box',cards:'TsPmmmmm'});
}
// The top of the page: how the pick has done, against the betting favorite.
function scoreTiles(feed){
  const x=feed.bowls?.accuracy?.all,s=feed.bowls?.season;
  if(!x)return '';
  return grid(4,[metric('GOING Pick Won',pct(x.right,1),`${x.n.toLocaleString('en-US')} games since 2024`),metric('Betting Favorite Won',pct(x.fav,1),'the same games'),
    s?.n?metric('This Season’s Bowls',`${s.right}-${s.n-s.right}`,`favorites ${s.favorite}-${s.favorites-s.favorite}`):metric('Betting Line Miss',one(x.line)+' pts','average, final margin'),
    metric('Average Margin Miss',one(x.mae)+' pts',`betting line ${one(x.line)}`)]);
}
function gameDetail(g,trends,side){
  const f=g.forecast,m=g.market,own=ownOf(g),lead=headline(g),line=lineChance(g);
  const gap=own&&m?.spread!=null?own.margin+m.spread:null,tgap=own?.total!=null&&m?.total!=null?own.total-m.total:null,out=!!g.adjusted;
  const early=!out&&isEarly(g,'spread'),earlyT=!out&&isEarly(g,'total'),tr=trendNote(g,trends);
  const first=(k,show)=>g.first?.[k]!=null&&g.first[k]!==m?.[k]?`<br><span class="tiny">First ${show(g.first[k])}</span>`:'';
  const row=(label,x,strong)=>[cell(strong?`<strong>${label}</strong>`:label,'left'),x?cell(favored(g,x),heat(chance(x),.5,.12)):'—',x?.margin!=null?fbsLine(g,x.margin):'—',x?.total!=null?one(x.total):'—'];
  const rows=[...(g.best?[row('Best estimate',g.best,true)]:[]),row(out?'GOING pick, missing players counted':'GOING pick',own,!g.best),...(out?[row('GOING, everyone playing',f)]:[]),
    ...(m?[[cell('Current line','left'),line?cell(favored(g,line),heat(chance(line),.5,.12)):'—',m.spread!=null?fbsLine(g,-m.spread)+first('spread',x=>fbsLine(g,-x)):'—',m.total!=null?half(m.total)+first('total',half):'—'],
      [cell('GOING against the line','left'),'',gapCell(gap,gap==null?'':`${esc(gap>0?g.h.abbr:g.a.abbr)} ${one(Math.abs(gap))}`,early),gapCell(tgap,tgap==null?'':`${tgap>0?'Over':'Under'} ${one(Math.abs(tgap))}`,earlyT)]]:[])];
  const read=t=>t?.read,outs=!g.bowl?'':outsText(g.outs,g.a.abbr,g.h.abbr)||(read(g.outs?.a)&&read(g.outs?.h)?'Every regular is listed by the sportsbooks.':read(g.outs?.a)||read(g.outs?.h)?`No one flagged for ${esc((read(g.outs?.a)?g.a:g.h).abbr)}. Too few player props yet to read ${esc((read(g.outs?.a)?g.h:g.a).abbr)}.`:'Too few player props posted yet to tell.');
  const info=(label,x)=>x?`<p class="subtle"><strong>${label}:</strong> ${x}</p>`:'';
  const heading=box('',`<div class="forecast-heading" style="--away:var(--accent);--home:var(--accent)"><h2><span>${logo(g.a)}${esc(g.a.name||g.a.abbr)}</span><small>${g.neutral?'vs':'at'}</small><span>${logo(g.h)}${esc(g.h.name||g.h.abbr)}</span></h2></div>`+
    `<p class="subtle">${esc([g.note,dateLabel(g.date,true),kick(g.start)+' ET',g.neutral?'Neutral site':''].filter(Boolean).join(' · '))}</p>`,'','matchhero');
  const tile=(label,x,note)=>x?metric(label,logo(x.wpH>=.5?g.h:g.a)+' '+favored(g,x),note,heat(chance(x),.5,.12).replace(' heat','')):'';
  const tiles=[tile('Best Estimate',g.best,g.best?fbsLine(g,g.best.margin):''),tile('GOING Pick',own,own?fbsLine(g,own.margin)+(out?', missing players counted':''):''),
    metric('Current Line',m?.spread!=null?fbsLine(g,-m.spread):'—',m?.total!=null?'Total '+half(m.total):''),
    metric('Projected Score',lead?.total!=null?`${esc(g.a.abbr)} ${one((lead.total-lead.margin)/2)} – ${esc(g.h.abbr)} ${one((lead.total+lead.margin)/2)}`:'—','Total '+one(lead?.total))].filter(Boolean);
  return heading+(lead?grid(tiles.length,tiles):'')+grid(2,[box('The Numbers',table(['','Win chance','Spread','Total'],rows,{cls:'compact'})),
    box('Before You Bet',(info('Likely out',outs)+info('Weather',weatherText(g,side))+info('Top trend',tr?`${esc(tr.pick)}, ${esc(tr.record)}. ${esc(tr.text)}`:''))+
      '<p class="subtle">Fanatics and DraftKings lines that pay more than the fair chance are on <a href="../plus-ev.html">+EV Bets</a>.</p>')]);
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

// How good the forecast is, regular season and bowls apart, in the seasons the model never saw.
function accuracyBox(feed){
  const b=feed.bowls,r=feed.research;
  if(!b)return '';
  const {all,bowls}=b.accuracy,s=b.season,o=b.outs,row=(label,x)=>[cell(label,'left'),x.n.toLocaleString('en-US'),pct(x.right),pct(x.fav),one(x.mae),one(x.line)];
  const years=['2024','2025','2026'].filter(y=>b.accuracy[y]);
  return box('How accurate it is',
    `<p><strong>The model is good, but the betting line is better.</strong> Over ${all.n.toLocaleString('en-US')} games since 2024 it picked ${pct(all.right)} of winners and missed the final margin by ${one(all.mae)} points on average. The final line’s favorite won ${pct(all.fav)}, and the line missed by ${one(all.line)}. That is why the best estimate is mostly the line.</p>`+
    table(['2024 to 2026','Games','GOING winners','Favorites won','GOING miss','Line miss'],[row('Every game',all),row('Bowls and playoff',bowls),...years.map(y=>row(y,b.accuracy[y])),
      ...(s?.n?[[cell('This season’s bowls, live','left'),s.n,pct(s.right/s.n),s.favorites?pct(s.favorite/s.favorites):'—',one(s.miss),one(s.line)]]:[])],{cls:'compact'})+
    `<p><strong>Bowls are harder.</strong> A regular quarterback missed ${pct(.185)} of team bowl games since 2024. That is worth about 6 points, plus more for a good one, and the plain model does not know it. Counting everyone who did not play cut the bowl miss from ${one(b.B2.bowls.bowl_fit.old)} to ${one(b.B2.bowls.bowl_fit.new)} points over ${b.B2.bowls.bowl_fit.n} games, about the same as the line.</p>`+
    `<p><strong>How GOING spots them.</strong> Sportsbooks post player props for the players they expect to play. A regular that fewer than one in five of those books list is marked likely out. In 19 bowls this season, 11 of the 12 players marked this way did not play. It is not complete: it found 5 of 7 missing quarterbacks and 6 of 24 missing runners and receivers. The others were still listed at kickoff.${o?.flagged?` Live record since Dec 29: ${o.sat} of ${o.flagged} players marked did not play.`:''}${o?.games?` Counting them, the model missed by ${one(o.adjustedMiss)} points in ${o.games} games against ${one(o.modelMiss)} without.`:''}</p>`+
    (r?`<p><strong>Where the model has led the market: early lines.</strong> When it sat ${FBS_GAP}+ points from the opening line, the line moved toward it by ${one(r.H2.mean_move)} points on spreads (${r.H2.bets.toLocaleString('en-US')} games) and ${one(r.H4b.mean_move)} on totals (${r.H4b.bets.toLocaleString('en-US')}). Against the final line it has no edge: ${pct(r.H3.rate,1)} of ${r.H3.bets.toLocaleString('en-US')} spread picks won, and −110 needs 52.4%. ${forwardSo(feed.forward)}</p>`:''),
    'Miss is the average distance from the final score margin, in points. The model’s settings were chosen on 2015-2023, so 2024 to 2026 is a fair test. The missing-player test used who really played, which is better information than anyone has before kickoff. The live row uses the first forecast GOING published for each bowl, before missing players were counted.');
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
  const picked=games.find(g=>g.id===S.f.fbsEnsembleGame)||games[0]||null;
  const controls=dates.length?tools(select('Day','fbsEnsembleDay',dates.map(d=>[d,dateLabel(d,true)]))):'';
  const how=`GOING v2 rates every team’s offense and defense from each play (expected points added per play, success rate and explosive plays, with garbage time removed), adjusted for opponents, plus points and pace. Each season starts from last season’s ratings, adjusted for how much of the passing, rushing and receiving production returns. A margin Elo from scores is one more input. Best estimate is mostly the current line with a little of the model, the most accurate mix tested. In bowls, the model also counts regulars who are likely out: few sportsbooks offer them in player props. That is a strong sign, not a confirmed report. "GOING against the line" shows how far the model sits from the line, toward the side shown. A big gap in a bowl usually means the market knows something the model does not. "Early line" means the line is still where GOING first saw it at least 3 days before kickoff, with kickoff more than a day away: that is where the research found an edge. The trend is the strongest one from FBS Trends; trends are not plays.`;
  const board=games.length?boardTable(games,picked):empty('No games on this day.');
  const w=feed.side?.weather;
  const weatherNote=`<p>The weather line on each game applies GOING LONG’s NFL weather angles to the kickoff forecast at the stadium. GOING checked them on ${w?w.games.toLocaleString('en-US'):'10,000+'} college games since 2014 with the weather that actually happened: every condition leaned Under as in the NFL, but none was clear enough to rely on${w?` (rain ${pct(w.rain.under_rate,1)} Under in ${w.rain.n} games; wind 20+ mph ${pct(w.wind20.under_rate,1)} in ${w.wind20.n}; snow ${pct(w.snow.under_rate,1)} in ${w.snow.n}; 20°F or colder ${pct(w.cold20.under_rate,1)} in ${w.cold20.n})`:''}. Treat them as leans, not plays.</p>`;
  const r=feed.ratings||[];
  const v2r=feed.ratingsModel==='v2';
  const ratings=table(['Rank',{t:'Team',cls:'left'},'Net','Offense','Defense',...(v2r?['EPA/play off.','EPA/play def.','Pace (plays)']:[])],r.map((x,i)=>[i+1,cell(esc(x.name||x.abbr),'left'),
    (x.net>0?'+':'')+one(x.net),x.off==null?'—':(x.off>0?'+':'')+one(x.off),x.def==null?'—':(x.def>0?'+':'')+one(x.def),
    ...(v2r?[two(x.epaOff),two(x.epaDef),one(x.pace)]:[])]),{cls:'compact'});
  return head+meta+scoreTiles(feed)+controls+(games.length?strip(games,dates,day,picked):'')+
    box(`${esc(dateLabel(day,true))} Board`,board,'Click a row for the full forecast. '+how)+(picked?gameDetail(picked,feed.trends,feed.side):'')+
    accuracyBox(feed)+
    forwardBox(feed.forward)+
    trendsBox(feed.side)+
    box('Weather',weatherNote)+
    box('Team ratings',`<p class="subtle">Points better than an average FBS opponent on a neutral field (offense: points scored above average; defense: points held below average), with expected points added per play on each side, all against the average FBS team. Positive is better on both sides. Pace is plays per game above or below average.</p>`+ratings);
}
