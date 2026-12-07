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
const rushing=new Set(['Rushing','Rush Attempts']);
const passing=new Set(['Receiving','Receptions','Passing','Pass Attempts','Completions']);
// An Over trend on the game total backs player Overs; an Under trend works against them. A trend backing a side is a
// game-script hint: a team expected to lead runs more late (helps its rushing Overs) and throws less (hurts passing Overs).
export function legTrends(feed,leg){
  const g=trendGame(feed,leg);
  if(!g)return [];
  const over=leg.side==='Over'?1:-1;
  return g.trends.map(t=>{
    if(t.market==='ou'){
      const toneOf=(t.bet==='Over')===(leg.side==='Over')?1:-1;
      return {...t,tone:toneOf,relation:(toneOf>0?'Fits':'Cuts against')+' a player '+leg.side};
    }
    const lead=t.side===leg.team?1:-1;
    const toneOf=rushing.has(leg.stat)?lead*over:passing.has(leg.stat)?-lead*over:0;
    const script=lead>0?leg.team+' expected to lead':leg.team+' expected to trail';
    const why=rushing.has(leg.stat)?(lead>0?'more late runs':'fewer late runs'):passing.has(leg.stat)?(lead>0?'fewer late throws':'more late throws'):'no clear effect on this stat';
    return {...t,tone:toneOf,relation:'Game script: '+script+' ('+why+')'};
  });
}

// ---------- Situation: who gets the work, scheme, home field and weather history ----------
const pctTxt=x=>Math.round(100*x)+'%';
const POS={WR:'WRs',TE:'TEs',RB:'RBs'};
function situation(leg,row,data){
  const over=leg.side==='Over'?1:-1, add={lineup:[],matchup:[],context:[]};
  for(const w of row?.work||[]){
    const g=w.gain;
    if(g.delta!=null)add.lineup.push({tone:over,text:`${w.absent.name} out: ${leg.name}'s ${w.unit} ${pctTxt(g.with)} → ${pctTxt(g.without)} in ${w.withoutN} games without him (${w.clarity==='clear'?'clear successor':'work spread out'})`});
    else add.lineup.push({tone:over,text:`${w.absent.name} out: ${leg.name} is next at ${w.absent.pos}. ${w.note}`});
  }
  const pos=row?.player?.pos==='FB'?'RB':row?.player?.pos;
  if(row?.scheme&&POS[pos]&&['Receiving','Receptions'].includes(leg.stat)){
    const mine=row.scheme.team[pos],avg=row.scheme.league[pos],diff=mine-avg;
    add.matchup.push({tone:Math.abs(diff)<.03?0:Math.sign(diff)*over,text:`${leg.team} throws ${pctTxt(mine)} of targets to ${POS[pos]} (league ${pctTxt(avg)})`});
  }
  const field=data?.trends?.field;
  if(field&&row){
    const home=row.home?leg.team:leg.opp, v=field.venues?.[home];
    if(v?.n>=20){
      const [w,l]=v.ats;
      add.context.push({tone:0,text:`Home field at ${home}: home teams ${w}-${l} ATS since ${field.from}, ${v.beat>=0?'+':''}${v.beat.toFixed(1)} points a game vs the spread (league ${field.league.beat>=0?'+':''}${field.league.beat.toFixed(1)})`});
    }
    const wx=row.weather;
    if(wx&&wx.roof!=='dome'&&(wx.wind!=null||wx.temp!=null)){
      const key=(wx.wind??0)>=15?'wind15':(wx.wind??0)>=10?'wind10':wx.temp!=null&&wx.temp<=32?'freezing':wx.temp!=null&&wx.temp<=45?'cold':null;
      const b=key&&field.weather?.[key];
      if(b?.n>=30){
        const lean=b.pts<=-1?-1:b.pts>=1?1:0;
        add.context.push({tone:passing.has(leg.stat)?lean*over:0,text:`Outdoor games in ${b.label} since ${field.from}: overs ${b.ou[0]}-${b.ou[1]}, ${b.pts>=0?'+':''}${b.pts.toFixed(1)} points vs the total`});
      }
    }
  }
  return add;
}
// The engine's evidence plus the situation above, without changing the engine's verdict for each group.
export function enrich(leg,data){
  if(!leg.evidence)return [];
  const row=data?findRow(data,[leg.player,leg.stat,leg.side,leg.line,leg.game]):null;
  const add=situation(leg,row,data);
  return leg.evidence.map(c=>{
    const extra=add[c.key]||[];
    if(!extra.length)return c;
    const work=c.key==='lineup'&&(row?.work||[])[0];
    const head=work?c.head+' · '+(work.gain.delta!=null?`${leg.name} ${work.unit} ${pctTxt(work.gain.with)} → ${pctTxt(work.gain.without)} without ${work.absent.name}`:`next up for ${work.absent.name}`):c.head;
    const tone=c.key==='lineup'&&c.tone===0?Math.sign(extra.reduce((a,x)=>a+x.tone,0)):c.tone;
    return {...c,head,tone,items:[...c.items,...extra]};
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
export function scorecard(leg,data){
  if(!leg.evidence)return '';
  const feed=data?.trends;
  const rows=enrich(leg,data).map(c=>`<li class="nfl-ev-row">${mark(c.tone)}<span class="nfl-ev-label">${esc(c.label)}</span><span class="nfl-ev-head">${esc(c.head)}</span></li>`);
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
export function evidenceCell(leg,data){
  if(!leg.evidence)return '';
  leg={...leg,evidence:enrich(leg,data)};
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
    enrich(leg,data).map(c=>section(c)+(c.key==='lineup'?splitTable:'')).join('')+
    `<section class="nfl-ev-section"><h3>Vs defenses like ${esc(leg.opp)}</h3>${similarTable}</section>`+
    `<section class="nfl-ev-section"><h3>GOING LONG Trends for this game</h3>${trendBody}</section>`+
    (flags.length?`<p class="subtle"><strong>Watch</strong> ${esc(flags.join(' · '))}</p>`:'');
}

// ---------- Builder milestones ----------
export const MILESTONES={Receiving:[25,40,50,60,75,100],Receptions:[2,3,4,5,6,7],Rushing:[25,40,50,60,75,100],
  'Rush Attempts':[8,10,12,15,18,20],Passing:[175,200,225,250,275,300],Completions:[15,18,20,22,25],'Pass Attempts':[25,30,33,35,40]};
// Season hit counts at each milestone for every player with a main line in the stat, with the alternate price when one
// is posted at that exact threshold (for example 49.5 for 50+).
export function milestoneGrid(data,stat){
  const levels=MILESTONES[stat];
  if(!levels)return empty('Milestones cover yardage, catches, carries and passing volume.');
  const players=new Map();
  for(const row of data.rows||[])if(row.stat===stat&&!players.has(row.player.id))players.set(row.player.id,row);
  const prices=new Map();
  for(const row of data.alternates||[])if(row.stat===stat&&Number.isFinite(Number(row.quote.over)))
    prices.set(row.player.id+'|'+row.quote.line,row.quote);
  const list=[...players.values()].filter(r=>r.gameLog?.length).sort((a,b)=>(b.avg??0)-(a.avg??0));
  if(!list.length)return empty('No main lines in this stat this week.');
  return table(['Player','Main line','Avg',...levels.map(x=>x+'+')],list.map(row=>{
    const values=row.gameLog.map(g=>g.value);
    return [esc(row.player.name+' · '+row.player.team),esc(row.quote.line),round(mean(values),1),...levels.map(level=>{
      const r=record(values,level-.5,'Over'), q=prices.get(row.player.id+'|'+(level-.5));
      const rate=r.n?r.hits/r.n:null;
      return `<span class="${rate==null?'':rate>=.8?'pos-text':rate<.5?'neg-text':''}">${r.n?r.hits+'/'+r.n:'—'}</span>`+
        (q?`<br><small>${esc(odds(q.over)+' '+q.provider)}</small>`:'');
    })];
  }),{cls:'compact',wrap:'box',sort:'nfl-milestones'});
}
