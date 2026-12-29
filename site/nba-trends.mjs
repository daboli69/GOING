// GOING UP Trends page: tonight's situational trends for every NBA game, yesterday's graded trends, the record of
// every trend published so far, and a Trend Builder that counts any set of situations against every game since
// 2022-23 with closing lines. Data: data/nba-trends.json and data/nba-trends-games.json (scripts/nba-trends.mjs).
import {current as S,box,empty,esc,logo,tools,toggle,table,metric,grid,badge,dataURL,get,dateLabel,action,btn} from './ui.mjs';
import {ATOMS,MARKETS,describe,record,teamRows} from './nba-trends-core.mjs';
import {linePick} from './bet-slip.mjs';

const VIEWS=['Tonight','Yesterday','Track Record','Trend Builder'];
const pctText=(w,l)=>w+l?Math.round(100*w/(w+l))+'%':'—';
const lineText=x=>x==null?'—':x===0?'PK':(x>0?'+':'')+x;
const time=iso=>iso?new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}).format(new Date(iso))+' ET':'';

export async function loadNbaTrends(){
  const [trends,games]=await Promise.all([get(dataURL('nba-trends.json')),get(dataURL('nba-trends-games.json'),null)]);
  if(!trends?.version)throw new Error('Trend feed unavailable');
  return {trends,games,rows:null};
}
const resultBadge=r=>r==null?'':r>0?badge('Hit','g'):r<0?badge('Miss','r'):badge('Push');

function trendLine(t,team,withResult,g){
  const m=MARKETS[t.market], rec=`${t.w}-${t.l}${t.p?'-'+t.p:''}`;
  const subject=t.market==='ou'?`${team.team} games`:team.team;
  const sayRecord=t.market==='ou'?`went over ${rec}`:`${t.market==='su'?'won':'covered'} ${rec}`;
  const back=t.market==='ou'?`Points to the ${t.pick.toLowerCase()}`:`Points to ${t.pick} ${m.short}`;
  const exp=t.market==='su'&&t.expected!=null?` · market expected ${Math.round(100*t.expected)}%`:'';
  const odds=!withResult&&Date.parse(g.tip)>Date.now()?linePick('nba',g.a,g.h,{market:t.market,pick:t.pick,tip:g.tip}):'';   // a price during the game is a different bet
  return `<li><strong>${esc(back)}</strong> ${withResult?resultBadge(t.result):''} ${odds}<br>`+
    `<span class="subtle">${esc(`${subject} ${sayRecord} (${pctText(t.w,t.l)}) when: ${describe(t.ids)}${exp}`)}</span></li>`;
}

function gameCard(g,withResult){
  const teams=g.teams||[];
  const home=teams.find(t=>t.home), away=teams.find(t=>!t.home);
  const a=g.a||away?.team, h=g.h||home?.team;
  const line=home?.line??(g.sp??null), total=home?.total??g.tot;
  const final=home?.final;
  const head=`<h3>${logo(a,'nba')} ${esc(a)} @ ${logo(h,'nba')} ${esc(h)}</h3><p class="subtle">${esc([h+' '+lineText(line),total!=null?'total '+total:null,g.tip?time(g.tip):null,
    final?`final margin ${h} ${final.margin>0?'+':''}${final.margin}`:null].filter(Boolean).join(' · '))}</p>`;
  const body=teams.map(t=>t.trends.length?`<p><strong>${esc(t.team)}</strong></p><ul class="trend-list">${t.trends.map(x=>trendLine(x,t,withResult,g)).join('')}</ul>`:
    `<p class="subtle">${esc(t.team)}: no situation met the bar (40+ games, 60%+ one way).</p>`).join('');
  return `<div class="card">${head}${body}</div>`;
}

function tonightPage(d){
  const games=d.tonight?.games||[];
  if(!games.length)return box('Tonight',empty('No games left to start today. Trends for the next slate appear after the next refresh.'));
  return box('Tonight · '+dateLabel(d.tonight.date),`<p class="subtle">For each team, the strongest situational record it carries into tonight, at most one per market: straight up, against the spread and the total. Records count every regular-season game since 2022-23 with ESPN’s closing line. They are mined from thousands of combinations, so some look strong by chance. The price beside a trend is Fanatics’ line now, which can differ from the line above it; tap it to open the bet. The Track Record tab grades every trend published here.</p>`+
    grid(2,games.map(g=>gameCard(g,false))));
}
function yesterdayPage(d){
  const y=d.yesterday;
  if(!y?.games?.length)return box('Yesterday',empty('Graded trends appear here after the first published slate is final.'));
  return box('Yesterday · '+dateLabel(y.date),grid(2,y.games.map(teams=>gameCard({teams},true))));
}
function recordPage(d){
  const r=d.record||{}, cell=x=>x?`${x.w}-${x.l}${x.p?'-'+x.p:''} (${pctText(x.w,x.l)})`:'—';
  return box('Track Record',`<p class="subtle">Every trend published on this page since ${esc(r.since||d.today)}, graded on the final score and closing line. A real edge would need to stay well above 50% here over hundreds of trends; mined trends often do not.</p>`+
    grid(4,[metric('All trends',cell(r.all)),metric('Straight up',cell(r.su)),metric('Against the spread',cell(r.ats)),metric('Totals',cell(r.ou))])+
    (r.byDate?.length?table(['Date','Record'],[...r.byDate].reverse().slice(0,30).map(x=>[esc(dateLabel(x.date)),cell(x)]),{cls:'compact'}):''));
}

function rowsFor(state){
  if(!state.rows&&state.games)state.rows=teamRows(state.games.map(([id,season,date,h,a,hs,as,sp,tot,hml,aml])=>({id,season,date,h,a,hs,as,sp,tot,hml,aml})));
  return state.rows||[];
}
function builderPage(state){
  const rows=rowsFor(state);
  if(!rows.length)return box('Trend Builder',empty('Game history is loading or unavailable.'));
  const ids=(S.f.nbaTrendIds||'').split(',').filter(Boolean), market=S.f.nbaTrendMarket||'ats';
  const chips=ATOMS.map(a=>`<button type="button" class="pill ${ids.includes(a.id)?'on':''}" ${action('nbaTrendToggle',a.id)}>${esc(a.label)}</button>`).join('');
  let result='<p class="subtle">Pick one or more situations to count them.</p>';
  if(ids.length){
    const all=record(rows,ids,market), seasons=[...new Set(rows.map(r=>r.season))].sort();
    const bySeason=seasons.map(s=>[String(s-1)+'-'+String(s).slice(2),record(rows.filter(r=>r.season===s),ids,market)]).filter(([,x])=>x.w+x.l);
    const word=market==='ou'?'Over':market==='su'?'Won':'Covered';
    result=`<p><strong>${esc(describe(ids))}</strong></p>`+grid(3,[metric(word,`${all.w}-${all.l}${all.p?'-'+all.p:''}`,pctText(all.w,all.l)),
      metric('Games',all.w+all.l+all.p),metric('Market expected',all.expected!=null?Math.round(100*all.expected)+'%':'—',market==='su'?'from closing moneylines':'50% for spreads and totals')])+
      table(['Season',word,'Rate'],bySeason.map(([s,x])=>[esc(s),`${x.w}-${x.l}${x.p?'-'+x.p:''}`,pctText(x.w,x.l)]),{cls:'compact'});
  }
  return box('Trend Builder',tools(['su','ats','ou'].map(m=>toggle(MARKETS[m].label,'nbaTrendMarket',m)).join(''))+
    `<div class="chips trend-chips">${chips}</div>`+(ids.length?tools(btn('Clear','nbaTrendClear','','outline')):'')+result+
    `<p class="tiny">${rows.filter(r=>r.margin!=null).length.toLocaleString('en-US')} team-games from ${esc(state.trends.history?.from||'')} through ${esc(state.trends.history?.through||'')}. Spreads and totals: ESPN’s consensus closing line.</p>`);
}

export function nbaTrendsPage(state){
  if(!state)return box('GOING UP Trends',empty('Loading trends…'));
  S.f.nbaTrendView??='Tonight';
  const view=S.f.nbaTrendView, d=state.trends;
  const head='<h1>Trends</h1><p class="subtle">NBA situational trends: rest and back-to-back order, travel and time zones, altitude, favorite or underdog, recent results and streaks, against every game since 2022-23 with closing lines. Updated '+esc(new Date(d.updated).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+' ET.</p>'+
    tools(VIEWS.map(v=>toggle(v,'nbaTrendView',v)).join(''));
  const body=view==='Yesterday'?yesterdayPage(d):view==='Track Record'?recordPage(d):view==='Trend Builder'?builderPage(state):tonightPage(d);
  return head+(view==='Tonight'||view==='Yesterday'?recordLine(d):'')+body;
}
// The record leads the picks, as on the NFL Trends page.
function recordLine(d){
  const r=d.record?.all, n=(r?.w||0)+(r?.l||0);if(!n)return '';
  return `<p class="callout"><strong>Every trend graded since ${esc(d.record.since||d.today)}: ${r.w}-${r.l} (${pctText(r.w,r.l)}).</strong> ${r.w/n>.524?'That is a short record, not proof of an edge.':'These trends have not shown an edge. Treat them as background, not picks.'}</p>`;
}

export function nbaTrendsAction(act,v){
  if(act==='nbaTrendToggle'){
    const ids=(S.f.nbaTrendIds||'').split(',').filter(Boolean);
    S.f.nbaTrendIds=(ids.includes(v)?ids.filter(x=>x!==v):[...ids,v]).join(',');return true;
  }
  if(act==='nbaTrendClear'){S.f.nbaTrendIds='';return true;}
  return false;
}
