// Presentation only. The source values stay untouched, including pushes.
import {favorable} from './parlay-core.mjs';
import {esc,color,logo,headshot,pct,current as S} from './ui.mjs';

export function winStrip(game,p,expected={}){
  if(!Number.isFinite(p)||p<0||p>1)return '';
  const {margin,total}=expected;
  const projected=Number.isFinite(total)&&Number.isFinite(margin)&&total>=Math.abs(margin);
  const score=projected?'Projected score · '+esc(game.a)+' '+((total-margin)/2).toFixed(1)+' – '+esc(game.h)+' '+((total+margin)/2).toFixed(1):'Pregame win probability';
  return `<div class="win-strip" style="--away:${color(game.a)};--home:${color(game.h)}">
    <div><b>${esc(game.a)} ${pct(1-p,1)}</b><span data-score>${score}</span><b>${esc(game.h)} ${pct(p,1)}</b></div>
    <div class="split-rail" aria-hidden="true"><i style="width:${100*(1-p)}%"></i></div></div>`;
}

// Small, keyboard and touch accessible bar charts. Labels travel with each mark.
export function series(title,points,line=null,ceiling=1){
  const values=points.filter(x=>Number.isFinite(x.value));
  if(!values.length)return '';
  const low=Math.min(0,...values.map(x=>x.value)),high=Math.max(ceiling,line??0,...values.map(x=>x.value));
  const scale=x=>100*(x-low)/(high-low);
  return `<div class="read-chart"><b>${esc(title)}</b>
    <div class="plot" style="--guide:${scale(line??0)}%">${values.map(x=>
      `<button type="button" aria-label="${esc(x.label)}" style="--base:${scale(Math.min(0,x.value))}%;--height:${Math.abs(scale(x.value)-scale(0))}%" class="${x.tone||''}"></button>`).join('')}</div>
    <output>${esc(values.at(-1).label)}</output></div>`;
}

export function historyChart(leg,row){
  const log=row?.form?.season;
  if(!Array.isArray(log)||!Number.isFinite(leg.line))return '';
  const last=log.slice(-10);
  const points=last.map((value,i)=>{
    const hit=leg.side==='Over'?value>leg.line:value<leg.line;
    const result=value===leg.line?'Push':hit?'Hit':'Miss';
    const when=row.gameLog?.[log.length-last.length+i]?.date;
    return {value,tone:result.toLowerCase(),label:(when||'Game '+(log.length-last.length+i))+' · '+value+' '+leg.stat+' · '+result};
  });
  return series('Last '+last.filter(Number.isFinite).length+' recorded values · '+leg.side+' '+leg.line,points,leg.line);
}

export function propArt(leg,row){
  const player=row?.player;
  const src=player?.img;
  const face=typeof src==='string'&&src.startsWith('https://')?
    `<img alt="" loading="lazy" decoding="async" class="portrait" src="${esc(headshot(src))}" onerror="this.remove()">`:'';
  return `<span class="club-face" style="--club:${color(leg.team)}">${logo(leg.team,S.route.sport)}${face}</span>`;
}

export function rankMeter(rank){
  if(!rank||rank.total<2||!Number.isFinite(rank.rank)||!Number.isFinite(rank.total))return '';
  return `<i class="rank-line" aria-hidden="true" style="--rank:${100*(rank.rank-1)/(rank.total-1)}%"></i>`;
}

export function hitSplits(leg){
  const rows=[['Sample',leg.form.season],['Home',leg.form.home],['Away',leg.form.away],['Last 5',leg.form.last5]];
  const bars=rows.filter(([,r])=>r?.n>0).map(([name,r])=>
    `<div><span>${name}</span><i><b style="width:${100*r.hits/r.n}%"></b></i><span>${r.hits}/${r.n} · ${pct(r.hits/r.n)}</span></div>`).join('');
  return bars?`<div class="split-hits"><strong>Hit rate at this line</strong>${bars}</div>`:'';
}

export function matchupRead(leg,row){
  const rank=row?.posRank??row?.defense?.rank;
  const position=row?.defense?.role||row?.player?.pos;
  const projection=Number.isFinite(leg.projection)?'Projection '+Number(leg.projection.toFixed(1)):Number.isFinite(row?.avg)?'Season avg '+Number(row.avg.toFixed(1)):'';
  let comparison='';
  if(position&&rank?.rank>0&&rank.total>=rank.rank){
    const group=favorable(rank,false)?'Low allowance':favorable(rank,true)?'High allowance':'Middle or tied';
    comparison=`<span>${esc(leg.opp)} vs ${esc(position)} · ${rank.rank}/${rank.total} · ${group}${rankMeter(rank)}</span>`;
  }
  return `<div class="match-read"><b>${esc(projection)}</b>${comparison}</div>`;
}

export function connectCharts(main){
  const read=e=>{
    const point=e.target.closest('.plot button,.chart-svg [data-reading]');
    if(!point)return;
    const chart=point.closest('.read-chart,.cal-read');
    if(!chart)return;
    chart.querySelector('output').textContent=point.getAttribute('aria-label');
    chart.querySelector('.reading')?.classList.remove('reading');
    point.classList.add('reading');
  };
  for(const type of ['pointerover','focusin','click'])main.addEventListener(type,read);
}
