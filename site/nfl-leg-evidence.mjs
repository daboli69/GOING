// GOING LONG Suggested Parlays: the evidence behind each leg, grouped so it reads at a glance.
// The engine (nfl-parlay-engine.mjs) sorts every fact into hit rate, matchup, injuries, projection and game context and
// marks whether it backs the leg. This module draws that as a scorecard, a compact ticket column and the
// "Why this leg?" panel, and adds the week's GOING LONG Trends for the same game.
import {badge,btn,esc,table,empty,metric,grid,et} from './ui.mjs';
import {mean,pct,round,implied} from './math.mjs';
import {record} from './parlay-core.mjs';

const MARK={1:['✓','Supports this leg','pos'],[-1]:['✕','Works against this leg','neg'],0:['•','Neutral','neutral']};
const mark=t=>{const [m,label,cls]=MARK[t>0?1:t<0?-1:0];return `<span class="nfl-ev-mark ${cls}" role="img" aria-label="${label}" title="${label}">${m}</span>`;};
const odds=p=>Number(p)>0?'+'+Number(p):String(p);
const yards=new Set(['Receiving','Rushing','Passing']);
const tds=new Set(['Anytime TD','First TD']);
export const nflLegText=leg=>tds.has(leg.stat)?leg.stat+' · '+(leg.side==='Over'?'Yes':'No'):leg.side+' '+leg.line+' '+leg.stat+(yards.has(leg.stat)?' yds':'');

// ---------- GOING LONG Trends for the leg's game ----------
function trendGame(feed,leg){
  const teams=[leg.team,leg.opp];
  return feed?.slate?.games.find(g=>g.as==null&&teams.includes(g.home)&&teams.includes(g.away))||null;
}
// An Over trend on the game total backs player Overs; an Under trend works against them. Side trends are shown for context.
export function legTrends(feed,leg){
  const g=trendGame(feed,leg);
  if(!g)return [];
  return g.trends.map(t=>{
    const total=t.market==='ou';
    const toneOf=total?(t.bet==='Over')===(leg.side==='Over')?1:-1:0;
    const relation=total?(toneOf>0?'Fits':'Cuts against')+' a player '+leg.side:t.side===leg.team?'Backs '+leg.team:'Backs '+leg.opp;
    return {...t,tone:toneOf,relation};
  });
}
// How the published trends have done on games they had not seen.
export function trendRecord(feed){
  if(!feed)return null;
  let w=0,l=0;
  for(const week of [...(feed.weeks||[]),feed.slate].filter(Boolean))for(const g of week.games)for(const t of g.trends){
    if(t.result>0)w++;else if(t.result<0)l++;
  }
  return w+l?{w,l,rate:w/(w+l)}:null;
}
const trendLine=t=>`${esc(t.pick)} · ${esc(t.text)} · ${t.w}-${t.l} ${t.market==='su'?'SU':t.market==='ats'?'ATS':'O/U'}`;

// ---------- Scorecard ----------
const leftoverFlags=leg=>{
  const inEvidence=new Set((leg.evidence||[]).flatMap(c=>c.items.map(x=>x.text)));
  return leg.flags.filter(f=>!inEvidence.has(f));
};
export function scorecard(leg,feed){
  if(!leg.evidence)return '';
  const rows=leg.evidence.map(c=>`<li class="nfl-ev-row">${mark(c.tone)}<span class="nfl-ev-label">${esc(c.label)}</span><span class="nfl-ev-head">${esc(c.head)}</span></li>`);
  const trends=legTrends(feed,leg).filter(t=>t.tone!==0);
  if(trends.length){
    const net=Math.sign(trends.reduce((a,t)=>a+t.tone,0));
    rows.push(`<li class="nfl-ev-row">${mark(net)}<span class="nfl-ev-label">Game trends</span><span class="nfl-ev-head">${trends.map(t=>esc(t.pick+' '+t.w+'-'+t.l)).join(' · ')}</span></li>`);
  }
  const extra=leftoverFlags(leg);
  return `<ul class="nfl-ev">${rows.join('')}</ul>`+(extra.length?`<p class="subtle"><strong>Watch</strong> ${esc(extra.join(' · '))}</p>`:'');
}
const supports=leg=>(leg.evidence||[]).filter(c=>c.tone>0).length;
// The ticket column: one mark per category, then the headline of each.
export function evidenceCell(leg){
  if(!leg.evidence)return '';
  return `<div class="nfl-ev-cell"><div class="nfl-ev-marks" aria-label="${supports(leg)} of ${leg.evidence.length} evidence groups support this leg">${
    leg.evidence.map(c=>`<span title="${esc(c.label+': '+c.head)}">${mark(c.tone)}<small>${esc(c.label.split(' ')[0])}</small></span>`).join('')}</div>${
    leg.evidence.map(c=>`<div class="tiny">${esc(c.head)}</div>`).join('')}</div>`;
}
export const whyButton=leg=>btn('Why this leg?','parlayNflWhy',JSON.stringify([leg.player,leg.stat,leg.side,leg.line,leg.game]),'outline');

// ---------- Why this leg? ----------
export function findRow(data,[player,stat,,line,game]){
  return [...(data.rows||[]),...(data.alternates||[])].find(r=>r.player.id===player&&r.stat===stat&&r.quote.line===line&&String(r.game.id)===String(game))||null;
}
function gameChart(log,line,side){
  const items=log.filter(r=>Number.isFinite(r.value)).slice(-17);
  if(!items.length)return empty('No games this season.');
  const scale=Math.max(1,line,...items.map(r=>r.value)), width=n=>100*n/scale+'%';
  return `<ol class="nba-evidence-chart nfl-ev-chart" style="--line:${width(line)}">`+items.map(r=>{
    const outcome=r.value===line?'Push':(side==='Over'?r.value>line:r.value<line)?'Hit':'Miss';
    const label=(r.date||'').slice(5)+' '+(r.home?'vs ':'@ ')+(r.opp||'');
    return `<li><span>${esc(label)}</span><span class="nba-evidence-bar" style="--value:${width(r.value)}" aria-hidden="true"><i></i></span>`+
      `<strong>${esc(round(r.value,0))}</strong>${badge(outcome,outcome==='Hit'?'g':outcome==='Miss'?'r':'')}</li>`;
  }).join('')+'</ol>';
}
const recordRow=(label,values,line,side)=>{
  const r=record(values,line,side);
  return [esc(label),r.n?r.hits+'/'+r.n:'—',r.rate==null?'—':pct(r.rate,0),r.pushes||0,values.length?round(mean(values),1):'—'];
};
function section(c){
  const items=c.items.length?`<ul class="nfl-ev-items">${c.items.map(x=>`<li>${mark(x.tone)} ${esc(x.text)}</li>`).join('')}</ul>`:'';
  return `<section class="nfl-ev-section"><h3>${mark(c.tone)} ${esc(c.label)}</h3><p>${esc(c.head)}</p>${items}</section>`;
}
export function whyPanel(leg,row,data){
  const line=leg.line, side=leg.side, chance=leg.chance, quoted=implied(leg.price);
  const log=row?.gameLog||[];
  const season=log.map(r=>r.value);
  const similar=row&&data.similar?data.similar(row):[];
  const top=grid(4,[metric('Estimated hit chance',chance==null?'—':pct(chance,1),'Sample-adjusted'),
    metric('Price',esc(odds(leg.price)),quoted?pct(quoted,1)+' implied · '+esc(leg.provider):esc(leg.provider)),
    metric('Projection',leg.projection==null?'—':round(leg.projection,1),'Line '+line),
    metric('Evidence groups',supports(leg)+' of '+(leg.evidence?.length||0),'support this leg')],'nfl-ev-metrics');
  const sampleLabel={'same-quarterback':'With the expected QB','qb-starts':'Prior starts','comparable-role':'Comparable-role games',
    'teammate-out':'With the same teammates out','limited-role':'Comparable-role games'}[leg.context?.formSource];
  const records=[recordRow('Season, every game',season,line,side),recordRow('Last 8',season.slice(-8),line,side),
    recordRow('Last 5',season.slice(-5),line,side),recordRow('Home',log.filter(r=>r.home).map(r=>r.value),line,side),
    recordRow('Away',log.filter(r=>!r.home).map(r=>r.value),line,side)];
  if(sampleLabel)records.push([esc(sampleLabel+' (used for the estimate)'),leg.form.season.n?leg.form.season.hits+'/'+leg.form.season.n:'—',
    leg.form.season.rate==null?'—':pct(leg.form.season.rate,0),'—',leg.avg==null?'—':round(leg.avg,1)]);
  if(similar.length)records.push(recordRow('Vs defenses like '+leg.opp,similar.map(g=>g.value),line,side));
  const recordTable=table(['Sample','Record','Hit rate','Pushes','Average'],records,{cls:'compact',wrap:'box'});
  const similarTable=similar.length?table(['Opponent','Date',leg.stat,'Result'],similar.map(g=>{
    const r=record([g.value],line,side);
    return [esc(g.opponent),esc(g.date),round(g.value,0),r.pushes?'Push':r.hits?badge('Hit','g'):badge('Miss','r')];
  }),{cls:'compact',wrap:'box'}):'<p class="subtle">No past opponent this season profiles close enough to '+esc(leg.opp)+'’s defense.</p>';
  const splits=[...(row?.absences||[]),...(row?.combinedAbsence&&!(row.absences||[]).some(a=>a.name===row.combinedAbsence.name)?[row.combinedAbsence]:[])]
    .filter(a=>a.n||a.withN);
  const splitTable=splits.length?table(['Teammate out','Games without','Avg without','Games with','Avg with','Change','At this line without'],splits.map(a=>{
    const r=record((a.withoutGames||[]).map(g=>g.value),line,side);
    return [esc(a.name),a.n,a.withoutAvg==null?'—':round(a.withoutAvg,1),a.withN,a.withAvg==null?'—':round(a.withAvg,1),
      a.delta==null?'Too few games':(a.delta>0?'+':'')+round(a.delta,1),r.n?r.hits+'/'+r.n:'—'];
  }),{cls:'compact',wrap:'box'})+'<p class="tiny">Games with and without each teammate this season, plus last season when this season has too few. A change needs at least two games on each side.</p>':'';
  const trends=legTrends(data.trends,leg), rec=trendRecord(data.trends);
  const trendBody=trends.length?`<ul class="nfl-ev-items">${trends.map(t=>`<li>${mark(t.tone)} ${trendLine(t)} · <span class="subtle">${esc(t.relation)}</span></li>`).join('')}</ul>`+
    `<p class="tiny">Trends describe the game, not this player, and do not change the estimate.${rec?` Published trends have gone ${rec.w}-${rec.l} (${pct(rec.rate,0)}) on games they had not seen.`:''}</p>`:
    '<p class="subtle">No published trend for this game.</p>';
  const flags=leftoverFlags(leg);
  return `<p class="subtle">${esc(leg.team+' vs '+leg.opp+' · '+et({iso:leg.tip})+' ET · '+nflLegText(leg)+' · '+odds(leg.price)+' '+leg.provider)}</p>`+top+
    `<h3>Game by game</h3><p class="tiny">Each bar is one game this season; the thin mark is the line (${esc(line)}).</p>`+gameChart(log,line,side)+
    `<h3>Records at this line</h3>`+recordTable+
    (leg.evidence||[]).map(c=>section(c)+(c.key==='lineup'?splitTable:'')).join('')+
    `<section class="nfl-ev-section"><h3>Vs defenses like ${esc(leg.opp)}</h3>${similarTable}</section>`+
    `<section class="nfl-ev-section"><h3>GOING LONG Trends for this game</h3>${trendBody}</section>`+
    (flags.length?`<p class="subtle"><strong>Watch</strong> ${esc(flags.join(' · '))}</p>`:'');
}
