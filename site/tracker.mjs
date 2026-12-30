// Research views over the public pick record.
import {per100,luckNote} from './plain-chance.mjs';
import {series} from './visuals.mjs';
import {current as S,esc,box,grid,metric,table,cell,info,empty,tools,btn,action,select,dateAdd,dateKey,round,pct,local,keep,toast,get,dataURL} from './ui.mjs';
import {href,viewDefaults,sections} from './config.mjs';
import {heat,signed} from './math.mjs';
import {toolLabel,isModelTool,rate,roi,grossRoi,roiRange,familyZ,breakeven,brier,units,edgeOverPrice,edgeT,picksNeeded} from './track-core.mjs';
import {isCollege,collegePickLabel} from './college-core.mjs';
import {trackerFeed} from './tracker-feed.mjs';
import {trackerDimensions,filterDimensions,trackerLabel,trackerRows,trackerScope,trackerStats,trackerGroups,uniqueTrackerPicks,headlineRows,splitPriced} from './tracker-explore.mjs';

const feed=trackerFeed('picks','index');
const savedView='tracker-view';
const periods=['All recorded','Today','Yesterday','Last 7 days','Last 30 days','Custom'];
const orders=['Decisions','ROI','Hit rate'];
const samples=['0','5','10','25','50','100'];
const results=['Graded','All','Hit','Miss','Push','Void','Pending'];
const resultName={won:'Hit',lost:'Miss',push:'Push',void:'Void'};
let memberships=[],index={},notice='',lag=null;

export async function trackerLoad(){
  const [data,best]=await Promise.all([feed(),get(dataURL('best-bets.json'),null)]);
  ({index,notice}=data);lag=best?.today===dateKey()?best.lag??null:null;
  memberships=trackerRows(data.rows);
}
function settings(f){
  const defaults=viewDefaults.tracker;
  const saved={...defaults};
  for(const [key,value] of Object.entries(defaults)){
    if(typeof f?.[key]===typeof value)saved[key]=f[key];
  }
  if(!Object.hasOwn(trackerDimensions,saved.trackerGroup))saved.trackerGroup=defaults.trackerGroup;
  if(!Object.hasOwn(trackerDimensions,saved.trackerSplit))saved.trackerSplit='';
  return saved;
}
function dates(f){
  const today=dateKey();
  if(f.window==='Today')return {from:today,to:today};
  if(f.window==='Yesterday')return {from:dateAdd(today,-1),to:dateAdd(today,-1)};
  if(f.window==='Last 7 days')return {from:dateAdd(today,-6),to:today};
  if(f.window==='Last 30 days')return {from:dateAdd(today,-29),to:today};
  return f.window==='Custom'?{from:f.trackerFrom,to:f.trackerTo}:{};
}
export function trackerAction(act,v){
  if(act==='trackerMoreHistory'){
    S.f.trackerHistoryLimit=(S.f.trackerHistoryLimit||40)+40;
    return true;
  }
  if(act==='trackerDrill'){
    const pairs=JSON.parse(v), f=S.f;
    f.trackerPrevious=settings(f);
    for(const [key,value] of pairs){
      if(key==='week'&&/^\d{4}-\d\d-\d\d$/.test(value)){
        const {from,to}=dates(f), end=dateAdd(value,6);
        f.window='Custom';
        f.trackerFrom=from&&from>value?from:value;
        f.trackerTo=to&&to<end?to:end;
      }else if(filterDimensions.includes(key))f[key]=value;
    }
  }else if(act==='trackerBack'&&S.f.trackerPrevious){
    S.f=S.f.trackerPrevious;
  }else if(act==='trackerReset'){
    S.f=settings({});
  }else if(act==='trackerSave'){
    try{keep(savedView,settings(S.f));toast('Tracker view saved in this browser.');}
    catch{toast('Could not save the tracker view.');}
  }else if(act==='trackerRestore'){
    S.f=settings(local(savedView,{}));
  }else return false;
  S.f.trackerHistoryLimit=40;
  S.sort=null;
  return true;
}
const ago=iso=>{if(!iso)return 'not yet';const m=Math.round((Date.now()-Date.parse(iso))/60000);return m<2?'just now':m<90?m+' min ago':m<36*60?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago';};
const record=s=>`${s.won.toLocaleString()}–${s.lost.toLocaleString()}${s.push?' · '+s.push+' pushes':''}${s.void?' · '+s.void+' void':''}`;
const unitsText=x=>x==null?'—':signed(x,1)+'u';
const captureTime=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortGeneric'});
const brierCell=s=>brier(s)==null?'—':round(brier(s),3);
const hitCell=s=>{
  // Colored by the edge over the price; a mix of priced and unpriced picks has no single break-even to compare with.
  const hit=rate(s), edge=edgeOverPrice(s), allPriced=s.exN===s.won+s.lost;
  return hit==null?cell('—','none'):cell(pct(hit,1),edge==null||!allPriced?'':heat(edge,0,.03));
};

function dimensionOptions(rows,key,selected){
  const values=new Set(rows.map(trackerDimensions[key].value));
  if(selected)values.add(selected);
  return [['','All'],...[...values].map(v=>[v,trackerLabel(key,v)]).sort((a,b)=>a[1].localeCompare(b[1]))];
}
const checkbox=(label,key,value)=>`<label class="field"><input type="checkbox" data-field="${key}" ${value?'checked':''}> ${label}</label>`;
const dateField=(label,key,value)=>`<label class="field">${label} <input type="date" data-field="${key}" aria-label="${label}" value="${esc(value)}"></label>`;

function filters(f,options){
  const advanced=filterDimensions.slice(3);
  const controls=tools([
    select('League','sport',[['','All leagues'],...Object.values(sections).map(({league})=>league)]),
    select('Pick category','kind',[['','All picks'],'Model picks','Prop picks','Game picks']),
    select('Market','market',dimensionOptions(options,'market',f.market)),
    select('Period','window',periods),
    `<button type="button" class="pill outline" aria-expanded="${f.trackerAdvanced}" ${action('flip','trackerAdvanced')}>${f.trackerAdvanced?'Fewer filters':'More filters'}</button>`
  ].join(''),'tracker-controls');
  const customDates=f.window==='Custom'?tools(dateField('From','trackerFrom',f.trackerFrom)+dateField('Through','trackerTo',f.trackerTo),'tracker-controls'):'';
  const extra=f.trackerAdvanced?tools(advanced.map(key=>select(trackerDimensions[key].label,key,dimensionOptions(options,key,f[key]))).join('')+
    checkbox('Only sides the tool leaned toward','lean',f.lean),'tracker-controls'):'';
  const active=advanced.filter(key=>f[key]).map(key=>btn(esc(trackerLabel(key,f[key]))+' ×','set',key+':','outline')).join('');
  return box('Filters',controls+customDates+extra+tools(active+
    (f.trackerPrevious?btn('Back to comparison','trackerBack',''):'')+
    btn('Reset','trackerReset','','outline')+btn('Save view','trackerSave','','outline')+
    (local(savedView,null)?btn('Restore saved view','trackerRestore','','outline'):'')+
    (f.lean&&!f.trackerAdvanced?'<span class="subtle">Tool leans only</span>':''),
    'tracker-controls'),'Combine filters to inspect the same slice in the summary, comparison, and pick history.');
}

const edgeCell=s=>{const e=edgeOverPrice(s);return e==null?'—':cell(per100(e),e>0?'good heat':e<0?'bad heat':'');};
const tCell=(s,z)=>{const t=edgeT(s);return t==null?'—':cell(round(t,1),t>=z?'good heat':t<=-z?'bad heat':'');};
const neededCell=(s,z)=>{const e=edgeOverPrice(s),n=picksNeeded(s,z);return e==null?'—':n==null?'no edge yet':n===0?'proven':n>100000?'over 100,000 more':n.toLocaleString('en-US')+' more';};
const rangeCell=r=>r?cell(signed(r[0]*100,1)+' to '+signed(r[1]*100,1)+'%',r[0]>0?'good heat':r[1]<0?'bad heat':''):'—';
function roiNote(s){
  const r=roiRange(s),g=grossRoi(s);
  return (r?'95% '+signed(r[0]*100,1)+' to '+signed(r[1]*100,1)+'% by game':'Flat 1-unit stake')+
    (g!=null&&Math.abs(g-roi(s))>.0005?' · before fees '+signed(g*100,1)+'%':'');
}
function comparison(rows,f){
  const dims=[f.trackerGroup];
  if(f.trackerSplit&&f.trackerSplit!==f.trackerGroup)dims.push(f.trackerSplit);
  const dimensionOptions=Object.entries(trackerDimensions).map(([key,{label}])=>[key,label]);
  const controls=tools(select('Group by','trackerGroup',dimensionOptions)+
    select('Then by','trackerSplit',[['','None'],...dimensionOptions])+
    select('Rank by','trackerOrder',orders)+select('Minimum decisions','trackerMin',samples.map(n=>[n,n==='0'?'Any sample':n])), 'tracker-controls');
  // The models behind an ensemble are not separate picks, so they are left out unless asked for, as in the headline numbers.
  const groups=trackerGroups(headlineRows(rows,f.tool),dims,Number(f.trackerMin),f.trackerOrder);
  const maxRoi=Math.max(.01,...groups.map(({stats})=>Math.abs(roi(stats)??0)));
  const z=familyZ(groups.length);
  const tz=Math.max(2,z);
  const body=table([dims.map(key=>trackerDimensions[key].label).join(' / '),'Decisions','Priced','Record','Hit rate','Break-even','Extra wins','t','Picks needed','Units','ROI','Family 95% range','Waiting'],
    groups.map(({values,stats:s})=>{
      const label=values.map((v,i)=>trackerLabel(dims[i],v)).join(' · ');
      const result=roi(s);
      const bar=result==null?'—':`<div class="tracker-roi" data-positive="${result>=0}" style="--roi-size:${Math.abs(result)/maxRoi*50}%">
        <span aria-hidden="true"></span><strong>${signed(result*100,1)}%</strong></div>`;
      return [cell(btn(esc(label),'trackerDrill',JSON.stringify(dims.map((key,i)=>[key,values[i]])),'outline tracker-drill')),
        s.won+s.lost,s.stake,esc(record(s)),hitCell(s),pct(breakeven(s),1),edgeCell(s),tCell(s,tz),neededCell(s,tz),unitsText(s.stake?s.units:null),bar,rangeCell(roiRange(s,z)),s.pending];
    }),{sort:'tracker-comparison',cls:'standard record-list comparison-records',limit:20,wrap:'box',empty:'No groups match these filters and sample size.'});
  return box('Compare results',controls+body,
    'Select a group to filter the tracker to it. Extra wins is how many more (or fewer) of every 100 picks won than their prices needed, fees included: the honest test of a record, since a favorite that wins as often as its price says has no edge. t counts each game once; Picks needed is how many more priced picks, at this edge, it would take for t to reach '+tz.toFixed(1)+' (2, raised for the '+groups.length+' groups compared). ROI uses one unit per priced win or loss, after the estimated Kalshi fee. Ranges treat each game as one draw and are widened for the '+groups.length+' groups compared, so only a range entirely above zero is evidence of an edge. A pick can appear in several tool rows and counts once within each row.');
}

function describe(p){
  if(p.sport==='ufc')return `${esc(p.player)} to win <span class="muted">vs ${esc(p.opponent)}</span>`;
  if(isCollege(p.sport)){
    const pick=esc(collegePickLabel(p))+(p.market==='Winner'?' to win':' '+(p.market==='Spread'?signed(p.line,1):esc(p.line)));
    return `${pick} <span class="muted">· ${esc(p.awayName)} vs ${esc(p.homeName)}</span>`;
  }
  if(p.kind==='model')return `${esc(p.side)} to win <span class="muted">vs ${esc(p.side===p.h?p.a:p.h)}</span>`;
  return `${esc(p.player)} <span class="muted">${esc(p.side)} ${esc(p.line)} ${esc(p.market)}</span>`;
}

function history(picks,rows,f){
  const toolsByPick=new Map();
  for(const {p,t} of rows){
    if(!toolsByPick.has(p.k))toolsByPick.set(p.k,new Set());
    toolsByPick.get(p.k).add(toolLabel(t));
  }
  const current=picks.filter(({p})=>f.trackerResult==='All'||(f.trackerResult==='Graded'?!!p.result:(resultName[p.result]??'Pending')===f.trackerResult))
    .sort((a,b)=>String(b.p.start||b.p.date).localeCompare(String(a.p.start||a.p.date)));
  const limit=f.trackerHistoryLimit||40;
  const body=table(['Date','League','Pick','Tools','Price','Chance','Result','Actual','Units','Captured','Model version'],current.slice(0,limit).map(({p,m})=>{
    const source=trackerDimensions.provider.value({p}),u=source==='Unpriced'?null:units(p.result,p.odds,p.provider);
    return [esc(p.date),esc(p.sport.toUpperCase()),cell(describe(p)),esc([...toolsByPick.get(p.k)].join(' · ')),
      source==='Unpriced'?'—':esc(p.odds+' · '+source),pct(m.prob,1),cell(resultName[p.result]??'Pending',p.result==='won'?'good heat':p.result==='lost'?'bad heat':''),
      esc(p.value??'—'),u==null?'—':unitsText(u),p.at?esc(captureTime(p.at)):'—',esc(p.version??'—')];
  }),{wrap:'box',cls:'standard record-list history-records',empty:'No picks match this result filter.'});
  const more=current.length>limit?tools(btn('Show '+Math.min(40,current.length-limit)+' more','trackerMoreHistory','','outline')+
    `<span class="subtle">${limit.toLocaleString()} of ${current.length.toLocaleString()}</span>`):'';
  return box('Pick history',tools(select('History result','trackerResult',results)+`<span class="subtle">${current.length.toLocaleString()} matching picks</span>`,'tracker-controls')+body+more);
}

function modelChecks(rows,picks,all){
  const models=trackerGroups(rows.filter(r=>isModelTool(r.t)),['tool'],0,'Decisions');
  const modelTable=table(['Model','Decisions','Record','Hit rate','Brier','Log loss'],models.map(({values:[t],stats:s})=>[
    esc(toolLabel(t)),s.won+s.lost,esc(record(s)),hitCell(s),brierCell(s),s.brierN?round(s.ll/s.brierN,3):'—'
  ]),{sort:'tracker-models',cls:'compact record-list model-records'});
  const bins=Array.from({length:10},()=>({p:0,y:0,n:0}));
  for(const {p,m} of picks){
    if(!Number.isFinite(m.prob)||m.prob<0||m.prob>1||!['won','lost'].includes(p.result))continue;
    const bin=bins[Math.min(9,Math.floor(m.prob*10))];
    bin.p+=m.prob;bin.y+=Number(p.result==='won');bin.n++;
  }
  const calibration=bins.some(b=>b.n)?box('Calibration',calChart(bins)+table(['Stated chance','Picks','Average stated','Happened'],
    bins.flatMap((b,i)=>b.n?[[`${i*10}–${i*10+10}%`,b.n,pct(b.p/b.n,1),cell(pct(b.y/b.n,1),heat(b.y/b.n-b.p/b.n,0,.05))]]:[]),
    {cls:'compact'}),'Reliable probability estimates sit near the diagonal.'):empty('Calibration appears once picks with recorded chances have results.');
  return `<details class="details tracker-models"><summary>Model comparison and calibration</summary>
    ${all.brierN?`<p class="subtle">Brier score · ${brierCell(all)} across ${all.brierN.toLocaleString('en-US')} decided picks with probabilities. Lower is better.</p>`:''}
    ${models.length?box('Models head to head',modelTable,'Lower Brier scores and log loss indicate better probability estimates.'):''}${calibration}</details>`;
}

// One line each for NBA, NFL and Book Lag, so "how did today do" needs no filters.
export function todayCard(rows,lag,today=dateKey()){
  const line=(name,won,lost,left,path='')=>won+lost+left?`<li><strong>${path?`<a href="${href(path)}">${name}</a>`:name}</strong><span>${won+lost?`${won} hit, ${lost} missed`:'None graded yet'}</span><span class="subtle">${left} to come</span></li>`:'';
  const picks=sport=>{const s=trackerStats(uniqueTrackerPicks(headlineRows(trackerScope(rows,{sport:sport.toUpperCase(),lean:true},{from:today,to:today}))));return line(sport.toUpperCase()+' picks',s.won,s.lost,s.pending);};
  const lagged=(s,path)=>lag?.[s]?line(s.toUpperCase()+' Book Lag'+(s==='nfl'?' (this week)':''),lag[s].won,lag[s].lost,Math.max(0,lag[s].n-lag[s].won-lag[s].lost),path):'';
  const html=picks('nba')+picks('nfl')+lagged('nba','up/book-lag.html')+lagged('nfl','long/book-lag.html');
  return html?box('Today so far',`<ul class="today-card">${html}</ul>`):'';
}
export function trackerPage(){
  const f=S.f, range=dates(f);
  const head=`<h1>Pick Tracker ${info('The tracker records pregame picks and grades them from reported results. ROI uses the price at capture and a flat one-unit stake per priced win or loss. Most prices are Kalshi’s and serve as a benchmark, not a bet at your sportsbook. Those returns include an estimated Kalshi fee: 7% × price × (1 − price) on an order of 100 contracts. Until December 30 the fee was rounded up to a cent on every contract, which made returns look worse.')}</h1>`+
    (index.updated?`<p class="subtle">Updated ${ago(index.updated)} · ${(index.picks??0).toLocaleString()} picks recorded</p>`:'')+
    (notice?`<p class="subtle" role="status">${esc(notice)}</p>`:'')+
    tools(`<a class="pill outline" href="${href('up/parlay-tracker.html')}">NBA parlay legs</a><a class="pill outline" href="${href('long/parlay-tracker.html')}">NFL parlay legs</a>`);
  if(!memberships.length)return head+(notice?'':box('',empty('No picks recorded yet.')));
  const options=trackerScope(memberships,{sport:f.sport,kind:f.kind},range);
  const scoped=trackerScope(options,f);
  const picks=uniqueTrackerPicks(headlineRows(scoped,f.tool)), all=trackerStats(picks), groups=splitPriced(picks);
  // A hit rate means something only beside the price it had to beat, so picks without a price are counted apart.
  const priced=trackerStats(groups.priced), unpriced=trackerStats(groups.unpriced), even=breakeven(priced);
  const metrics=grid(3,[
    metric('Decided picks',(all.won+all.lost).toLocaleString('en-US'),record(all)),
    metric('Hit rate, priced picks',pct(rate(priced),1),even==null?'No priced results yet':'Needed '+pct(even,1)+' to break even'),
    metric('Hit rate, no price',pct(rate(unpriced),1),unpriced.won+unpriced.lost?(unpriced.won+unpriced.lost).toLocaleString('en-US')+' picks, mostly favorites to win':'Every pick here has a price'),
    metric('Net units',unitsText(all.stake?all.units:null),all.stake.toLocaleString()+' priced decisions'),
    metric('Estimated ROI after fees',roi(all)==null?'—':signed(roi(all)*100,1)+'%',all.stake?roiNote(all):'Awaiting priced results'),
    metric('Extra wins against the price',per100(edgeOverPrice(all)),edgeT(all)==null?'Awaiting priced results':luckNote(edgeT(all))+' (t '+round(edgeT(all),1)+') · '+
      (picksNeeded(all)==null?'not ahead of the price yet':picksNeeded(all)===0?'enough picks to be more than luck':picksNeeded(all).toLocaleString('en-US')+' more picks to be more than luck')),
    metric('Closing line',all.clvN?per100(all.clv/all.clvN):'—',all.clvN?all.clvN.toLocaleString('en-US')+' picks on an unchanged line · '+pct(all.clvUp/all.clvN,0)+' moved our way. Kalshi’s asking price usually falls as its spread narrows before a game, so this reads low':'Needs picks whose line did not move'),
    metric('Pending',all.pending.toLocaleString('en-US'),'Awaiting results')
  ]);
  const controls=filters(f,options);
  if(range.from&&range.to&&range.from>range.to)return head+controls+box('',empty('The From date must be on or before the Through date.'));
  // The parlay pages could not save full lists on these days.
  const gap=(!f.sport||f.sport==='NBA')&&(!range.from||range.from<='2026-12-27')&&(!range.to||range.to>='2026-12-22')&&range.from?'<p class="callout">NBA props from December 22 to 27 are incomplete: only a few picks per game were saved, so short periods that include those days say little.</p>':'';
  const jumps=[['summary','Summary'],['filters','Filters'],['compare','Compare'],['history','History'],['checks','Models']];
  const nav='<nav class="draft-jumps tracker-nav" aria-label="Tracker sections">'+jumps.map(([key,label])=>btn(label,'trackerJump',key)).join('')+'</nav>';
  const context=[f.sport||'All leagues',f.kind||'All picks',f.market,f.window==='Custom'?[range.from||'Start',range.to||'Today'].join(' – '):f.window,
    ...filterDimensions.slice(3).filter(key=>f[key]).map(key=>trackerLabel(key,f[key])),f.lean?'Tool leans only':''].filter(Boolean).join(' · ');
  const decided=all.won+all.lost;
  const split=decided?`<div class="tracker-split">
    <span>${all.won.toLocaleString('en-US')} wins</span>
    <span>${all.lost.toLocaleString('en-US')} losses</span>
    <div aria-hidden="true" style="--wins:${100*all.won/decided}%"></div>
  </div>`:'';
  const daily=new Map();
  for(const {p} of picks){
    if(!p.date||!['won','lost'].includes(p.result))continue;
    const day=daily.get(p.date)||{count:0,hits:0,priced:0,net:0};
    day.count++;
    day.hits+=Number(p.result==='won');
    const net=units(p.result,p.odds,p.provider);
    if(Number.isFinite(net)){day.priced++;day.net+=net;}
    daily.set(p.date,day);
  }
  const datesShown=[...daily.keys()].sort().slice(-14);
  const trend=datesShown.length>1?series('Daily hit rate · last '+datesShown.length+' graded dates',datesShown.map(date=>{
    const d=daily.get(date);
    return {value:100*d.hits/d.count,label:date+' · '+d.hits+'/'+d.count+' hit · '+pct(d.hits/d.count,1)+(d.priced?' · '+unitsText(d.net)+' on '+d.priced+' priced':'')};
  }),null,100):'';
  const summary=`<p class="subtle">${esc(context)}</p>`+metrics+split+trend+
    (f.trackerPrevious?tools(btn('Back to comparison','trackerBack','','outline')):'');
  const bodies=[summary,controls,comparison(scoped,f),history(picks,scoped,f),modelChecks(scoped,picks,all)];
  return head+todayCard(memberships,lag)+gap+nav+jumps.map(([key],i)=>`<div class="tracker-${key}" id="tracker-${key}">${bodies[i]}</div>`).join('');
}
function calChart(bins){
  const W=380,H=220,pad=30,X=v=>pad+v*(W-2*pad),Y=v=>H-pad-v*(H-2*pad);
  const grid=[0,.25,.5,.75,1].map(v=>`<line x1="${X(0)}" x2="${X(1)}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--edge)"/><text x="${X(0)-6}" y="${Y(v)+4}" text-anchor="end" fill="var(--sub)" font-size="10">${v*100}%</text><text x="${X(v)}" y="${H-pad+14}" text-anchor="middle" fill="var(--sub)" font-size="10">${v*100}%</text>`).join('');
  const max=Math.max(...bins.map(b=>b.n));
  const dots=bins.filter(b=>b.n).map(b=>`<circle tabindex="0" data-reading aria-label="${b.n} picks · expected ${pct(b.p/b.n,1)} · actual ${pct(b.y/b.n,1)}" cx="${X(b.p/b.n)}" cy="${Y(b.y/b.n)}" r="${3+7*Math.sqrt(b.n/max)}" fill="var(--accent)" fill-opacity=".8"><title>${b.n} picks: stated ${Math.round(b.p/b.n*100)}%, happened ${Math.round(b.y/b.n*100)}%</title></circle>`).join('');
  return `<div class="cal-read"><svg role="group" aria-label="Calibration: stated chance on the horizontal axis, how often it happened on the vertical axis" class="chart-svg" viewBox="0 0 ${W} ${H}">${grid}<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="var(--sub)" stroke-dasharray="4 4"/>${dots}<text x="${W/2}" y="${H-4}" text-anchor="middle" fill="var(--sub)" font-size="10">Stated chance</text></svg><output>Choose a point to compare expected and actual hit rates.</output></div>`;
}
