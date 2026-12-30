// The leg tracker page shared by GOING UP (nba-parlay-tracker.mjs) and GOING LONG (nfl-parlay-tracker.mjs): every
// screened leg at its last pregame quote, graded after the game, with results by decision, rule and breakdown.
import {href} from './config.mjs';
import {bet} from './bet-slip.mjs';
import {current as S,box,btn,dateAdd,dateKey,dialog,empty,esc,grid,metric,select,table,tools} from './ui.mjs';
import {pct,round,signed} from './math.mjs';
import {add,blank,brier,breakeven,grossRoi,impliedProb,rate,roi} from './track-core.mjs';
import {legKey,adjustedLegChance} from './parlay-core.mjs';
import {legFeed} from './leg-feed.mjs';
export {round,signed,pct,impliedProb};

const pageSize=100;
const outcomes={won:'Hit',lost:'Miss',push:'Push',void:'Void'};
const time=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-US',{
  timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortGeneric'
}):'—';
export const result=leg=>outcomes[leg.result]||'Pending';
export const notes=items=>esc(items.filter(Boolean).join(' · ')||'—');
export const counts=split=>split?.n?split.hits+'/'+split.n+' ('+pct(split.rate)+')':'—';
export const bucket=(x,edges)=>{
  if(!Number.isFinite(x))return 'Unknown';
  return edges.find(([limit])=>x<limit)?.[1]||edges.at(-1)[1];
};
export {time};

/* opts:
   prefix          tracker file prefix ('parlay-legs' for GOING UP, 'nfl-parlay-legs' for GOING LONG)
   title, suggested  page title and the Suggested Parlays path it links to
   markets         stat names for the Stat filter
   prior           wins and losses added per leg for the adjusted chance
   breakdowns      {label: leg => group}
   recent          {key,label} recent-form record shown in the leg table
   legText(leg)    how a leg reads
   savedTickets()  the user's saved tickets from Suggested Parlays
   automaticSaved  the sport supplies official results for saved legs
   alternates      whether alternate lines are tracked
   coverage(index) note under the capture coverage table
   detail(leg)     HTML lines for the leg detail dialog
   forms           form records shown in the detail dialog: [[label,key]]
   empty           message before the first capture
*/
export function createTracker(opts){
const feed=legFeed(opts.prefix,opts.recent.key);
let index={},legs=[],notice='',linked=null,loading=false,tried=null;
const label=opts.estimateLabel||'Adjusted';
const adjusted=leg=>opts.chance?.(leg)??(leg.form?.season?.n?adjustedLegChance(leg,opts.prior):null);
const legText=opts.legText||(l=>l.side+' '+l.line+' '+l.stat);

// Days this view needs: the chosen period, plus the dates of saved tickets so their legs can be graded.
const windows={'Last 7 days':7,'Last 30 days':30};
const since=()=>{const n=windows[S.f.legWindow];return n?dateAdd(dateKey(),1-n):'';};
const ticketDates=()=>new Set((opts.savedTickets()||[]).map(t=>t.date));
const linkQuery=()=>{
  if(!opts.linkedQuote||typeof location==='undefined')return null;
  const query=new URLSearchParams(location.search);
  return query.has('leg')?query:null;
};
async function load(refresh=true){
  ({index,rows:legs,notice}=await feed.load(since(),ticketDates(),refresh));
  const query=linkQuery();
  linked=query?opts.linkedQuote(await feed.day(query.get('leg').slice(0,10)).catch(()=>[]),query):null;
}
// A longer period needs more days. Show what is here, fetch the rest, then draw again.
function loadMore(){
  const from=since();
  if(loading||from===tried||feed.isLoaded(from,ticketDates()))return loading;
  loading=true;tried=from;   // one try per period: a day that cannot load is reported, not requested on every redraw
  load(false).finally(()=>{loading=false;document.dispatchEvent(new Event('going:render'));});
  return true;
}

function groups(rows,keys){
  const map=new Map();
  for(const leg of rows)for(const key of keys(leg)){
    if(!map.has(key))map.set(key,blank());
    add(map.get(key),leg,adjusted(leg));
  }
  return map;
}
const summarize=rows=>rows.reduce((s,leg)=>add(s,leg,adjusted(leg)),blank());
const statCells=s=>[s.won+s.lost,s.won+'–'+s.lost,s.push,s.void,s.pending,pct(rate(s),1),pct(breakeven(s),1),
  s.stake?signed(s.units,1):'—',roi(s)==null?'—':signed(roi(s)*100,1)+'%',round(brier(s),3)];
const statCols=['Decided','Hit–miss','Push','Void','Pending','Hit rate','Break-even','Units','ROI','Brier'];
const tableGroups=(name,map,key)=>table([name,...statCols],[...map].map(([label,s])=>[esc(label),...statCells(s)]),
  {wrap:'box',sort:key,empty:'No legs in this view.'});
function breakdown(rows){
  const view=S.f.legBreakdown||'Stat & side';
  const keys=opts.breakdowns;
  return box('Breakdown',tools(select('Group by','legBreakdown',Object.keys(keys)))+
    tableGroups(view,groups(rows,leg=>[leg.groups[keys[view]?view:'Stat & side']]),'parlay-groups'));
}


function calibration(rows){
  const bins=Array.from({length:10},()=>({n:0,sum:0,wins:0}));
  for(const leg of rows){
    const p=adjusted(leg);
    if(p==null||!['won','lost'].includes(leg.result))continue;
    const bin=bins[Math.min(9,Math.floor(p*10))];
    bin.n++;bin.sum+=p;bin.wins+=Number(leg.result==='won');
  }
  return box('Chance vs. actual hit rate',table([label+' chance range','Decided legs','Average estimate','Actual hit rate'],
    bins.flatMap((b,i)=>b.n?[[i*10+'–'+(i+1)*10+'%',b.n,pct(b.sum/b.n,1),pct(b.wins/b.n,1)]]:[]),
    {wrap:'box',empty:'Calibration appears after legs with a hit-rate estimate are decided.'}));
}

function byRule(rows,rules){
  const group=groups(rows,leg=>Object.entries(leg.checks||{}).map(([rule,reason])=>rule+'|'+(reason?'Failed':'Passed')));
  const missed=groups(rows,leg=>{
    const cuts=Object.entries(leg.checks||{}).filter(([,reason])=>reason);
    return cuts.length===1?[cuts[0][0]]:[];
  });
  const cells=s=>[s.won+s.lost,pct(rate(s),1),roi(s)==null?'—':signed(roi(s)*100,1)+'%'];
  return box('Filter results',table(['Rule','Passed N','Passed hit rate','Passed ROI','Failed N','Failed hit rate','Failed ROI',
    'Only this rule failed N','Only this rule failed hit rate','Only this rule failed ROI'],rules.map(rule=>[esc(rule),
    ...cells(group.get(rule+'|Passed')||blank()),...cells(group.get(rule+'|Failed')||blank()),...cells(missed.get(rule)||blank())]),
    {wrap:'box',sort:'parlay-rules',empty:'No screened legs yet.'}),
    'A leg can fail several rules. The final three columns isolate legs this one rule kept off the eligible list. Counts exclude pushes, voids, and pending results.');
}

function filtered(){
  const f=S.f, from=since();
  const query=f.search?.trim().toLowerCase();
  return legs.filter(l=>l.date>=from&&(!query||[l.name,l.team,l.opp].some(x=>x?.toLowerCase().includes(query)))&&
    (f.legDecision==='All'||(f.legDecision==='Ever selected'?l.everSelected:l.decision===f.legDecision))&&
    (f.legMarket==='All'||l.stat===f.legMarket)&&(f.legSide==='All'||l.side===f.legSide)&&
    (f.legResult==='All'||result(l)===f.legResult)&&(f.legSource==='All'||l.alternate===(f.legSource==='Alternate lines'))&&
    (f.legRule==='All'||!!l.checks?.[f.legRule]));
}

function legTable(rows){
  const limit=S.f.legLimit||pageSize;
  const shown=[...rows].sort((a,b)=>b.tip.localeCompare(a.tip)||Number(!!a.alternate)-Number(!!b.alternate)||a.name.localeCompare(b.name)).slice(0,limit);
  return table(['Date','Player','Matchup','Leg','Quote','Decision','Season',opts.recent.label,label,'First cut','Result','Actual',''],shown.map(l=>[
    esc(l.date),esc(l.name),esc(l.team+' vs '+l.opp),esc(legText(l)),Date.parse(l.tip)>Date.now()?bet({sport:S.route.sport,player:l.name,market:l.stat,side:l.side,line:l.line,milestone:l.milestone,tip:l.tip,book:l.provider,price:l.odds}):esc(l.odds),
    esc(l.alternate?'Alternate · '+l.decision:l.decision),pct(l.form?.season?.rate),pct(l.form?.[opts.recent.key]?.rate),pct(adjusted(l),1),
    esc(l.cut||'—'),esc(result(l)),esc(l.value??'—'),btn('Details','parlayTrackDetail',l.k,'outline')]),
    {wrap:'box',sort:'parlay-legs',empty:'No tracked legs match these filters.'})+
    (rows.length>limit?tools(btn('Show '+Math.min(pageSize,rows.length-limit)+' more','parlayTrackMore','')):'');
}

function savedResults(){
  const byKey=new Map(legs.map(leg=>[legKey(leg),leg]));
  const tickets=opts.savedTickets();
  if(!tickets.length)return '';
  const results=tickets.flatMap(ticket=>ticket.legs.map(leg=>{
    const tracked=byKey.get(legKey(leg));
    const base=[esc(ticket.date),esc(leg.name),esc(legText(leg)),esc(leg.price)];
    if(opts.automaticSaved){
      const graded=leg.result!=='Pending'?leg:tracked;
      const status=graded===leg?leg.result:result(tracked||{});
      return [...base,esc(status),esc(graded?.value??'—'),esc(graded?.resultSource||'Awaiting final stats')];
    }
    const manual=leg.result&&leg.result!=='Pending'?leg.result:null;
    return [...base,esc(manual||result(tracked||{})),esc(manual?'Manual':tracked?.resultSource||'Waiting for matching public result')];
  }));
  const cols=['Date','Player','Leg','Saved quote','Result',...(opts.automaticSaved?['Actual']:[]),'Source'];
  const note=opts.automaticSaved?'Legs grade automatically against the line saved on each ticket.':
    'Manual results from Suggested Parlays take priority. Matching public results appear here automatically.';
  return box('Legs on your saved tickets',table(cols,results,{wrap:'box',sort:'parlay-personal'}),note);
}

function page(){
  const more=!linkQuery()&&loadMore();
  const head=`<h1>${esc(opts.title)}</h1><p><a class="pill" href="${href(opts.suggested)}">Suggested Parlays</a></p>
    ${index.updated?`<p class="subtle">Latest capture ${esc(time(index.updated))} · ${(index.count??legs.length).toLocaleString('en-US')} distinct priced legs since tracking began</p>`:''}`+
    (more?'<p class="subtle" role="status">Loading the rest of this period…</p>':'')+
    (notice?`<p class="subtle" role="status">${esc(notice)}</p>`:'');
  if(linkQuery())return head+box('Quote check',linked?detail(linked,true):
    empty('No exact pregame capture for this book, line, price and time in the archive. A refresh may have replaced the quote. This is not a grade.'))+
    `<a class="pill" href="${href(S.route.path)}">Open full tracker</a>`;
  const coverage=box('Capture coverage',table(['Slate','Games','Quoted lines','Matched legs','Archive available'],
    Object.entries(index.coverage||{}).map(([date,c])=>[esc(date),c.games??'—',c.prices??'—',c.legs,c.archive?'Yes':'No']),
    {empty:'The first scheduled capture is pending.'}),opts.coverage(index));
  if(!legs.length)return head+coverage+(notice?'':box('',empty(opts.empty)))+savedResults();
  const rules=[...new Set(legs.flatMap(l=>Object.keys(l.checks||{})))];
  const rows=filtered(), s=summarize(rows);
  const filters=tools(select('Period','legWindow',['Last 7 days','Last 30 days','All time'])+
    select('Decision','legDecision',['All','Selected','Ever selected','Eligible','Rejected'])+
    (opts.alternates?select('Lines','legSource',['All','Main lines','Alternate lines']):'')+
    select('Stat','legMarket',['All',...opts.markets])+select('Side','legSide',['All','Over','Under'])+
    select('Result','legResult',['All','Pending',...Object.values(outcomes)])+
    select('Failed rule','legRule',['All',...rules])+
    `<input type="search" data-field="search" aria-label="Search player or team" placeholder="Search player or team" value="${esc(S.f.search||'')}">`);
  return head+coverage+filters+(opts.estimateHelp?`<p class="subtle">${esc(opts.estimateHelp)}</p>`:'')+
    grid(4,[metric('Decided legs',(s.won+s.lost).toLocaleString('en-US'),s.won.toLocaleString('en-US')+' hits · '+s.lost.toLocaleString('en-US')+' misses'),
      metric('Hit rate',pct(rate(s),1),'Break-even '+pct(breakeven(s),1)),
      metric('Flat-stake ROI',roi(s)==null?'—':signed(roi(s)*100,1)+'%',s.stake?signed(s.units,1)+' hypothetical units'+(grossRoi(s)!=null&&Math.abs(grossRoi(s)-roi(s))>.0005?' after estimated fees · before fees '+signed(grossRoi(s)*100,1)+'%':''):''),
      metric('Pending',s.pending.toLocaleString('en-US'),s.push+' pushes · '+s.void+' voids')])+
    box('Selection results',tableGroups('Decision',groups(rows,l=>[l.alternate?'Alternate · '+l.decision:l.decision]),'parlay-decisions'),
      'These are leg-level results at captured quotes. Kalshi legs include an estimated Kalshi fee; sportsbook legs have none. Multiple lines on the same player are related observations. Use sample counts and future slates to check any apparent improvement.')+
    byRule(rows,rules)+breakdown(rows)+calibration(rows)+box('Leg history',legTable(rows))+savedResults();
}

function action(act,value){
  if(act==='parlayTrackMore'){S.f.legLimit=(S.f.legLimit||pageSize)+pageSize;return true;}
  if(act!=='parlayTrackDetail')return false;
  const l=legs.find(leg=>leg.k===value);
  if(!l)return true;
  const title=l.name+' · '+legText(l);
  dialog(title,'<p class="subtle" role="status">Loading this leg’s notes and price history…</p>',true);
  feed.day(l.date).then(rows=>rows.find(x=>x.k===value)).then(full=>{
    const open=document.querySelector('#dialog');
    if(!open?.open||!open.textContent.includes(title))return;   // closed, or another leg opened meanwhile
    dialog(title,full?detail(full):empty('This leg is not in the full record.'),true);
  }).catch(()=>dialog(title,empty('The full record for this day could not load. Close this and try again.'),true));
  return true;
}
function detail(l,standalone=false){
  const summary=opts.receipt?
    (standalone?`<h3>${esc(l.name+' · '+legText(l))}</h3><p class="subtle">${notes([l.team+' vs '+l.opp,l.date,'Quoted '+time(l.capturedAt),l.decision])}</p>`:'')+
    opts.receipt(l,adjusted(l))+`<p class="subtle">Price estimate uses today’s formula on the archived quote. ${esc(opts.estimateHelp)}</p>`:'';
  const records=
    `<p>${notes([l.team+' vs '+l.opp,l.date,(opts.startLabel||'Tip')+' '+time(l.tip),l.decision,l.alternate?'Alternate line':opts.alternates?'Main line':''])}</p>
    <p>${notes([l.provider+' '+l.odds,'Quote '+time(l.capturedAt),'First seen '+time(l.firstSeen),'Last seen '+time(l.observedAt),
      l.firstDecision?'First decision '+l.firstDecision:'',l.firstOdds!=null?'First odds '+l.firstOdds:'',l.everSelected?'Previously selected':''])}</p>
    <p>${notes([result(l),l.value==null?'':'Actual '+l.value,l.resultSource,l.graded?'Graded '+time(l.graded):''])}</p>`+opts.detail(l)+
    table(opts.forms.map(x=>x[0]),[opts.forms.map(([,k])=>counts(l.form?.[k]))],{wrap:'box'})+
    `<p>${notes([...(opts.screenNotes?.(l)??l.reasons),...l.flags])}</p>`+
    table(['Rule','Screen result'],Object.entries(l.checks||{}).map(([name,reason])=>[esc(name),esc(reason||'Passed')]),{wrap:'box'});
  return summary?summary+'<details><summary>Quote history, matchup and screening rules</summary>'+records+'</details>':records;
}
return {load,page,action};
}
