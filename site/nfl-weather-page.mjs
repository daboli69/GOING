// GOING LONG Weather: this week's kickoff forecasts, which tested weather effects each game carries into GOING's
// projections and TD model, the forward test of the rain-forecast Under, and the study behind it (research/nfl-weather).
import {get,dataURL,box,grid,metric,table,badge,logo,esc,et} from './ui.mjs';
import {WEATHER_EFFECTS} from './nfl-weather-effects.mjs';
import {CONDITION_LABEL,weatherText} from './nfl-weather.mjs';

export async function loadWeather(){
  const [week,study]=await Promise.all([get(dataURL('nfl-weather.json')),get(dataURL('nfl-weather-study.json'),null)]);
  if(!week?.updated)throw new Error('Weather feed unavailable');
  return {week,study};
}

const STAT_LABEL={fantasy_points_ppr:'fantasy points',passing_yards:'passing yards',passing_tds:'passing TDs',rushing_yards:'rushing yards',
  receiving_yards:'receiving yards',receptions:'receptions',tds:'TDs'};
const POSITIONS=['QB','RB','WR','TE'];
const signedPct=x=>(x>0?'+':'−')+Math.abs(x*100).toFixed(Math.abs(x)<.1?1:0)+'%';
const tone=x=>x<0?'r':'g';
const condBadge=c=>badge(CONDITION_LABEL[c]||c,c==='dome'?'':'r');

// The used effects for one game's conditions, largest per position and stat, the way the projections apply them.
export function gameEffects(conditions){
  const best={};
  for(const c of conditions)for(const [k,e] of Object.entries(WEATHER_EFFECTS)){
    const [cond,pos,stat]=k.split('|');
    if(cond!==c||stat==='fantasy_points_ppr'||Math.abs(e)<.01)continue;
    const key=pos+'|'+stat;
    if(!best[key]||Math.abs(e)>Math.abs(best[key].effect))best[key]={pos,stat,effect:e,cond};
  }
  return POSITIONS.map(pos=>({pos,list:Object.values(best).filter(x=>x.pos===pos)})).filter(x=>x.list.length);
}

function gameCard(g){
  const w=g.weather, roof=w?.roof||g.roof;
  const effects=gameEffects(g.conditions||[]);
  const lines=[];
  if(roof==='retractable')lines.push('<p class="tiny">Retractable roof: open or closed is decided on game day, so no outdoor effect is applied.</p>');
  if(effects.length)lines.push('<div class="tiny"><b>In GOING’s projections</b><ul class="trend-list">'+effects.map(x=>'<li>'+esc(x.pos)+': '+
    x.list.map(e=>esc(STAT_LABEL[e.stat])+' '+badge(signedPct(e.effect),tone(e.effect))).join(' · ')+'</li>').join('')+'</ul></div>');
  else if(roof!=='retractable')lines.push('<p class="tiny subtle">No weather effect applies to this game.</p>');
  if(g.rule)lines.push('<p class="tiny">'+badge('Rain-forecast Under','r')+' Total '+(g.total??'—')+'. Tracked angle, not a GOING pick yet: 58% Unders in GOING’s backtest, 59.7% in the published study.</p>');
  if(g.shift)lines.push('<p class="tiny">TD model: each team’s expected points '+(g.shift>0?'+':'−')+Math.abs(g.shift).toFixed(1)+', for what totals have missed in games like this.</p>');
  if(g.final)lines.push('<p class="tiny subtle">Final '+esc(g.a)+' '+g.final.a+', '+esc(g.h)+' '+g.final.h+'</p>');
  return '<div class="card spot-card"><h3>'+logo(g.a,'nfl')+' '+esc(g.a+' @ '+g.h)+' '+logo(g.h,'nfl')+'</h3>'+
    '<div class="tiny subtle">'+esc(new Date(g.kick).toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'})+' · '+et({iso:g.kick})+' ET · '+(g.venue||''))+'</div>'+
    '<div class="spot-chips"><strong>'+esc(w?weatherText(w):'Forecast not available yet')+'</strong> '+(g.conditions||[]).filter(c=>c!=='dome').map(condBadge).join(' ')+'</div>'+lines.join('')+'</div>';
}

function forwardBox(f){
  const rec=f.graded?`${f.wins}-${f.losses}-${f.pushes}`:'No graded games yet';
  const head=grid(3,[metric('Record',rec,'Under, graded at the total and price 6+ hours before kickoff'),
    metric('Units',f.graded?(f.units>0?'+':'')+f.units:'—',f.roi!=null?'ROI '+(f.roi*100).toFixed(1)+'%':''),
    metric('Waiting',f.pending,'qualifying games not yet final')]);
  const rows=(f.games||[]).map(g=>[esc('Week '+g.week),esc(g.a+' @ '+g.h),g.chance!=null?g.chance+'%':'—',g.total??'—',
    g.final?g.final.a+g.final.h:'—',g.graded?badge(g.graded.result==='win'?'Under ✓':g.graded.result==='loss'?'Over':'Push',g.graded.result==='win'?'g':g.graded.result==='loss'?'r':''):'pending']);
  return box('Forward test: the rain-forecast Under',head+(rows.length?table(['Week','Game','Rain chance','Total','Points','Result'],rows,{cls:'compact'}):
    '<p class="subtle">No game has qualified since Week 15 yet. A game qualifies with a 50%+ chance of rain in the game window, no snow and above 34°F, outdoors.</p>')+
    '<p class="tiny">This is the independent check. The backtest shares its seasons with the published study, so it cannot confirm the edge alone. GOING will not list it as a pick before 40 graded games.</p>');
}

function studyBox(s){
  if(!s)return '';
  const B=s.blend, era=s.W1.by_era, all=s.W1.all;
  const n=B?.summary||{};
  const agree=B?box('GOING’s data and the published study',
    grid(4,[metric('Confirmed',n['confirmed']??0,'GOING finds it too'),metric('Consistent',n['consistent, GOING sample too small']??0,'agrees; GOING’s sample alone is too small'),
      metric('Conflicts',n['conflict']??0,'none found'),metric('Not checkable',n['GOING has too few games']??0,'too few games in GOING’s data')])+
    '<p class="subtle">Each finding was checked on observed weather with the study’s own definitions, so the comparison is like with like. Then both were turned into forecast terms, since only the forecast is known before kickoff, and combined with each weighted by how precise it is. The study’s uncertainty is widened by half because some of its cutoffs were chosen after seeing the data.</p>'+
    blendTable(B)+totalsTable(B)):'';
  const w1=table(['Seasons','Games','Record','Under rate','ROI','Points vs total'],[['GOING, 2010 to Week 14 2026',all],['GOING, 2010-17',era['2010-17']],['GOING, 2018-26',era['2018-26']]]
    .map(([k,x])=>[k,x.games,x.record,(x.win*100).toFixed(1)+'%',(x.roi>0?'+':'')+(x.roi*100).toFixed(1)+'%',x.avg_vs_total]).concat([['Published study, 2001-26',478,'281-190-7','59.7%','+15.7%','—']]),{cls:'compact'});
  return agree+box('Betting the Under when rain is forecast',w1+'<p class="tiny">The two backtests share most of their seasons, so they are not two independent confirmations. The forward test above is.</p>');
}

const POS_COLS=['QB','RB','WR','TE'];
function blendTable(B){
  const conds=['rain','wind15','wind20','cold20','snow','dome'];
  const cellHtml=x=>x?'<span title="Study '+signedPct(x.article)+' · GOING '+signedPct(x.going)+'">'+badge(signedPct(x.blended),Math.abs(x.blended)<.02?'':tone(x.blended))+'</span>'+
    '<div class="tiny subtle">'+signedPct(x.article)+' / '+signedPct(x.going)+'</div>':'—';
  return '<h3>Fantasy points against each player’s own average, before kickoff</h3>'+table(['Forecast',...POS_COLS],conds.map(c=>[esc(CONDITION_LABEL[c]),
    ...POS_COLS.map(p=>cellHtml(B.blend[c+'|'+p+'|fantasy_points_ppr']))]),{cls:'compact'})+
    '<p class="tiny">Big number: the combined effect GOING uses. Small: study / GOING. Passing yards and catches use the specific stat where either study measured it, and these numbers where neither did.</p>';
}
function totalsTable(B){
  const rows=[['rain','Rain likely'],['wind20','Wind 20+ mph'],['cold20','20°F or colder'],['snow','Snow']].map(([k,l])=>{
    const x=B.totals[k];if(!x)return null;
    const f=v=>(v>0?'+':'')+v.toFixed(1);
    return [l,f(x.article),f(x.going)+' <span class="tiny subtle">('+x.going_games+' games)</span>',badge(f(x.blended),x.blended<0?'r':'g'),(x.blended/2>0?'+':'')+(x.blended/2).toFixed(2)];
  }).filter(Boolean);
  return '<h3>What the betting total misses</h3>'+table(['Forecast','Study','GOING','Combined','Each team in the TD model'],rows,{cls:'compact'})+
    '<p class="tiny">Points the final total landed against the betting total. The study’s Under rates are converted to points; snow games have gone over because totals drop for snow that does not cut scoring.</p>';
}

export function weatherPage(data){
  const {week,study}=data||{};
  const head='<h1>Weather</h1><p class="subtle">This week’s kickoff forecasts, what each one changes in GOING’s player projections and TD model, and how the weather angles have actually done. Effects combine GOING’s own data with a published weather study, each weighted by how precise it is.</p>';
  if(!week)return head+box('This week','<p class="subtle">Weather is not available right now.</p>');
  const slate=week.slate||[];
  const outdoor=slate.filter(g=>(g.weather?.roof||g.roof)!=='dome');
  const summary=grid(4,[metric('Outdoor games',outdoor.length,slate.length-outdoor.length+' indoors'),
    metric('Rain likely',slate.filter(g=>g.rule).length,'rain-forecast Unders tracked'),
    metric('Wind 15+ mph',slate.filter(g=>(g.conditions||[]).some(c=>c.startsWith('wind'))).length,slate.filter(g=>(g.conditions||[]).includes('wind20')).length+' at 20+'),
    metric('Snow or 20°F and below',slate.filter(g=>(g.conditions||[]).some(c=>c==='snow'||c==='cold20')).length)]);
  const order=g=>(g.conditions||[]).filter(c=>c!=='dome').length?0:(g.weather?.roof||g.roof)==='dome'?2:1;
  const cards=[...slate].sort((a,b)=>order(a)-order(b)||a.kick.localeCompare(b.kick)).map(gameCard).join('');
  const label=week.week?(week.week.type==='REG'?'Week '+week.week.week:week.week.type):'This week';
  return head+summary+box(label+' forecasts','<div class="grid two">'+cards+'</div><p class="tiny">Forecasts from Open-Meteo at each stadium, for the kickoff hour and the two after. Updated every 15 minutes; last '+
    esc(new Date(week.updated).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+' ET.</p>')+
    forwardBox(week.forward||{})+studyBox(study);
}
