import {current as S,logo,btn,esc,dateLabel,color} from './ui.mjs';
import {nflName} from './nfl-availability.mjs';
import {round} from './math.mjs';
import {favorable} from './parlay-core.mjs';

const modes={yards:'Yards',opps:'Volume',catches:'Catches / completions',efficiency:'Efficiency',explosive:'Big plays',td:'Touchdowns'};
const third=x=>{
  if(['slot','outside'].includes(x.group)&&x.opportunities<12)return null;
  if(!x.rank||x.rank.total<8||!Number.isFinite(x.season))return null;
  if(favorable(x.rank,true)&&x.season>x.league)return 1;
  if(favorable(x.rank,false)&&x.season<x.league)return -1;
  return 0;
};
export function compareRoles(off,def,stat){
  const rows=[];
  for(const a of off?.angles||[]){
    if(a.stat!==stat)continue;
    const b=def?.angles.find(x=>x.group===a.group&&x.stat===stat);
    if(!b)continue;
    const x=third(a),y=third(b);
    const label=x==null||y==null?'Limited data':
      x===1&&y===1?'Both high':x===-1&&y===-1?'Both low':
      x===1&&y===-1?'Strength vs strength':x===-1&&y===1?'Low use vs high allowance':
      y===1?'Allows more':y===-1?'Allows less':x===1?'High output':x===-1?'Low output':'Middle third';
    rows.push({a,b,x,y,label:stat==='opps'?label.replace('output','volume'):label.replace('Low use','Low output')});
  }
  return rows;
}
const format=(row,k='season')=>round(row[k],['td','efficiency'].includes(row.stat)?2:1);
function meter(row,level,off){
  const r=level==null?null:row.rank;
  const first=off&&r?r.total-r.end+1:r?.rank,last=off&&r?r.total-r.rank+1:r?.end;
  const width=r?100*((r.rank+r.end)/2)/r.total:0;
  const rank=r?'#'+first+(first===last?'':'–'+last)+' / '+r.total:'Unranked';
  return `<div class="duel-meter ${level===1?'high':level===-1?'low':''}">
    <div><b>${format(row)}</b><small>${rank}</small></div>
    <i><span style="width:${width}%"></span></i></div>`;
}
function contributors(rows,group,status){
  if(!rows?.length)return '';
  const unit=group==='qbPass'?'pass attempts':group.endsWith('Rush')?'carries':'targets';
  const total=rows.reduce((n,r)=>n+r.recent,0);
  return `<strong>Who got the ${unit}?</strong><div class="duel-usage">
    <span>Player</span><span>Last 3</span><span>Season</span>
    ${rows.slice(0,4).map(r=>{
      const name=S.data.players?.[r.id]?.[0]||'Unknown';
      const report=status.get(nflName(name));
      return `<b>${esc(name)}${report?' · '+esc(report):''}<i style="width:${total?100*r.recent/total:0}%"></i></b><b>${r.recent}</b><b>${r.season}</b>`;
    }).join('')}</div>
    <p>Up to four leaders by volume in the last three team games. Bars show share of ${total} ${unit} in this role. Historical usage only.</p>`;
}
function evidence({a,b,x,y},attack,defend,off,status){
  const phrase=(v,high,low)=>v===1?high:v===-1?low:'in the middle third';
  const detail=['slot','outside'].includes(a.group)&&Math.min(a.opportunities,b.opportunities)<12?'Fewer than 12 targets assigned on at least one side. Use All WRs for a fuller sample.':
    x==null||y==null?'Too little ranked data to compare both teams.':
    `${attack} ranks ${phrase(x,'in the top third','in the bottom third')} for ${a.title.toLowerCase()}. ${defend} is ${phrase(y,'among the most generous defenses','among the toughest defenses')} for this role.`;
  const heading=a.stat==='efficiency'?a.title:a.title+' per game';
  return `<div class="duel-detail">
    <strong>${esc(heading)} · ${esc(a.unit)}</strong><p>${esc(detail)}</p>
    <div class="duel-splits"><span></span><b>Season</b><b>Last 3</b><b>League</b>
    ${[a,b].map((row,i)=>`<b>${i?defend+' allows':attack+' offense'}</b><span>${format(row)}</span><span>${format(row,'recent')}</span><span>${format(row,'league')}</span>`).join('')}</div>
    <p>${attack} had ${a.opportunities} opportunities · ${defend} faced ${b.opportunities}. ${a.group==='slot'||a.group==='outside'?'WR roles are estimated from target location and depth.':''}</p>
    ${contributors(off.usage[a.group],a.group,status)}</div>`;
}
export function matchupMap(data,g,report=[]){
  const status=new Map(report.map(r=>[nflName(r.name),r.status]));
  const home=S.f.filmSide==='home',attack=home?g.h:g.a,defend=home?g.a:g.h;
  const off=data.offenses.get(attack),def=data.teams.get(defend);
  const stat=Object.hasOwn(modes,S.f.mapStat)?S.f.mapStat:'yards';
  const rows=compareRoles(off,def,stat);
  const side=(t,k)=>btn(logo(t)+' '+esc(t)+' offense','set','mapSide:'+k,(home?'home':'away')===k?'on':'');
  const high=rows.filter(r=>r.x===1&&r.y===1),low=rows.filter(r=>r.x===-1&&r.y===-1);
  const text=(items,empty)=>items.length?items.map(x=>x.a.label).join(' · '):empty;
  const team=(t,title,n)=>`<div>${logo(t)}<div><b>${esc(t+' '+title)}</b><small>${n} games</small></div></div>`;
  const metric=stat==='opps'?'Attempts, carries or targets per game':stat==='efficiency'?'Yards per attempt, carry or target':stat==='explosive'?'10+ yard runs and 20+ yard catches per game':modes[stat]+' per game';
  return `<section class="duel" style="--club:${color(attack)};--rival:${color(defend)}">
    <div class="film-head"><h2>Matchup map</h2><div class="film-switch">${side(g.a,'away')}${side(g.h,'home')}</div></div>
    ${!rows.length?'<p class="duel-note">No prior play-by-play available for both teams.</p>':`
    <div class="duel-tabs">${Object.entries(modes).map(([k,label])=>btn(label,'set','mapStat:'+k,k===stat?'on':'')).join('')}</div>
    <div class="duel-highlights" aria-live="polite">
      <div><small>↑ High output · High allowance</small><strong>${text(high,'No matching roles')}</strong></div>
      <div><small>↓ Low output · Low allowance</small><strong>${text(low,'No matching roles')}</strong></div>
    </div>
    <div class="duel-teams">${team(attack,'offense',off.games)}<strong>${metric}</strong>${team(defend,'allows',def.games)}</div>
    <p class="duel-mobile">${metric}</p>
    ${rows.map(r=>`<details class="duel-row"><summary>
      ${meter(r.a,r.x,true)}<span class="duel-role"><b>${esc(r.a.label)}${['outside','slot'].includes(r.a.group)?'*':''}</b>
      <small class="${r.x===1&&r.y===1?'high':r.x===-1&&r.y===-1?'low':''}">${r.label}</small></span>
      ${meter(r.b,r.y,false)}</summary>${evidence(r,attack,defend,off,status)}</details>`).join('')}
    <p class="duel-note">Bars show league rank. Longer means more produced or allowed. Offense #1 produces most. Defense #1 allows least. Tap a role for recent form and league averages.</p>
    <details class="duel-method"><summary>How to read this · through ${esc(dateLabel(data.latest,true))}</summary>
    <p>Green marks the highest third, coral the lowest. Ties crossing a boundary stay neutral. Estimated WR splits need 12 assigned targets on each side. Both sides need at least four games and eight ranked teams for a comparison. Efficiency also requires enough opportunities.</p>
    <p>Only prior completed games with play-by-play for both sides count. * Slot and outside roles are estimates. All WRs includes unclassified receivers. Passing and receiving overlap. These are raw team averages without opponent or injury adjustments. High volume can reflect game script. These labels do not change player forecasts.</p></details>`}
  </section>`;
}
