// Ensemble model views for GOING LONG (NFL lab feed) and GOING UP (NBA Game Center export).
// Both feeds are published from the local labs by publishers/publish_models.py; nothing here is computed from betting prices.
import {gameBets} from './bet-slip.mjs';
import {nflWeekName} from './season.mjs';
import {changedQuarterbacks} from './nfl-forecast.mjs';
import {winStrip} from './visuals.mjs';
import {current as S,esc,box,grid,metric,logo,team,teamName,teamBanner,table,cell,info,empty,slate,hero,badge,dateKey,dateLabel,round,pct,tools,select} from './ui.mjs';
import {signed,heat} from './math.mjs';
import {href} from './config.mjs';
import {nbaModelAccuracy} from './nba-model-accuracy.mjs';
import {nflModelAccuracy} from './nfl-model-accuracy.mjs';
import {nbaGameMarkets} from './nba-game-market-view.mjs';
import {nbaCalibrationReport,applyPlatt} from './nba-calibration.mjs';
import {nflMarketRecord} from './model-market.mjs';
import {bestEstimate,newsGap,withoutForecast} from './best-estimate.mjs';
import {recentAbsences} from './nba-injury-news.mjs';
import {nbaGaps,nflGaps} from './forecast-gaps.mjs';
import {winnerCell,winnerMetric,winnerOf,winnerPanel,winnerParts,winnerRecord,winnerSide} from './nba-winners-view.mjs';

const marketLink=sport=>'<a href="'+href((sport==='nba'?'up/':'long/')+'market-watch.html')+'">Market Watch</a>';

const ago=iso=>{
  if(!iso)return 'unknown';
  const m=Math.round((Date.now()-Date.parse(iso))/60000);
  return m<2?'just now':m<90?m+' min ago':m<36*60?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago';
};
const when=iso=>iso?new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(iso))+' ET':'—';
const winPct=(p,t)=>`${logo(t)} ${esc(t)} ${pct(p)}`;
const favored=(p,home,away)=>p>=.5?[home,p]:[away,1-p];
const verdict=(pick,winner)=>winner==null?cell('—','none'):pick===winner?cell('Right','good heat'):cell('Wrong','bad heat');
// The feed file is rewritten for scores too, so this time says when it was updated, not when its newest forecast was made.
const published=iso=>`Updated <time data-model-published datetime="${esc(iso)}" title="${esc(when(iso))}">${ago(iso)}</time>`;
export function updateModelClock(){
  const time=document.querySelector('[data-model-published]');
  if(time)time.textContent=ago(time.dateTime);
}

// The sportsbook's own number for a game on the open page, or null. It never changes a saved model forecast.
const estimateOf=x=>bestEstimate(S.route.sport,x,{board:S.bestEstimates,markets:S.route.sport==='nba'?S.nbaMarkets:S.nflMarkets});
const estimateCell=(x,e)=>{const [t,p]=e?favored(e.p,x.h,x.a):[];return t?cell(winPct(p,t),heat(p,.5,.12)):cell(x.status==='FUT'?'No price':'—','none');};
// Old boards have no odds left, so they drop the column.
const estimateShown=()=>S.games.some(x=>x.status==='FUT'||estimateOf(x));
// Margins are the home team's, in our numbers and in the lab feed's spread_home: positive means the home team is favored.
const byPoints=(x,margin)=>margin==null?'—':margin===0?'Even':(margin>0?x.h:x.a)+' by '+Math.abs(margin);
const estimateMetrics=(x,e)=>{if(!e)return [];const [t,p]=favored(e.p,x.h,x.a);
  return [metric('Best estimate',`${logo(t)} ${esc(t)} ${pct(p,1)}`,esc(e.source)+' odds, margin removed · '+ago(e.checked),heat(p,.5,.12).replace(' heat','')),
    ...(e.margin==null&&e.total==null?[]:[metric('Sportsbook line',e.margin==null?'—':esc(byPoints(x,e.margin)),e.total==null?'':'Total '+esc(e.total))])];};
// Compare the forecast as saved: the NBA calibrated number sits closer to 50% by design, which would flag far more games.
// Who is newly listed for the team the model likes more. The NBA models read no injuries, so these names often explain the gap.
const absenceNote=code=>{
  const {out,maybe}=recentAbsences(S.nbaReport?.injuries,code), list=[out.length&&'out: '+out.join(', '),maybe.length&&'questionable: '+maybe.join(', ')].filter(Boolean);
  return ' The model does not count current injuries. '+(list.length?`Listed for ${esc(code)} in the last week, ${esc(list.join('; '))}.`:`No one is newly listed for ${esc(code)} in the last week.`);};
const estimateNote=(x,e,model)=>{const gap=newsGap(e,model);if(gap==null)return '';
  const absent=S.route.sport==='nba'&&x.status==='FUT'&&S.nbaReport?.injuries?absenceNote(gap>0?x.h:x.a):'';
  return `<div class="callout"><strong>Check the news.</strong> The model gives ${esc(gap>0?x.h:x.a)} a ${Math.round(100*(gap>0?model:1-model))}% chance; the sportsbook’s odds say ${Math.round(100*(gap>0?e.p:1-e.p))}%. ${absent?absent.trim():'The model may be missing an injury or lineup change, so check before you trust it.'} By itself a gap this wide has not been a reason to bet.${absent?` <a href="${href('up/injury-news.html')}">See Injury News</a>`:''}</div>`;};
const estimateInfo='Best estimate is the sportsbook’s own win chance with its margin removed: Pinnacle’s when posted, otherwise DraftKings’. It has been closer to the results than our models, and mixing the two did not improve it, so our models are shown beside it unchanged.';

// Games with odds that the models have not forecast yet: this morning's NBA slate, next week's NFL games.
function estimateBoard(){
  const sport=S.route.sport,f=S.model;
  const shown=sport==='nfl'?f.games.map(g=>({a:g.away_team,h:g.home_team,iso:g.kickoff_utc})):Object.values(f.days||{}).flat().map(g=>({a:g.away,h:g.home,iso:g.tipoff_utc}));
  const list=withoutForecast(sport,shown,{board:S.bestEstimates,markets:sport==='nba'?S.nbaMarkets:S.nflMarkets});
  return list.length?box('Best estimates for games without a model forecast yet',table(['Game',sport==='nfl'?'Kickoff':'Tip','Best estimate','Spread','Total','Odds from'],list.map(x=>[
    cell(`${team(x.a)} <span class="muted">@</span> ${team(x.h)}`),when(x.iso),estimateCell({...x,status:'FUT'},x.estimate),
    x.estimate.margin==null?'—':esc(byPoints(x,x.estimate.margin)),esc(x.estimate.total??'—'),esc(x.estimate.source)]),{wrap:'box'}),estimateInfo):'';
}

// Say so when today's NBA games, or the next NFL week, have no forecast. Without it an old board looks like the current one.
const missingNotice=(lead,shown)=>`<p class="callout"><strong>${esc(lead)}</strong>${shown?' '+esc(shown):''}</p>`;
function nbaMissing(){
  const day=dateKey(),gap=S.forecastDay===day?nbaGaps(S.model,S.forecastSchedule,day):null;
  if(!gap?.missing.length)return '';
  const n=gap.games,k=gap.missing.length,games=n===1?'today’s game':`today’s ${n} games`,late=gap.missing.every(g=>g.started);
  const lead=k<n?`${k} of ${games} ${k===1?'has':'have'} no forecast${late?'':' yet'}.`:late?`No forecast was published for ${games}.`:`There is no forecast yet for ${games}.`;
  return missingNotice(lead,S.mday&&S.mday!==day?`This page shows ${dateLabel(S.mday)}.`:'');
}
function nflMissing(){
  const gap=nflGaps(S.model,S.forecastSchedule);
  if(!gap?.missing.length)return '';
  const n=gap.games,k=gap.missing.length,shown=S.mweek%100;
  return missingNotice(k<n?`${k} of ${n} upcoming ${nflWeekName(gap.week)} games ${k===1?'has':'have'} no forecast yet.`:`${nflWeekName(gap.week)} forecasts are not out yet.`,
    `The next game kicks off ${when(gap.first)}.`+(shown&&shown!==gap.week?` This page shows ${nflWeekName(shown)}.`:''));
}

// Resolve the summary inside its published slate only. A different week can contain a rematch.
export function forecastLink(s,feed,params){
  const match=params.get('match');
  if(!match||!/^[A-Z0-9]{2,4}-[A-Z0-9]{2,4}$/.test(match))return null;
  const pair=(a,h)=>match===a+'-'+h||match===h+'-'+a;
  const changed=Date.parse(params.get('issued'))!==Date.parse(feed.generated_at);
  if(s==='nba'){
    const day=params.get('day');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
    const rows=(feed.days?.[day]||[]).filter(g=>pair(g.away,g.home));
    return rows.length===1?{id:String(rows[0].gid),day,changed}:null;
  }
  if(s!=='nfl'||changed)return null;
  const next=feed.games.filter(g=>g.status!=='final').sort((a,b)=>a.kickoff_utc.localeCompare(b.kickoff_utc))[0];
  const rows=next&&feed.games.filter(g=>g.season===next.season&&g.week===next.week&&g.status!=='final'&&pair(g.away_team,g.home_team));
  return rows?.length===1?{id:rows[0].game_id,week:next.season*100+next.week,changed}:null;
}

export function setModelFeed(s,feed,gameId){
  S.model=feed;S.data={};S.injuries={};S.odds=[];
  if(s==='nfl'){
    const weeks=[...new Set(feed.games.map(g=>g.season*100+g.week))].sort((a,b)=>a-b);
    const next=feed.games.filter(g=>g.status!=='final').sort((a,b)=>a.kickoff_utc.localeCompare(b.kickoff_utc))[0];
    S.mweeks=weeks;S.mweek??=next?next.season*100+next.week:weeks.at(-1);
    if(!weeks.includes(S.mweek))S.mweek=weeks.at(-1);
    nflGames();
  }else{
    const dates=Object.keys(feed.days||{}).sort(),today=dateKey();
    S.mdates=dates;
    const pick=dates.includes(S.mday)?S.mday:dates.includes(today)?today:dates.find(d=>d>=today)||dates.at(-1);
    S.mday=pick;nbaGames();
  }
  S.game=S.games.find(g=>g.id===gameId)||S.game;
}
export function modelStep(n){
  if(S.route.sport==='nfl'){const w=S.mweeks[S.mweeks.indexOf(S.mweek)+n];if(w==null)return false;S.mweek=w;nflGames();}
  else{const d=S.mdates[S.mdates.indexOf(S.mday)+n];if(d==null)return false;S.mday=d;nbaGames();}
  S.sort=null;return true;
}
export function modelAction(act,v){
  if(act==='game'){S.game=S.games.find(g=>g.id===v)||S.game;return true;}
  if(act==='field'){
    const [k,val]=[v.slice(0,v.indexOf(':')),v.slice(v.indexOf(':')+1)];
    if(k==='mday'&&S.mdates.includes(val)){S.mday=val;nbaGames();return true;}
    if(k==='mweek'&&S.mweeks.includes(+val)){S.mweek=+val;nflGames();return true;}
  }
  return false;
}
export const modelPage=()=>S.route.sport==='nfl'?nflPage():nbaPage();

// Forecast pages keep their own period in S.mday and S.mweek. S.day and S.week belong to every other page: writing them
// here once sent All Props to an old forecast day.
/* ---------- GOING LONG ---------- */
function nflGames(){
  S.games=S.model.games.filter(g=>g.season*100+g.week===S.mweek).sort((a,b)=>a.kickoff_utc.localeCompare(b.kickoff_utc)).map(g=>({
    id:g.game_id,a:g.away_team,h:g.home_team,iso:g.kickoff_utc,date:dateKey(new Date(g.kickoff_utc)),
    status:g.status==='final'?'FINAL':g.status==='scheduled'?'FUT':'LIVE',sa:g.final_score?.away??null,sh:g.final_score?.home??null,raw:g}));
  S.game=S.games.find(g=>g.status!=='FINAL')||S.games[0]||null;
}
const gameCell=x=>cell(`<button type="button" class="row-open" data-act="game" data-v="${esc(x.id)}">${team(x.a)} <span class="muted">@</span> ${team(x.h)}</button>`);
// Games still to come, with the lines both books have now.
const bookLines=()=>{
  const open=S.games.filter(x=>x.status==='FUT'&&Date.parse(x.iso)>Date.now()).slice(0,16);
  return open.length?box('Bet these games',open.map(x=>`<div class="game-bet-block"><strong>${esc(x.a)} at ${esc(x.h)}</strong> <span class="tiny">${when(x.iso)}</span>${gameBets(S.route.sport,x.a,x.h,{tip:x.iso})}</div>`).join(''),'The lines Fanatics and DraftKings have up now. These are links, not picks.'):'';
};
// The winner and the margin come from separate models, so a close game can have one team to win and the other ahead on points.
const byModels=(pick,lead,by)=>esc(lead+' by '+by)+(pick&&pick!==lead?' <small class="muted">about even: this is a separate model</small>':'');
function nflPage(){
  const f=S.model,list=S.games;
  const head=`<h1>Ensemble Forecasts ${info('The model pick combines six models (logistic regression, XGBoost, decision tree, random forest and two neural networks). They read the same inputs, so 6-0 agreement is not six independent confirmations.')}</h1>`+
    `<p class="subtle">${published(f.generated_at)}${S.mweeks.length?' · newest forecasts: '+nflWeekName(S.mweeks.at(-1)%100):''} · ${marketLink('nfl')}</p>`+nflMissing();
  if(!list.length)return head+estimateBoard()+box('',empty('No forecasts are published for this week yet.'));
  const show=estimateShown();
  // Games still to be played lead the board, and next week's estimates wait below it until this week is done.
  const open=list.filter(x=>x.status!=='FINAL');
  const rows=[...open,...list.filter(x=>x.status==='FINAL')].map(x=>{
    const g=x.raw,fc=g.forecast||{},c=fc.champion||{},p=c.p_home;
    const [t,pf]=p==null?[null,null]:favored(p,x.h,x.a);
    const best=estimateOf(x),m=g.market?.at_forecast?.p_home_novig,edge=g.market?.champion_minus_market_at_forecast;
    const winner=g.final_score?(g.final_score.home>g.final_score.away?x.h:g.final_score.away>g.final_score.home?x.a:'TIE'):null;
    return {act:'game',v:x.id,cls:'clickable'+(S.game?.id===x.id?' selection':''),cells:[
      gameCell(x),when(x.iso),...(show?[estimateCell(x,best)]:[]),
      changedQuarterbacks(g).length?cell(badge('QB changed','r')):t?cell(winPct(pf,t),heat(pf,.5,.12)):cell('—','none'),
      changedQuarterbacks(g).length||c.margin_home==null?'—':byModels(t,c.margin_home>=0?x.h:x.a,round(Math.abs(c.margin_home),1)),
      esc(fc.disagreement?.vote||'—'),
      m==null?'—':esc((m>=.5?x.h:x.a)+' '+pct(m>=.5?m:1-m)),
      edge==null||!t?'—':esc(t+' '+signed((t===x.h?edge:-edge)*100,1)+'%'),
      g.final_score?esc(`${x.a} ${g.final_score.away}, ${x.h} ${g.final_score.home}`):'—',verdict(c.predicted_winner,winner)]};
  });
  const board=box(nflWeekName(S.mweek%100)+' board',table(['Game','Kickoff',...(show?['Best estimate']:[]),'Model pick','Projected margin','Vote','Market at forecast','Model − market','Final','Pick'],rows,{wrap:'box',cards:show?'TsmPmmmmmm':'TsPmmmmmm'}),
    'Click a row for the full forecast. '+estimateInfo+' Market at forecast is the price, with its margin removed, when the forecast’s data was refreshed. Model − market is for the team picked: minus means the market likes that team more. A difference from the market is not a proven edge.');
  return head+(open.length?'':estimateBoard())+slate({period:nflWeekName(S.mweek%100)})+board+bookLines()+(open.length?estimateBoard():'')+nflAccuracyPanel(S.nflModelAccuracy||nflModelAccuracy(f))+(S.game?nflDetail(S.game)+nflRecord(f):'');
}
function nflAccuracyPanel(summary){
  const sample=summary?.[S.f.nflAccuracyWindow]||summary?.all;
  const filter=tools(select('Sample','nflAccuracyWindow',[['all','All tracked games'],['recent','Last 32 graded games']]));
  if(!sample?.games)return box('Model Accuracy',filter+empty('Accuracy appears once every model has a pregame forecast and a final result for the same game.'));
  const {rows,games}=sample, best=rows[0], topWins=Math.max(...rows.map(r=>r.won));
  const winsLeaders=rows.filter(r=>r.won===topWins).map(r=>r.name);
  const date=sample.from?' · '+esc(dateLabel(sample.from,true))+' to '+esc(dateLabel(sample.through,true)):'';
  const versus=r=>{
    if(r.combined)return '—';
    const v=r.vsChampion;
    if(!v)return '—';
    const text=signed(-v.diff,3)+' ± '+round(1.96*v.se,3);
    return cell(esc(text)+' '+(v.clear?badge(v.diff<0?'Clearly better':'Clearly worse',v.diff<0?'g':'r'):'<span class="tiny">within noise</span>'));
  };
  const market=sample.market?`<p class="subtle">Betting favorite (price at forecast, margin removed), on the ${sample.market.games} of these games with a saved price: `+
    `${sample.market.won}–${sample.market.games-sample.market.won}, log loss ${round(sample.market.logLoss,3)} against the champion’s ${round(sample.market.championLogLoss,3)} on the same games.</p>`:'';
  return box('Model Accuracy',filter+
    `<p class="nba-accuracy-lead"><strong>${esc(best.name)} leads on log loss (${round(best.logLoss,3)})</strong> · most winners picked: ${esc(winsLeaders.join(', '))} (${topWins} of ${games})</p>`+
    `<p class="subtle">${games} shared ${games===1?'game':'games'}${date}</p>`+
    table(['Model','W–L','Accuracy','Log loss','Brier','Log loss vs champion'],rows.map(r=>[
      cell(esc(r.name)+(r===best?' '+badge('Leader','g'):'')),r.won+'–'+r.lost,cell(pct(r.accuracy,1),r.won===topWins?'good heat':''),
      round(r.logLoss,3),round(r.brier,3),versus(r)]),{cls:'nba-accuracy-board',wrap:'box'})+market+
    '<p class="subtle">Ranked by log loss, which scores the win probabilities (lower is better); accuracy only counts winner picks. '+
    'The last column is how much lower (better, positive) or higher each model’s log loss is than the champion’s on the same games, with a 95% range. '+
    '"Within noise" means the gap could be luck at this sample size.</p>',
    'Every row uses the same finished games, with each model’s forecast saved before kickoff. Older games come from the GOING tracker once they leave the forecast feed.');
}
function nflDetail(x){
  const g=x.raw,fc=g.forecast||{},c=fc.champion||{},p=c.p_home;
  if(p==null){const e=estimateOf(x),lead=estimateMetrics(x,e);return hero(x,true)+(e?winStrip(x,e.p,e)+grid(lead.length,lead):'')+box('',empty('This game has no saved forecast yet.'));}
  const [t,pf]=favored(p,x.h,x.a),mk=g.market||{},m=mk.at_forecast?.p_home_novig,best=estimateOf(x),lead=estimateMetrics(x,best);
  const metrics=grid(4+lead.length,[...lead,
    metric('Champion pick',`${logo(t)} ${esc(t)} ${pct(pf)}`,esc(fc.stage_label||''),heat(pf,.5,.12).replace(' heat','')),
    metric('Projected margin',c.margin_home==null?'—':esc((c.margin_home>=0?x.h:x.a)+' by '+round(Math.abs(c.margin_home),1))),
    metric('Model vote',esc(fc.disagreement?.vote||'—'),fc.disagreement?'Spread '+pct(fc.disagreement.range):''),
    metric('Market at forecast',m==null?'—':esc((m>=.5?x.h:x.a)+' '+pct(m>=.5?m:1-m)),mk.at_forecast?.spread_home!=null?esc(byPoints(x,mk.at_forecast.spread_home)):'')]);
  const models=table(['Model',`${x.h} win`,`${x.a} win`,`${x.h} margin`],[
    {cls:'',cells:[cell('<strong>Champion (combined)</strong>'),cell(pct(p),heat(p,.5,.12)),cell(pct(1-p),heat(1-p,.5,.12)),signed(c.margin_home,1)]},
    ...(fc.models||[]).map(r=>[esc(r.label),cell(pct(r.p_home),heat(r.p_home,.5,.12)),cell(pct(1-r.p_home),heat(1-r.p_home,.5,.12)),signed(r.margin_home,1)])],{cls:'compact'});
  const stages=g.stages?.length?table(['Stage','Saved',`${x.h} win`],g.stages.map(s=>[esc(s.stage.replaceAll('_',' ')),when(s.archived_at),pct(s.p_home)]),{cls:'compact'}):empty('No earlier stages saved.');
  const challengers=g.challengers?.length?table(['Challenger',`${x.h} win`],g.challengers.map(r=>[esc(r.label),cell(pct(r.p_home),heat(r.p_home,.5,.12))]),{cls:'compact'}):empty('No challenger forecasts for this game.');
  const side=(k,abbr)=>{
    const q=g.player_intel?.qb?.[k]||{},l=g.player_intel?.lineups?.[k]||{};
    const flags=[q.starter_listed_out&&badge('Starter listed out','r'),q.starter_questionable&&badge('Starter questionable')].filter(Boolean).join(' ');
    return `<div>${teamBanner(abbr,q.champion_assumes?'QB '+q.champion_assumes:'')}${flags?`<div class="chips">${flags}</div>`:''}`+
      `<p class="subtle">${l.available?`Starters expected out: <strong>${round(l.starters_expected_out,1)}</strong> · OL starters ${esc(l.ol_starters_expected??'—')} of ${esc(l.ol_regular_starters??'—')}`:'Lineup analysis unavailable.'}</p>`+
      (l.important_absences?.length?`<div class="chips">${l.important_absences.map(a=>`<span title="${esc(a.type||'')}">${badge([a.player,a.unit,a.status].filter(Boolean).join(' · '),/out/i.test(a.status||'')?'r':'')}</span>`).join('')}</div>`:'<span class="tiny">No important absences listed.</span>')+`</div>`;
  };
  const latest=mk.latest||{};
  const market=table(['Price','Source','When',`${x.h} win (no-vig)`,'Spread','Total'],[
    ['At forecast',esc(mk.at_forecast?.source||'—'),when(mk.at_forecast?.timestamp),pct(mk.at_forecast?.p_home_novig),esc(byPoints(x,mk.at_forecast?.spread_home)),'—'],
    ['Latest',esc(latest.source||'—'),when(latest.retrieved_at),pct(latest.p_home_novig_current),esc(byPoints(x,latest.spread_home_current)),esc(latest.total_current??'—')]],{cls:'compact'});
  const moved=changedQuarterbacks(g);
  const notice=moved.length?'<div class="callout">'+esc(moved.map(m=>'This forecast assumed '+m.was+' starts for '+teamName(m.team)+(m.now?'. '+m.now+' is now expected':'. He is now listed out')).join('. '))+
    '. Do not use the numbers below for this game.</div>':'';
  return hero(x,true)+notice+(best?winStrip(x,best.p,best):moved.length?'':winStrip(x,p))+gameBets('nfl',x.a,x.h,{tip:x.iso})+(moved.length?'':estimateNote(x,best,p))+metrics+
    grid(2,[box('Six models',models,'Each model’s chance for each side. The champion row is the combined forecast the lab saves; heat marks how far each number leans from a coin flip.'),
      box('Forecast history',stages+'<h3 class="section-label">Challengers</h3>'+challengers,'Forecasts are frozen at fixed stages before kickoff. Challengers are tracked prospectively and are not promoted until they meet a pre-registered standard.')])+
    box('Availability',grid(2,[side('away',x.a),side('home',x.h)])+`<p class="tiny">${esc(g.player_intel?.lineup_note||'')}</p>`)+
    box('Market benchmark',(mk.warning?`<div class="callout">${esc(mk.warning)}</div>`:'')+market);
}
function nflRecord(f){
  const h=f.performance?.historical,pr=f.performance?.prospective;
  const hist=h?.windows?.length?table(['Window','Games','Accuracy','Log loss','Brier','Margin error'],h.windows.map(w=>[esc(w.window),w.games,cell(pct(w.accuracy,1),heat(w.accuracy,.6,.03)),round(w.log_loss,3),round(w.brier,3),round(w.margin_mae,1)]),{cls:'compact'}):'';
  const pros=pr?.by_version?.length?table(['Version','Games','Accuracy','Log loss','Brier','Margin error'],pr.by_version.map(v=>[esc(v.label||v.version),v.games,cell(pct(v.accuracy,1),heat(v.accuracy,.6,.03)),round(v.log_loss,3),round(v.brier,3),round(v.margin_mae,1)]),{cls:'compact'}):empty(pr?.note||'No graded games yet.');
  const notes=Object.values(f.notices||{}).map(n=>`<li>${esc(n)}</li>`).join('');
  const k=nflMarketRecord(f);
  const vsMarket=k.games?table(['Forecast','Games','Winner accuracy','Log loss'],[
    ['Champion ensemble',k.games,pct(k.modelAccuracy,1),round(k.modelLogLoss,3)],
    ['Betting favorite (price at forecast, margin removed)',k.games,pct(k.marketAccuracy,1),round(k.marketLogLoss,3)]],{cls:'compact'})+
    `<p class="tiny">Final games still in this feed. Lower log loss is better. With ${k.games} games the gap between the two is within normal noise.</p>`:'';
  return box('Model record',`<h3 class="section-label">This season, graded as games finish (${esc(pr?.games??0)} of ${esc(pr?.required_games??'—')} games needed)</h3>`+pros+
    (vsMarket?`<h3 class="section-label">Against the betting favorite</h3>${vsMarket}`:'')+
    (hist?`<h3 class="section-label">Walk-forward history</h3>${hist}<p class="tiny">${esc(h.note||'')}</p>`:'')+(notes?`<ul class="subtle notes-list">${notes}</ul>`:''));
}

/* ---------- GOING UP ---------- */
function nbaGames(){
  const list=S.model.days?.[S.mday]||[];
  // Team names and colours for hero/banners come from the feed itself.
  S.data={teams:Object.fromEntries(Object.values(S.model.games||{}).flatMap(d=>[[d.away,[d.away_name,null,(d.away_color||'').slice(1)]],[d.home,[d.home_name,null,(d.home_color||'').slice(1)]]]))};
  S.games=list.map(g=>({id:String(g.gid),a:g.away,h:g.home,iso:g.tipoff_utc,date:S.mday,
    status:g.completed?'FINAL':g.started&&g.home_score!=null?'LIVE':'FUT',sa:g.away_score,sh:g.home_score,raw:g}));
  S.game=S.games.find(g=>g.status!=='FINAL')||S.games[0]||null;
}
function nbaAccuracyPanel(summary){
  const sample=summary[S.f.nbaAccuracyWindow]||summary.all;
  const filter=tools(select('Sample','nbaAccuracyWindow',[['all','All available games'],['recent','Last 30 graded games']]));
  if(!sample.games)return box('Model Accuracy',filter+empty('Accuracy appears once all six models and the ensemble have a verified pregame forecast and a final result for the same game.'));
  const {rows,games}=sample, best=rows[0].won, leaders=rows.filter(r=>r.won===best);
  const title=leaders.length===1?leaders[0].name+' leads at '+pct(leaders[0].accuracy,1):
    leaders.length+' tied for first at '+pct(leaders[0].accuracy,1);
  const date=sample.through?' · through '+esc(dateLabel(sample.through,true)):'';
  return box('Model Accuracy',filter+`<p class="nba-accuracy-lead"><strong>${esc(title)}</strong></p>
    <p class="subtle">${games} ${games===1?'game':'games'} where all six models had a saved forecast${date}</p>`+
    table(['Model','W–L','Accuracy','Brier'],rows.map(r=>[
      cell(esc(r.name)+(r.won===best?' '+badge(leaders.length===1?'Leader':'Tied lead','g'):'')),
      r.won+'–'+r.lost,cell(pct(r.accuracy,1),r.won===best?'good heat':''),round(r.brier,3)
    ]),{cls:'nba-accuracy-board',wrap:'box'})+
    '<p class="subtle">Accuracy counts correct winner picks. Lower Brier scores indicate better win probability estimates.</p>',
    'Every row uses the same completed games, with forecasts saved before tipoff and final scores from the forecast archive or GOING tracker.');
}
function nbaMarketPanel(c){
  const w=c?.walkForward?.withMarket,k=c?.market;
  if(!k?.games)return '';
  const rows=[['GOING combined (as published)',k.games,pct(k.modelAccuracy,1),round(k.modelLogLoss,3)],
    ['Betting favorite (closing moneyline, no vig)',k.games,pct(k.marketAccuracy,1),round(k.marketLogLoss,3)]];
  const wf=w?.games?table(['Walk-forward test','Games','GOING raw','GOING calibrated','Closing line'],
    [['Log loss',w.games,round(w.raw,3),round(w.calibrated,3),round(w.market,3)]],{cls:'compact'}):'';
  const behind=k.marketLogLoss<k.modelLogLoss;
  return box('Against the sportsbook',`<p class="subtle">${behind?'The closing line has been the better forecast so far. ':''}Lower log loss is better.</p>`+
    table(['Forecast','Games','Winner accuracy','Log loss'],rows,{cls:'compact'})+wf+
    '<p class="tiny">The calibrated win chance is the published forecast rescaled by a fit that uses only earlier completed games. The rescaled number has been no more accurate than the raw one, and both have trailed the closing line. The Best estimate is the number to use. The tracker records the raw forecast.</p>',
    'Closing moneylines come from ESPN and are archived after each game. Both forecasts are graded on the same games.');
}
function nbaPage(){
  const f=S.model,m=f.meta||{},tr=m.track_record||{};
  const accuracy=S.nbaModelAccuracy||nbaModelAccuracy(f);
  const calibration=accuracy.calibration||nbaCalibrationReport(f), fit=calibration.fit;
  // One sample for the headline: completed games with a saved forecast and a closing price, so both sides face the same games.
  const vs=calibration.market?.games?calibration.market:null;
  const overall=vs?.modelAccuracy??accuracy.all.rows.find(row=>row.combined)?.accuracy??tr.accuracy;
  const marginGames=tr.margin_miss?.games;
  const head=`<h1>Ensemble Forecasts ${info('The best estimate comes first: the sportsbook’s own chance with its margin removed. The GOING pick is our own forecast: teams, available players and earlier betting lines, averaged and updated with injuries until tip. The six older models are saved each morning and do not use injuries.')}</h1>`+
    `<p class="subtle">${published(f.generated_at)}${S.mdates.length?' · newest forecasts: '+esc(dateLabel(S.mdates.at(-1),true)):''} · still being tested · ${marketLink('nba')}</p>`+nbaMissing();
  const record=grid(4,[winnerRecord(S.nbaWinners),
    metric('Betting favorite won',pct(vs?.marketAccuracy,1),vs?vs.games+' games · log loss '+round(vs.marketLogLoss,3):''),
    metric('Six-model pick won',pct(overall,1),vs?vs.games+' games · log loss '+round(vs.modelLogLoss,3):''),
    metric('Average margin miss',tr.margin_miss?.points==null?'—':round(tr.margin_miss.points,1)+' pts',marginGames?'Score model · '+marginGames+' games':'')]);
  const leaderboard=winnerPanel(S.nbaWinners)+nbaAccuracyPanel(accuracy)+nbaMarketPanel(calibration);
  const picker=S.mdates.length?tools(`<label class="field upper">Saved day <select data-field="mday" aria-label="Saved forecast day">${[...S.mdates].reverse().map(d=>`<option value="${d}" ${d===S.mday?'selected':''}>${esc(dateLabel(d,true))}</option>`).join('')}</select></label>`):'';
  if(!S.games.length)return head+record+leaderboard+picker+box('',empty('No saved forecasts for this day.'))+estimateBoard();
  const details=f.games||{},show=estimateShown(),own=S.games.some(x=>winnerOf(S.nbaWinners,x));
  const rows=S.games.map(x=>{
    const w=winnerOf(S.nbaWinners,x),d=details[x.id],raw=x.raw.p_home,p=applyPlatt(raw,fit),[t]=raw==null?[null]:favored(raw,x.h,x.a);
    // The six-model pick and its chance, the ones the record grades and every other page shows. The rescaled chance is in the detail.
    const pf=t?Math.max(raw,1-raw):null;
    const winner=x.status==='FINAL'&&x.sa!=null?(x.sh>x.sa?x.h:x.a):null;
    const e=d?.expected;
    return {act:'game',v:x.id,cls:'clickable'+(S.game?.id===x.id?' selection':''),cells:[
      gameCell(x),when(x.iso),
      ...(show?[estimateCell(x,estimateOf(x))]:[]),
      ...(own?[winnerCell(w)]:[]),
      t?cell(winPct(pf,t),heat(pf,.5,.12)):cell('No forecast','none'),
      d?.vote?esc(d.vote.tie?`${d.vote.home}-${d.vote.away} split`:d.vote.home>d.vote.away?`${d.vote.home}-${d.vote.away} ${x.h}`:`${d.vote.away}-${d.vote.home} ${x.a}`):'—',
      e?byModels(t,e.margin>=0?x.h:x.a,round(Math.abs(e.margin),1)):'—',e?round(e.total,1):'—',
      x.status==='FINAL'?esc(`${x.a} ${x.sa}, ${x.h} ${x.sh}`):'—',own?verdict(w?winnerSide(w)[0]:null,w?winner:null):verdict(t,winner)]};
  });
  return head+record+picker+slate({period:dateLabel(S.mday,true)})+box(dateLabel(S.mday)+' board',table(['Game','Tip',...(show?['Best estimate']:[]),...(own?['GOING pick']:[]),'Six models','Vote','Score model spread','Total','Final',own?'GOING pick result':'Pick'],rows,{wrap:'box',cards:'Ts'+(show?'m':'')+(own?'Pm':'P')+'mmmmm'}),
    'Click a row for the full forecast. '+estimateInfo+' The GOING pick is our newer forecast and follows the injury report until tip. Six models is the older one, saved in the morning. Spread and total come from a separate score model, not a sportsbook.')+
    (S.game?nbaDetail(S.game,details[S.game.id],fit):'')+estimateBoard()+bookLines()+nbaGameMarkets()+leaderboard+(m.reality_check?`<div class="callout">${esc(m.reality_check)}</div>`:'');
}
function nbaDetail(x,d,fit){
  const best=estimateOf(x),lead=estimateMetrics(x,best);
  if(!d||!d.has_forecast)return hero(x,true)+(best?winStrip(x,best.p,best)+grid(lead.length,lead):'')+box('',empty('This game has no saved forecast.'));
  const own=winnerOf(S.nbaWinners,x),mine=winnerMetric(own);
  const h=d.headline,e=d.expected||{},pc=applyPlatt(h.p_home,fit),[ct,cp]=favored(pc,x.h,x.a);
  const metrics=grid(5+lead.length+mine.length,[...lead,...mine,
    metric('Six-model pick',`${logo(h.favored)} ${esc(h.favored)} ${pct(h.p_favored)}`,esc(h.p_label||''),heat(h.p_favored,.5,.12).replace(' heat','')),
    metric('Calibrated',`${logo(ct)} ${esc(ct)} ${pct(cp)}`,fit?'Rescaled on earlier games':'Not enough games to calibrate',heat(cp,.5,.12).replace(' heat','')),
    metric('Model vote',esc(`${x.h} ${d.vote?.home??'—'} · ${x.a} ${d.vote?.away??'—'}`),d.vote?.tie?'Tied vote':''),
    metric('Score model',e.margin==null?'—':esc((e.margin>=0?x.h:x.a)+' by '+round(Math.abs(e.margin),1)),e.margin_range?`8 in 10: ${x.h} ${signed(e.margin_range[0],0)} to ${signed(e.margin_range[1],0)}`:''),
    metric('Projected total',round(e.total,1),e.total_range?`8 in 10: ${round(e.total_range[0],0)} to ${round(e.total_range[1],0)}`:'')]);
  const models=table(['Model',`${x.h} win`,`${x.a} win`],[
    {cells:[cell('<strong>Combined (frozen)</strong>'),cell(pct(h.p_home),heat(h.p_home,.5,.12)),cell(pct(1-h.p_home),heat(1-h.p_home,.5,.12))]},
    ...(d.models||[]).map(r=>[esc(r.name),cell(pct(r.p_home),heat(r.p_home,.5,.12)),cell(pct(1-r.p_home),heat(1-r.p_home,.5,.12))])],{cls:'compact'});
  const research=d.sources?.length?table(['Research copy',`${x.h} win`],d.sources.map(r=>[esc(r.name),cell(pct(r.p_home),heat(r.p_home,.5,.12))]),{cls:'compact'}):empty('No research copies saved.');
  const form=t=>{const mu=d.matchup?.[t];return `<div>${teamBanner(t,mu?.record||d.records?.[t]||'')}`+
    (mu?`<p class="subtle">Scores ${round(mu.pf,1)} · allows ${round(mu.pa,1)} · last ${mu.last?.length||0}: ${(mu.last||[]).map(r=>badge(r,r==='W'?'g':'r')).join(' ')}</p>`:'')+
    ((d.injuries?.teams?.[t]||[]).length?`<div class="chips">${d.injuries.teams[t].map(i=>badge(i.player+' · '+i.status,i.tone==='red'?'r':'')).join('')}</div>`:'<span class="tiny">No injury entries saved.</span>')+'</div>';};
  return hero(x,true)+(best?winStrip(x,best.p,best):winStrip(x,h.p_home,e))+gameBets('nba',x.a,x.h,{tip:x.iso})+estimateNote(x,best,own?.p??h.p_home)+metrics+winnerParts(own)+
    grid(2,[box('Six models',models,'Each model’s chance for each side. Several agreeing is expected because they see the same inputs.'),
      box('Score model range',marginChart(d,x)+research,'Bars show how often each final margin happens in the score model’s saved range. The shaded band holds 8 in 10 outcomes.')])+
    box('Teams and injuries',grid(2,[form(x.a),form(x.h)])+`<p class="tiny">Injury list retrieved ${ago(d.injuries?.retrieved)}. ${esc(d.forecast_warning||'')}</p>`);
}
function marginChart(d,x){
  const pts=d.distribution?.margin||[];
  if(!pts.length)return '';
  const W=380,H=150,pad=18,max=Math.max(...pts.map(p=>p.p)),lo=pts[0].x,hi=pts.at(-1).x,bw=(W-2*pad)/(hi-lo+1);
  const X=v=>pad+(v-lo)*bw,[a,b]=d.expected?.margin_range||[null,null];
  const band=a==null?'':`<rect x="${X(a)}" y="8" width="${X(b)-X(a)}" height="${H-34}" fill="var(--accent)" opacity=".12"/>`;
  const bars=pts.map(p=>`<rect data-reading aria-label="${esc(p.x===0?'Even':(p.x>0?x.h:x.a)+' by '+Math.abs(p.x))} · ${pct(p.p,2)}" x="${X(p.x)+.5}" y="${H-26-(p.p/max)*(H-40)}" width="${Math.max(1,bw-1)}" height="${(p.p/max)*(H-40)}" fill="${p.x>=0?'var(--accent)':'var(--muted)'}"/>`).join('');
  const axis=`<line x1="${X(0)+bw/2}" x2="${X(0)+bw/2}" y1="6" y2="${H-24}" stroke="var(--sub)" stroke-dasharray="3 3"/>`+
    [lo,0,hi].map(v=>`<text x="${X(v)+bw/2}" y="${H-8}" text-anchor="${v===lo?'start':v===hi?'end':'middle'}" fill="var(--sub)" font-size="11">${v===0?'Even':(v>0?x.h+' +':x.a+' +')+Math.abs(v)}</text>`).join('');
  return `<div class="cal-read"><svg role="img" aria-label="Score model margin distribution: ${esc(x.h)} wins on bars right of even" class="chart-svg" viewBox="0 0 ${W} ${H}">${band}${bars}${axis}</svg><output>Explore the bars for projected margins.</output></div>`;
}
