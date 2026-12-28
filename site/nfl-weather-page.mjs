// GOING LONG Weather section. Weather Plays: this week's games with lines, the forecast, the total play and player leans
// the research supports, and the forward record. Weather Research: the published study's findings beside GOING's own
// check (research/nfl-weather).
import {bet,gameBets} from './bet-slip.mjs';
import {nflWeekName} from './season.mjs';
import {get,dataURL,box,grid,metric,table,badge,logo,esc,et} from './ui.mjs';
import {WEATHER_EFFECTS} from './nfl-weather-effects.mjs';
import {CONDITION_LABEL,weatherText,weatherEffect,totalPlay,TOTAL_PLAYS,heavyRain,heavySnow} from './nfl-weather.mjs';
import {ARTICLE} from './nfl-weather-article.mjs';

export async function loadWeather(){
  const [week,study]=await Promise.all([get(dataURL('nfl-weather.json')),get(dataURL('nfl-weather-study.json'),null)]);
  if(!week?.updated)throw new Error('Weather feed unavailable');
  return {week,study};
}

const STAT_LABEL={fantasy_points_ppr:'fantasy points',passing_yards:'passing yards',passing_tds:'passing TDs',rushing_yards:'rushing yards',
  receiving_yards:'receiving yards',receptions:'receptions',tds:'TDs'};
const POSITIONS=['QB','RB','WR','TE'];
const signedPct=x=>Math.abs(x)<.0005?'0%':(x>0?'+':'−')+Math.abs(x*100).toFixed(Math.abs(x)<.1?1:0)+'%';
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

const fmtLine=x=>{const n=Number(x);return x==null||!Number.isFinite(n)?'—':(n>0?'+':'')+n;};
const MARKET_LABEL={Passing:'passing yards',Receiving:'receiving yards',Receptions:'receptions',Rushing:'rushing yards'};
// Player leans: props where the tested weather effect moves GOING's projection away from the line, on the side the
// weather pushes. Prop lines already move with forecasts, so these are leans, not tested edges.
export function playerLeans(rows,gameId,limit=6){
  const seen=new Set(), out=[];
  for(const r of rows||[]){
    if(String(r.game?.id)!==String(gameId)||!r.weatherShift||r.projection==null||r.unadjusted==null)continue;
    const line=Number(r.quote?.line);if(!Number.isFinite(line)||line<=0||!MARKET_LABEL[r.stat])continue;
    const k=r.player?.id+'|'+r.stat;if(seen.has(k))continue;seen.add(k);
    const gap=r.projection-line, side=gap<0?'Under':'Over';
    if(Math.sign(gap)!==Math.sign(r.weatherShift.effect)||Math.abs(gap)/line<.05)continue;
    // A weather play: the weather flips the side, or supplies at least a quarter of the gap to the line.
    const flips=Math.sign(r.unadjusted-line)!==Math.sign(gap), share=Math.abs(r.projection-r.unadjusted)/Math.abs(gap);
    if(!flips&&share<.25)continue;
    out.push({name:r.player.name,pos:r.player.pos,team:r.player.team,stat:r.stat,line,side,projection:r.projection,before:r.unadjusted,
      effect:r.weatherShift.effect,label:r.weatherShift.label,flips,share,price:side==='Under'?r.quote.under:r.quote.over,
      provider:r.quote.provider,edge:Math.abs(gap)/line});
  }
  return out.sort((a,b)=>b.edge-a.edge).slice(0,limit);
}
// Fantasy: named players by the combined fantasy-points effect for their position.
// Each team's starters by their main prop line: QB1 (passing), RB1 (rushing), WR1-2 and TE1 (receiving).
const STARTERS={QB:['Passing',1],RB:['Rushing',1],WR:['Receiving',2],TE:['Receiving',1]};
function fantasyCalls(rows,g){
  const best=new Map();
  for(const r of rows||[]){
    const p=r.player, s=STARTERS[p?.pos];
    if(String(r.game?.id)!==String(g.id)||!s||r.stat!==s[0]||!Number.isFinite(Number(r.quote?.line)))continue;
    const k=p.id;if(!best.has(k)||best.get(k).line<Number(r.quote.line))best.set(k,{p,line:Number(r.quote.line)});
  }
  const picks=[];
  for(const team of new Set([...best.values()].map(x=>x.p.team)))for(const [pos,[,n]] of Object.entries(STARTERS))
    picks.push(...[...best.values()].filter(x=>x.p.team===team&&x.p.pos===pos).sort((a,b)=>b.line-a.line).slice(0,n));
  return picks.map(({p})=>({p,e:weatherEffect(g.weather,p.pos,'Fantasy')})).filter(x=>x.e&&Math.abs(x.e.effect)>=.03).sort((a,b)=>a.e.effect-b.e.effect);
}

function gameCard(g,rows){
  const w=g.weather, roof=w?.roof||g.roof;
  const effects=gameEffects(g.conditions||[]);
  const play=g.play?{...TOTAL_PLAYS[g.play.cond],...g.play}:null;
  const lines=[];
  const total=g.total??null, spread=g.spread;
  const fav=spread==null?'':spread>0?g.h+' −'+Math.abs(spread):spread<0?g.a+' −'+Math.abs(spread):'Pick’em';
  lines.push('<div class="wx-lines"><span>Spread <b>'+esc(fav||'—')+'</b></span><span>Total <b>'+esc(total??'—')+'</b></span>'+
    (play&&total!=null?'<span>Weather-adjusted total <b>'+(total+play.points).toFixed(1)+'</b></span>':'')+'</div>');
  if(!g.final)lines.push(gameBets('nfl',g.a,g.h,{tip:g.kick}));
  if(roof==='retractable')lines.push('<p class="tiny">Retractable roof: open or closed is decided on game day, so no outdoor effect is applied. If it is open, check the forecast above.</p>');
  if(play)lines.push('<div class="wx-play '+(play.strength==='Play'?'strong':'')+'"><b>'+esc(play.strength+': '+play.side+' '+(total??''))+'</b> '+
    badge(play.label,play.side==='Under'?'r':'g')+'<p class="tiny">'+esc(play.evidence)+'</p></div>');
  else if(roof!=='dome'&&roof!=='retractable')lines.push('<p class="tiny subtle">No weather play on the total: the forecast is inside normal conditions.</p>');
  if(heavyRain(w))lines.push('<p class="tiny">'+badge('Heavy rain forecast','r')+' A quarter inch or more in the game window: in the published study heavy-rain games went Under 63.6%, QBs lost 27% of their fantasy points, WRs 21%, and defenses gained 15%.</p>');
  if(heavySnow(w))lines.push('<p class="tiny">'+badge('Heavy snow forecast','r')+' Half an inch or more: QBs lost 25%, WRs 15%, TEs 32% and kickers 33% in the published study; RBs still gained.</p>');
  const leans=playerLeans(rows,g.id);
  const notes=trendNotes(g,leans);
  if(notes)lines.push(notes);
  if(leans.length)lines.push('<div class="tiny"><b>Player prop leans</b>'+table(['Player','Prop','Projects','Why'],leans.map(l=>[
    esc(l.name+' '+l.pos),esc(l.side+' '+l.line+' '+MARKET_LABEL[l.stat])+(l.price!=null?' '+bet({sport:'nfl',player:l.name,market:l.stat,side:l.side,line:l.line,tip:g.kick,book:l.provider,price:l.price}):''),
    esc(l.projection.toFixed(1)+' (was '+l.before.toFixed(1)+')'),esc(l.label+' '+signedPct(l.effect))+(l.flips?' · '+badge('weather flips it'):'')]),{cls:'compact'})+'</div>');
  const calls=fantasyCalls(rows,g);
  if(calls.length)lines.push('<p class="tiny"><b>Fantasy</b> '+calls.map(c=>esc(c.p.name+' ('+c.p.pos+')')+' '+badge(signedPct(c.e.effect),tone(c.e.effect))).join(' · ')+
    '. Use weather as the tiebreaker only when two players project within about 10% of each other (25% in extreme weather).</p>');
  else if(effects.length)lines.push('<div class="tiny"><b>In GOING’s projections</b><ul class="trend-list">'+effects.map(x=>'<li>'+esc(x.pos)+': '+
    x.list.map(e=>esc(STAT_LABEL[e.stat])+' '+badge(signedPct(e.effect),tone(e.effect))).join(' · ')+'</li>').join('')+'</ul></div>');
  if(g.shift)lines.push('<p class="tiny subtle">TD model: each team’s expected points '+(g.shift>0?'+':'−')+Math.abs(g.shift).toFixed(1)+'.</p>');
  if(g.final)lines.push('<p class="tiny subtle">Final '+esc(g.a)+' '+g.final.a+', '+esc(g.h)+' '+g.final.h+'</p>');
  return '<div class="card spot-card"><h3>'+logo(g.a,'nfl')+' '+esc(g.a+' @ '+g.h)+' '+logo(g.h,'nfl')+'</h3>'+
    '<div class="tiny subtle">'+esc(new Date(g.kick).toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'})+' · '+et({iso:g.kick})+' ET · '+(g.venue||''))+'</div>'+
    '<div class="spot-chips"><strong>'+esc(w?weatherText(w):'Forecast not available yet')+'</strong> '+(g.conditions||[]).filter(c=>c!=='dome').map(condBadge).join(' ')+'</div>'+lines.join('')+'</div>';
}

// How this game's GOING LONG Trends and the matching weather bucket line up with the weather play, on the game lines
// first and then the player prop leans.
const recText=t=>t.won+'-'+t.lost+(t.recent?' · '+t.recent.won+'-'+t.recent.lost+' since '+t.recent.from:'');
export function trendNotes(g,leans=[]){
  const trends=g.trends||[], ou=trends.filter(t=>t.market==='ou'), lines=trends.filter(t=>t.market!=='ou');
  const side=g.play?.side||null, b=g.field;
  if(!trends.length&&!b)return '';
  const out=[];
  const bucketSide=b&&b.unders!==b.overs?(b.unders>b.overs?'Under':'Over'):null;
  if(side||ou.length){
    const sides=[...ou.map(t=>t.bet),...(bucketSide?[bucketSide]:[])];
    const withW=side?sides.filter(s=>s===side).length:0, against=side?sides.length-withW:0;
    let head;
    if(side&&sides.length&&!against)head=badge('Weather and trends agree: '+side,side==='Under'?'r':'g');
    else if(side&&against&&!withW)head=badge('Trends point the other way','')+' '+esc('weather says '+side+', '+against+' of '+sides.length+' total signals say '+(side==='Under'?'Over':'Under'));
    else if(side&&sides.length)head=badge('Mixed','')+' '+esc(withW+' of '+sides.length+' total signals side with the weather '+side);
    else if(!side&&ou.length)head=esc('No weather play; the total trends lean '+[...new Set(ou.map(t=>t.bet))].join(' and '));
    if(head)out.push('<p class="tiny">'+head+'</p>');
  }
  if(b){
    const lean=bucketSide, n=b.overs+b.unders;
    out.push('<p class="tiny">'+esc('Since 2015, outdoor games with '+b.label+' went '+(lean||'even')+' '+Math.max(b.overs,b.unders)+'-'+Math.min(b.overs,b.unders)+
      ' ('+Math.round(100*Math.max(b.overs,b.unders)/n)+'%), finishing '+Math.abs(b.pts).toFixed(1)+' points '+(b.pts<0?'under':'over')+' the total on average.')+
      (side&&lean?' '+badge(lean===side?'agrees':'disagrees',lean===side?'g':''):'')+'</p>');
  }
  if(ou.length)out.push('<ul class="trend-list tiny">'+ou.map(t=>'<li><b>'+esc(t.pick)+'</b> '+esc(recText(t))+(side?' '+badge(t.bet===side?'with the weather':'against the weather',t.bet===side?'g':''):'')+
    '<br><span class="subtle">'+esc(t.text)+'</span></li>').join('')+'</ul>');
  if(lines.length)out.push('<p class="tiny"><b>Spread and moneyline trends</b></p><ul class="trend-list tiny">'+lines.map(t=>'<li><b>'+esc(t.pick)+'</b> '+esc(recText(t))+
    '<br><span class="subtle">'+esc(t.text)+'</span></li>').join('')+'</ul>');
  const totalSide=side||(ou.length&&new Set(ou.map(t=>t.bet)).size===1?ou[0].bet:null);
  if(leans.length&&totalSide){
    const yardage=leans.filter(l=>['Passing','Receiving','Rushing','Receptions'].includes(l.stat));
    const sameWay=yardage.filter(l=>l.side===totalSide).length;
    out.push('<p class="tiny">'+esc('Prop leans: '+sameWay+' of '+yardage.length+' point the same way as the '+totalSide+
      (sameWay===yardage.length?', so they stack with the total.':sameWay?'; the rest run against it, mostly runners gaining in the weather.':'; they run against it.'))+'</p>');
  }
  return '<div class="wx-trends"><b>Trends on this game</b>'+out.join('')+'</div>';
}

function playsRecord(plays){
  if(!plays)return '';
  const rows=Object.entries(plays).map(([c,r])=>{
    const p=TOTAL_PLAYS[c];
    return [esc(p.label),esc(p.strength+': '+p.side),r.graded?r.wins+'-'+r.losses+'-'+r.pushes:'—',r.graded?(r.units>0?'+':'')+r.units:'—',r.pending];
  });
  return box('Weather total plays: forward record','<p class="subtle">Every weather total play since Week 15, graded at the total and price 6+ hours before kickoff.</p>'+
    table(['Forecast','Play','Record','Units','Waiting'],rows,{cls:'compact'}));
}

function forwardBox(f){
  const rec=f.graded?`${f.wins}-${f.losses}-${f.pushes}`:'No graded games yet';
  const head=grid(3,[metric('Record',rec,'Under, graded at the total and price 6+ hours before kickoff'),
    metric('Units',f.graded?(f.units>0?'+':'')+f.units:'—',f.roi!=null?'ROI '+(f.roi*100).toFixed(1)+'%':''),
    metric('Waiting',f.pending,'qualifying games not yet final')]);
  const rows=(f.games||[]).map(g=>[esc(nflWeekName(g.week)),esc(g.a+' @ '+g.h),g.chance!=null?g.chance+'%':'—',g.total??'—',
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

export function weatherPage(data,rows=[]){
  const {week}=data||{};
  const head='<h1>Weather Plays</h1><p class="subtle">This week’s games with their lines and kickoff forecasts, and what the weather research says to do: the total play, player prop leans where the weather moves GOING’s projection off the line, and fantasy calls. Effects combine GOING’s own data with a published weather study. The research behind each play is on Weather Research.</p>';
  if(!week)return head+box('This week','<p class="subtle">Weather is not available right now.</p>');
  const slate=week.slate||[];
  const over=g=>!!g.final||Date.parse(g.kick)<=Date.now(), left=slate.filter(g=>!over(g));
  const outdoor=left.filter(g=>(g.weather?.roof||g.roof)!=='dome');
  const plays=left.filter(g=>g.play);
  const summary=grid(4,[metric('Outdoor games',outdoor.length,left.length-outdoor.length+' indoors · games still to play'),
    metric('Total plays',plays.length,plays.filter(g=>g.play.strength==='Play').length+' rain Unders · '+plays.filter(g=>g.play.strength==='Lean').length+' leans'),
    metric('Wind 15+ mph',left.filter(g=>(g.conditions||[]).some(c=>c.startsWith('wind'))).length,left.filter(g=>(g.conditions||[]).includes('wind20')).length+' at 20+'),
    metric('Snow or 20°F and below',left.filter(g=>(g.conditions||[]).some(c=>c==='snow'||c==='cold20')).length)]);
  const order=g=>g.play?0:(g.conditions||[]).filter(c=>c!=='dome').length?1:(g.weather?.roof||g.roof)==='dome'?3:2;
  const cards=[...slate].sort((a,b)=>over(a)-over(b)||order(a)-order(b)||String(a.kick).localeCompare(String(b.kick))).map(g=>gameCard(g,rows)).join('');
  const label=week.week?nflWeekName(week.week.week):'This week';
  const props=rows?.length?'':'<p class="tiny subtle">Player prop leans appear once this week’s prop lines and projections have loaded.</p>';
  return head+summary+box(label+': games and plays','<div class="grid two">'+cards+'</div>'+props+'<p class="tiny">Forecasts from Open-Meteo at each stadium, for the kickoff hour and the two after. Lines from nflverse; updated every 15 minutes; last '+
    esc(new Date(week.updated).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+' ET. '+
    '“Play” means GOING’s own backtest confirmed it; “Lean” means the published study supports it and GOING’s smaller sample could not confirm it. Neither is a guarantee.</p>')+
    playsRecord(week.plays)+forwardBox(week.forward||{});
}

export function weatherResearchPage(data){
  const study=data?.study;
  const head='<h1>Weather Research</h1><p class="subtle">What a published fantasy football weather study found (26 seasons, measured in-game weather, archived forecasts), and what GOING found checking it on its own data. The plays on Weather Plays come from here.</p>';
  return head+articleBoxes(study)+studyBox(study);
}

const pctCell=x=>x==null?'—':badge(signedPct(x),Math.abs(x)<.02?'':tone(x));
const rate=x=>(100*x).toFixed(1)+'%';
const roi=x=>x==null?'—':(x>0?'+':x<0?'−':'')+(100*Math.abs(x)).toFixed(1)+'%';
// GOING's like-for-like check of one study row (observed weather, the study's definitions), from blend.json compare rows.
function goingCheck(study,cond){
  const rows=(study?.blend?.compare||[]).filter(r=>r.cond===cond&&r.cell.endsWith('fantasy_points_ppr'));
  if(!rows.length)return '';
  return rows.map(r=>r.cell.split('|')[0]+' '+(r.going==null?'too few games':signedPct(r.going))).join(' · ');
}
function articleBoxes(study){
  const A=ARTICLE;
  const glance=table(['Condition','Games','Team scoring','QB','RB','WR','TE','K'],A.glance.map(r=>[esc(r[0]),r[1].toLocaleString('en-US'),...r.slice(2).map(pctCell)]),{cls:'compact'});
  const fpg=table(['Condition','QB','RB','WR','TE'],A.glance.filter(r=>r[3]!=null).map(r=>[esc(r[0]),...r.slice(3,7).map(x=>x==null?'—':(20*(1+x)).toFixed(1))]),{cls:'compact'});
  const notes=(k,title,cond)=>'<h3>'+esc(title)+'</h3><ul class="trend-list">'+A.notes[k].map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>'+
    (cond&&goingCheck(study,cond)?'<p class="tiny">GOING’s check on its own games (fantasy points vs own average): '+esc(goingCheck(study,cond))+'</p>':'');
  const bet=table(['Bet the Under when…','Games','Under rate','ROI'],A.betting.map(r=>[esc(r[0]),r[1],rate(r[2]),roi(r[3])]),{cls:'compact'});
  const split=table(['Pregame forecast and what happened','Games','Under rate','ROI'],A.forecastSplit.map(r=>[esc(r[0]),r[1].toLocaleString('en-US'),rate(r[2]),roi(r[3])]),{cls:'compact'});
  const th=study?.W1?.thresholds?table(['GOING: rain chance at least','Games','Record','Under rate','ROI'],Object.entries(study.W1.thresholds).map(([t,x])=>[t+'%',x.games,x.record,
    x.win==null?'—':rate(x.win),roi(x.roi)]),{cls:'compact'}):'';
  return box('At a glance',glance+'<p class="tiny">Change against each team’s or player’s own average that season. Fantasy is full PPR. Rain, snow, wind and temperature are measured in-game except the forecast row.</p>')+
    box('If a player averages 20 fantasy points',fpg+'<p class="tiny">20 × (1 + the position’s change). Example: a 20-point QB with a 50%+ rain forecast projects about 17.9.</p>')+
    box('Scoring',table(['What','Change'],A.scoring.map(r=>r.map(esc)),{cls:'compact'})+'<p class="tiny">Rain has hurt more since 2018: dry-weather offenses got much more efficient, rain offenses did not.</p>')+
    box('By condition',notes('rain','Rain','light_rain')+notes('wind','Wind','wind20')+notes('snow','Snow','snow')+notes('cold','Cold','cold20')+notes('dome','Domes','dome')+notes('defense','Fantasy defenses'))+
    box('Betting totals',bet+'<h3>Forecast against what happened</h3>'+split+'<ul class="trend-list">'+A.bettingNotes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>'+
      (th?'<h3>GOING’s own backtest by rain-forecast threshold (2010 to 2026)</h3>'+th:''))+
    box('Fantasy rule of thumb','<p>'+esc(A.rule)+'</p>');
}
