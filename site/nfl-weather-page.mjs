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
    if(cond!==c||stat==='fantasy_points_ppr')continue;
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
  else if(roof!=='retractable')lines.push('<p class="tiny subtle">No tested weather effect applies to this game.</p>');
  if(g.rule)lines.push('<p class="tiny">'+badge('Rain-forecast Under','r')+' Total '+(g.total??'—')+'. Tracked angle, not a GOING pick: past games with this forecast went 58% to the Under. '+
    'The TD model trims each team '+Math.abs(g.shift).toFixed(1)+' points.</p>');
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
  const era=s.W1.by_era, all=s.W1.all;
  const w1=table(['Seasons','Games','Record','Under rate','ROI','Points vs total'],[['2010 to Week 14 2026',all],['2010-17',era['2010-17']],['2018-26',era['2018-26']]]
    .map(([k,x])=>[k,x.games,x.record,(x.win*100).toFixed(1)+'%',(x.roi>0?'+':'')+(x.roi*100).toFixed(1)+'%',x.avg_vs_total]),{cls:'compact'});
  const W2=s.W2, w2rows=[['Rain likely (50%+)','forecast_rain'],['Wind 15–19 mph','forecast_wind_15_19'],['Wind 20+ mph','forecast_wind_20'],
    ['20°F or colder','forecast_cold_20'],['Snow','forecast_snow']].map(([l,k])=>[l,W2[k].games,(W2[k].mean_vs_total>0?'+':'')+W2[k].mean_vs_total,
    W2[k].ci[0]+' to '+W2[k].ci[1],W2[k].pass?badge('Used','g'):badge('Not used')]);
  const w2=table(['Forecast','Games','Points vs total','95% range','In the TD model'],w2rows,{cls:'compact'});
  // Position grid: fantasy points by condition, used cells in color.
  const conds=['rain','wind15','wind20','cold20','snow','dome'];
  const grid3=table(['Condition',...POSITIONS],conds.map(c=>[esc(CONDITION_LABEL[c]),...POSITIONS.map(p=>{
    const x=s.W3[c+'|'+p+'|fantasy_points_ppr'];
    return x?(x.pass?badge(signedPct(x.effect),tone(x.effect)):'<span class="subtle">'+signedPct(x.effect)+'</span>'):'—';
  })]),{cls:'compact'});
  return box('What the weather study found',
    '<p class="subtle">Checked on GOING’s own data: 3,259 outdoor games from 2010, airport weather observations and the weather forecast published 6+ hours before each kickoff. The claims came from a published fantasy football study; every number here is our own.</p>'+
    '<h3>Betting the Under when rain is forecast</h3>'+w1+
    '<h3>What the betting total missed</h3>'+w2+'<p class="tiny">Only rain beat the total by a reliable margin. Totals already move for weather; in rain they moved about 2 points too little.</p>'+
    '<h3>Fantasy points against each player’s own average</h3>'+grid3+
    '<p class="tiny">Colored: passed the test (95% range excludes zero, same direction in 2018-22 and 2023-26) and used in GOING’s projections for the stats that passed. Gray: not reliable enough to use. Conditions never stack: the largest effect applies.</p>');
}

export function weatherPage(data){
  const {week,study}=data||{};
  const head='<h1>Weather</h1><p class="subtle">This week’s kickoff forecasts, what each one changes in GOING’s player projections and TD model, and how the weather angles have actually done. Only effects that held up in testing are used.</p>';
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
