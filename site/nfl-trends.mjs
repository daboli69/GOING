// GOING LONG Trends page: this week's situational trends, last week's graded trends, the out-of-sample record and a
// Trend Builder that counts any set of conditions against every NFL game since 1999.
import {current as S,box,empty,esc,logo,team,tools,toggle,select,table,metric,grid,badge,dataURL,get,dateLabel,action} from './ui.mjs';
import {ATOMS,ATOM_SECTIONS,MARKETS,atomById,backs,buildIndex,describe,record} from './nfl-trends-core.mjs';
import {linePick} from './bet-slip.mjs';

const VIEWS=['This Week','Last Week','Track Record','Trend Builder'];
const pctText=(w,l)=>w+l?Math.round(100*w/(w+l))+'%':'—';
const rec=(w,l)=>`${w}-${l}`;
const signed=(x,d=1)=>x==null?'—':(x>0?'+':'')+x.toFixed(d);
const time=t=>{if(!t)return '';const [h,m]=t.split(':').map(Number);return `${(h+11)%12+1}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'} ET`;};
const lineText=x=>x==null?'—':x===0?'PK':(x>0?'+':'')+x;
const ml=x=>x==null?'—':(x>0?'+':'')+x;

// The same page serves GOING LONG (NFL, nflverse since 1999) and GOING FBS (ESPN with DraftKings closing lines since 2022).
export const LEAGUES={
  nfl:{title:'NFL Trends',file:'nfl-trends',games:'NFL games',source:'nflverse’s free game file (closing spreads, totals and moneylines)',unit:'week'},
  fbs:{title:'FBS Trends',file:'college/fbs-trends',games:'FBS games',source:'ESPN’s scores with DraftKings closing spreads, totals and moneylines',unit:'week'}
};
export async function loadTrends(league='nfl'){
  const L=LEAGUES[league];
  const [trends,history]=await Promise.all([get(dataURL(L.file+'.json')),get(dataURL(L.file+'-games.json'),null)]);
  if(!trends?.version)throw new Error('Trend feed unavailable');
  return {trends,history,index:null,league};
}

// Grading for a list of published games.
function tally(games){
  const t={all:{w:0,l:0,p:0},su:{w:0,l:0,p:0},ats:{w:0,l:0,p:0},ou:{w:0,l:0,p:0},top:{w:0,l:0,p:0},units:0,mlBets:0};
  const add=(k,r)=>{if(r>0)t[k].w++;else if(r<0)t[k].l++;else t[k].p++;};
  for(const g of games)g.trends.forEach((x,i)=>{
    if(x.result==null)return;
    add('all',x.result);add(x.market,x.result);if(i===0)add('top',x.result);
    if(x.market==='su'){
      const price=x.side===g.home?g.hml:g.aml;
      if(price!=null){t.mlBets++;t.units+=x.result>0?(price>0?price/100:100/-price):x.result<0?-1:0;}
    }
  });
  return t;
}
const resultBadge=r=>r==null?'':r>0?badge('Hit','g'):r<0?badge('Miss','r'):badge('Push');

// Kickoff times in the file are New York time. A price during the game is a different bet, so none is shown then.
const nowET=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'short'}).format(new Date());
const oddsFor=(t,g,league)=>league==='nfl'&&g.as==null&&g.date+' '+(g.time||'23:59')>nowET()?
  linePick('nfl',g.away,g.home,{market:t.market,pick:t.side||(/^over/i.test(t.pick)?'Over':'Under'),day:g.date}):'';
function trendRow(t,g,i,withGames,league){
  const m=MARKETS[t.market],back=backs(t), priced=t.market==='su'&&t.expected!=null;
  let line=`<strong>${rec(t.w,t.l)} ${m.short}</strong> <span class="subtle">(${pctText(t.w,t.l)})</span>`;
  if(t.market==='su'&&t.expected!=null)line+=` <span class="subtle">· market expected ${Math.round(100*t.expected)}%</span>`;
  if(t.market==='su'&&t.units!=null&&t.mlGames)line+=` <span class="subtle">· ${signed(t.units)} units on the moneyline since 2006</span>`;
  const recent=t.recent&&t.recent.w+t.recent.l?`<span class="subtle">Since ${t.recentFrom}: ${rec(t.recent.w,t.recent.l)}</span>`:'';
  const why=back?(priced&&t.w<t.l?'<span class="tiny">Longshot: these teams lost more than they won, but won more often than the odds implied.</span>':'')
    :priced?'<span class="tiny">Fade: these teams won less often than the odds implied.</span>'
    :`<span class="tiny">Fade: these teams went the other way ${pctText(t.l,t.w)} of the time.</span>`;
  const samples=withGames&&t.games?.length?`<details class="nfl-trend-games"><summary class="tiny">Latest matching games</summary>${sampleTable(t.games)}</details>`:'';
  return `<li class="nfl-trend">
    <div class="nfl-trend-top">${badge(t.pick)} ${resultBadge(t.result)} ${oddsFor(t,g,league)}
      <button type="button" class="pill nfl-trend-open" ${action('trendsOpen',t.ids.join(','))}>Open in Builder</button></div>
    <p class="nfl-trend-text">${team(t.team)} · ${esc(t.text)}</p>
    <p class="nfl-trend-record">${line}</p>
    <p class="nfl-trend-meta">${recent} ${why}</p>${samples}</li>`;
}
function sampleTable(list){
  return table(['Date','Team','Opp','Score','Line','Total','SU','ATS','O/U'],list.map(r=>[
    esc(r.date),esc(r.t)+(r.site==='A'?' (road)':r.site==='N'?' (neutral)':''),esc(r.o),`${r.pts}-${r.opp}`,lineText(r.line),r.total??'—',
    r.win>0?'W':r.win<0?'L':'T',r.cover==null?'—':r.cover>0?'Cover':r.cover<0?'Miss':'Push',r.over==null?'—':r.over>0?'Over':r.over<0?'Under':'Push'
  ]),{cls:'compact'});
}
function gameCard(g,withGames,league){
  const done=g.as!=null&&g.hs!=null;
  const status=done?`Final · ${esc(g.away)} ${g.as}, ${esc(g.home)} ${g.hs}`:`${dateLabel(g.date,true)} · ${time(g.time)}`;
  const lines=`${esc(g.home)} ${lineText(g.spread==null?null:-g.spread)} · Total ${g.total??'—'} · ML ${esc(g.away)} ${ml(g.aml)} / ${esc(g.home)} ${ml(g.hml)}`;
  const body=g.trends.length?`<ol class="nfl-trend-list">${g.trends.map((t,i)=>trendRow(t,g,i,withGames,league)).join('')}</ol>`:
    empty('No condition set met the sample and strength bars for this game.');
  return `<article class="panel nfl-trend-game"><div class="nfl-trend-head">
    <h2>${logo(g.away)} ${esc(g.away)} <span class="muted">@</span> ${esc(g.home)} ${logo(g.home)}</h2>
    <span class="subtle">${status}</span></div>
    <p class="tiny">${lines}</p>${body}</article>`;
}

// At -110 a bet needs 52.4%. Each record is beside that, with whether luck could explain the difference.
function fullVerdict(t){
  const one=(x,name)=>{const n=x.w+x.l;if(!n)return '';const gap=x.w/n-110/210, z=gap/Math.sqrt(.25/n);return name+(gap>=0?' is above it':' is below it')+(Math.abs(z)>=3?'':', by no more than luck could explain');};
  return 'A −110 price needs 52.4%. '+[one(t.ats,'The spread record'),one(t.ou,'The totals record')].filter(Boolean).join('. ')+'.';
}
// The whole out-of-sample record, so one good or bad week is never the first number on the page.
function fullRecord(data){
  const weeks=[...(data?.weeks||[])];
  if(data?.slate?.games.some(g=>g.trends.some(x=>x.result!=null)))weeks.push(data.slate);
  const t=tally(weeks.flatMap(w=>w.games));
  const share=x=>rec(x.w,x.l)+' ('+(100*x.w/((x.w+x.l)||1)).toFixed(1)+'%)';
  return t.ats.w+t.ats.l?`<p class="callout"><strong>All graded weeks: ${share(t.ats)} against the spread, ${share(t.ou)} on totals.</strong> ${fullVerdict(t)}</p>`:'';
}
function weekPage(week,{graded,league}){
  if(!week)return box('',empty(graded?'No finished week yet.':'The next week’s lines are not posted yet. Trends appear once the games are listed with a spread.'));
  const t=tally(week.games);
  const head=graded||t.all.w+t.all.l?grid(4,[
    metric('Trends graded',rec(t.all.w,t.all.l)+(t.all.p?'-'+t.all.p:''),pctText(t.all.w,t.all.l)),
    metric('Against the spread',rec(t.ats.w,t.ats.l),pctText(t.ats.w,t.ats.l)),
    metric('Over/under',rec(t.ou.w,t.ou.l),pctText(t.ou.w,t.ou.l)),
    metric('Moneyline',rec(t.su.w,t.su.l),t.mlBets?signed(t.units)+' units on '+t.mlBets+' priced':'')
  ],'nfl-trend-metrics'):'';
  // Games still to play come first, in kickoff order; finished games follow.
  const order=[...week.games].sort((a,b)=>(a.as!=null)-(b.as!=null)||(a.date+a.time).localeCompare(b.date+b.time));
  return head+order.map(g=>gameCard(g,true,league)).join('');
}

function recordPage(data){
  const weeks=[...data.weeks];
  if(data.slate?.games.some(g=>g.trends.some(x=>x.result!=null)))weeks.push(data.slate);
  if(!weeks.length)return box('',empty('No graded weeks yet.'));
  const seasons=[...new Set(weeks.map(w=>w.season))].sort((a,b)=>b-a);
  const row=(name,games)=>{const t=tally(games);return [name,rec(t.all.w,t.all.l),pctText(t.all.w,t.all.l),rec(t.ats.w,t.ats.l),pctText(t.ats.w,t.ats.l),
    rec(t.ou.w,t.ou.l),pctText(t.ou.w,t.ou.l),rec(t.su.w,t.su.l),t.mlBets?signed(t.units):'—',rec(t.top.w,t.top.l)];};
  const cols=['','All trends','Hit %','ATS','ATS %','O/U','O/U %','ML','ML units','Top trend per game'];
  const all=weeks.flatMap(w=>w.games);
  const summary=table(cols,[row('All graded',all),...seasons.map(s=>row(String(s),weeks.filter(w=>w.season===s).flatMap(w=>w.games)))],{cls:'compact'});
  const byWeek=table(cols,weeks.slice().reverse().map(w=>row(w.season+' '+w.label,w.games)),{cls:'compact'});
  const t=tally(all);
  return box('Out-of-sample record',`<p class="subtle">Each week’s trends were mined using only games played before that week, then graded on the result.
    Spread and total bets need about 52.4% to beat a standard −110 price. This is the honest test of whether mined trends predict anything: so far they are
    ${rec(t.all.w,t.all.l)} (${pctText(t.all.w,t.all.l)}).</p>`+summary)+box('By week',byWeek);
}

// ---------- Trend Builder ----------
function ensureIndex(state){
  if(state.index||!state.history?.games)return state.index;
  state.index=buildIndex(state.history.games);
  return state.index;
}
const chosen=()=>(S.f.trendIds||'').split(',').filter(id=>atomById[id]);
function builderPage(state){
  const index=ensureIndex(state);
  if(!index)return box('',empty('The game history could not load. Try again in a moment.'));
  const ids=chosen(),on=new Set(ids);
  const groupsUsed=new Map(ids.map(id=>[atomById[id].group,id]));
  const pills=ATOM_SECTIONS.map(([name,kinds])=>{
    const list=ATOMS.filter(a=>kinds.includes(a.kind));
    return `<div class="nfl-trend-atoms"><h3>${esc(name)}</h3><div class="chips">${list.map(a=>{
      const blocked=!on.has(a.id)&&groupsUsed.has(a.group);
      const label=a.kind==='opp'?'Opponent '+a.text.replace(/^that /,''):a.kind==='role'||a.kind==='site'||a.kind==='div'?a.text[0].toUpperCase()+a.text.slice(1):a.text.replace(/^(in|on|with|that|are on) /,'').replace(/^(a|the) /,'').replace(/^./,x=>x.toUpperCase());
      return `<button type="button" class="pill${on.has(a.id)?' on':''}" ${blocked?'title="Replaces the other choice in this group"':''} aria-pressed="${on.has(a.id)}" ${action('trendsAtom',a.id)}>${esc(label)}</button>`;
    }).join('')}</div></div>`;
  }).join('');
  const first=state.trends.first||1999, from=Math.max(first,+(S.f.trendsFrom||first));
  const seasons=[...new Set(index.rows.map(r=>r.season))];
  const latest=Math.max(...seasons);
  const mask=index.rows.reduce((b,r,i)=>{if(r.season>=from)b[i>>>5]|=1<<(i&31);return b;},new Uint32Array(Math.ceil(index.n/32)));
  const seasonOptions=first<2000?[[1999,'Since 1999'],[2006,'Since 2006 (moneylines)'],[2014,'Since 2014'],[latest-4,'Last 5 seasons'],[latest,'This season']]:
    [[first,'Since '+first],...(latest-2>first?[[latest-2,'Last 3 seasons']]:[]),[latest,'This season']];
  const controls=tools(select('Seasons','trendsFrom',seasonOptions)+
    (ids.length?`<button type="button" class="pill" ${action('trendsClear','')}>Clear</button>`:''));
  let result;
  if(!ids.length)result=empty('Pick one or more conditions. Each one narrows the games counted.');
  else{
    const r=record(index,ids,mask,{season:latest});
    const cell=(k)=>{const x=r[k];return metric(MARKETS[k].label,rec(x.w,x.l),pctText(x.w,x.l)+(x.recent.w+x.recent.l?` · since ${r.recentFrom}: ${rec(x.recent.w,x.recent.l)}`:''));};
    const su=r.su;
    const fits=state.trends.slate?upcomingFits(index,ids,state.trends.slate):[];
    result=`<p class="nfl-trend-sentence">${esc(describe(ids))}</p>`+
      grid(4,[cell('su'),cell('ats'),cell('ou'),metric('Moneyline profit',su.units==null?'—':signed(su.units)+' u',
        (su.mlGames?su.mlGames+' priced games':'')+(su.expected!=null?` · market expected ${Math.round(100*su.expected)}%`:''))],'nfl-trend-metrics')+
      `<p class="subtle">${r.n.toLocaleString()} team-games${r.first?' since '+Math.max(r.first,from):''}. Moneyline profit is 1 unit per game at the closing price.</p>`+
      `<h3>Fits this week</h3>`+(fits.length?`<p>${fits.map(f=>`${team(f.t)} vs ${esc(f.o)} <span class="tiny">${esc(f.line)}</span>`).join(' · ')}</p>`:
        '<p class="subtle">No team this week meets every condition.</p>')+
      `<h3>Latest matching games</h3>`+(r.games.length?sampleTable(r.games):empty('No games match.'));
  }
  return box('Trend Builder',`<p class="subtle">Counts every regular-season and playoff game since ${first} from one team’s side, using only what was known
    before kickoff: the closing line, rest, the season record so far and the previous game of the same season.</p>`+controls+pills)+box('Result',result);
}
function upcomingFits(index,ids,slate){
  const keys=new Set(slate.games.filter(g=>g.as==null).map(g=>g.away+'@'+g.home+'@'+g.date));
  return index.all.filter(r=>!r.done&&keys.has((r.site==='H'?r.o+'@'+r.t:r.t+'@'+r.o)+'@'+r.date)&&ids.every(id=>atomById[id].test(r)))
    .map(r=>({t:r.t,o:r.o,line:(r.line==null?'':lineText(r.line))+(r.total!=null?' · total '+r.total:'')}));
}

export function trendsPage(state,league=state?.league||'nfl'){
  const L=LEAGUES[league];
  const head=`<h1>${L.title}</h1>`;
  if(!state)return head+box('',empty('Loading trends…'));
  const d=state.trends,view=VIEWS.includes(S.f.trendsView)?S.f.trendsView:'This Week';
  const tabs=tools(VIEWS.map(v=>toggle(esc(v),'trendsView',v)).join(''));
  const note=`<p class="subtle">The strongest past pattern for each game.${league==='nfl'?' Tap a price to open the bet at Fanatics.':''}</p><details><summary>How this works</summary><p class="subtle">Situational trends mined from ${d.gamesCounted.toLocaleString()} ${L.games} since ${d.first}, from ${L.source},
    through ${esc(d.through??'—')}. Updated ${new Date(d.updated).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})} ET.
    Each game shows the strongest condition sets that need at least 25–30 past games and a 60%+ spread or total record, or a straight-up record 10+ points away from what the market expected.
    Searching thousands of combinations finds strong-looking records by chance, so check the Track Record before betting on them.${league==='nfl'?' The price beside a trend is Fanatics’ line now, which can differ from the line it was found with; tap it to open the bet.':''}</p></details>`;
  let body;
  if(view==='This Week')body=(d.slate?`<h2 class="nfl-trend-week">${esc(d.slate.season+' '+d.slate.label)}</h2>`:'')+fullRecord(d)+weekPage(d.slate,{graded:false,league});
  else if(view==='Last Week')body=(d.last?`<h2 class="nfl-trend-week">${esc(d.last.season+' '+d.last.label)} · graded</h2>`:'')+fullRecord(d)+weekPage(d.last,{graded:true,league});
  else if(view==='Track Record')body=recordPage(d);
  else body=builderPage(state);
  const html=head+note+tabs+body;
  // College words for the shared conditions: a "division" game is a conference game, and every bowl is postseason.
  return league==='fbs'?html.replace(/Non-division/g,'Non-conference').replace(/Division/g,'Conference').replace(/division/g,'conference').replace(/in the playoffs/g,'in the postseason'):html;
}
export function trendsAction(act,v){
  if(act==='trendsAtom'){
    const ids=chosen(),a=atomById[v];
    const next=ids.includes(v)?ids.filter(x=>x!==v):[...ids.filter(x=>atomById[x].group!==a.group),v];
    S.f.trendIds=next.join(',');return true;
  }
  if(act==='trendsClear'){S.f.trendIds='';return true;}
  if(act==='trendsOpen'){S.f.trendIds=v;S.f.trendsView='Trend Builder';S.f.trendsFrom='';scrollTo({top:0});return true;}
  return false;
}
