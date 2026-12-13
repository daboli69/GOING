// Game preview. Field positions are schematic; only the chart uses actual snap distances.
import {current as S,esc,logo,color,headshot,btn,select,local,teamName} from './ui.mjs';
import {defenseMatchMetrics} from './nfl-sgp-engine.mjs';
import {div,mean,total,round,pct} from './math.mjs';
import {href} from './config.mjs';
import {kickoff,upcomingNflGames,nflName,nflInjuryContext} from './nfl-availability.mjs';
import {nflOut} from './nfl-workload.mjs';
import {bucket,offenseTd} from './nfl-td.mjs';
import {playerRole} from './nfl-defense-targets.mjs';
import {defaults,evaluate} from './nfl-parlay-engine.mjs';
import {legKey,favorable} from './parlay-core.mjs';
import {expectedQuarterback} from './nfl-quarterbacks.mjs';

const stamp=iso=>Number.isFinite(Date.parse(iso))?new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET':'time unavailable';
const number=(title,value)=>`<div><small>${esc(title)}</small><b>${esc(value)}</b></div>`;
const choices=(key,items,active)=>`<div class="film-switch">${items.map(([v,label])=>btn(label,'set',key+':'+v,active===v?'on':'')).join('')}</div>`;
const photo=p=>p.img?.startsWith('https://')?`<img class="film-face" style="visibility:hidden" onload="this.style.visibility='visible'" alt="" src="${esc(headshot(p.img))}" onerror="this.remove()">`:'';
const bar=(label,value,width,tone='')=>`<div class="film-bar ${tone}"><span>${esc(label)}</span><i><b style="width:${Math.min(100,Math.max(0,width||0))}%"></b></i><strong>${esc(value)}</strong></div>`;
const splitTitle={all:'All snaps',ahead:'Favored in game',close:'Competitive',behind:'Trailing outlook'};
export function scriptSplit(games,state){
  const plays=games.flatMap(q=>q.off.filter(p=>{
    if(!['run','pass'].includes(p[1]))return false;
    const wp=p[27];
    return state==='all'||Number.isFinite(wp)&&(state==='ahead'?wp>.65:state==='behind'?wp<.35:wp>=.35&&wp<=.65);
  }).map(p=>({p,id:q.g.id})));
  return {games:new Set(plays.map(x=>x.id)).size,n:plays.length,runs:plays.filter(x=>x.p[1]==='run').length,plays:plays.map(x=>x.p)};
}
export function connections(plays,qb){
  const targets=plays.filter(p=>p[1]==='pass'&&!p[28]&&p[11]&&p[10]===qb);
  const map=new Map();
  for(const p of targets){
    const line=map.get(p[11])||{id:p[11],targets:0,caught:0,yards:0,rz:0,air:[]};
    line.targets++;
    if(p[15]){line.caught++;line.yards+=p[2]||0;}
    if(p[3]!=null&&p[3]<=20)line.rz++;
    if(Number.isFinite(p[13]))line.air.push(p[13]);
    map.set(line.id,line);
  }
  return [...map.values()].map(x=>({...x,share:x.targets/targets.length,depth:mean(x.air)})).sort((a,b)=>b.targets-a.targets);
}
export function redZone(plays,id){
  const zone=plays.filter(p=>bucket(p)&&p[3]>0&&p[3]<=20);
  const looks=zone.filter(p=>(p[1]==='run'?p[12]:p[11])===id);
  const targets=zone.filter(p=>p[1]==='pass');
  return {looks,share:div(looks.filter(p=>p[1]==='pass').length,targets.length),
    five:looks.filter(p=>p[3]<=5).length,ez:plays.filter(p=>bucket(p)==='target end zone'&&p[11]===id).length};
}
function roleGroup(p,mode){
  if(mode==='Rush'&&!['RB','QB'].includes(p.pos)||mode==='Catch'&&p.pos==='QB')return null;
  if(p.pos==='QB')return mode==='Rush'||mode==='TD'?'qbRush':'qbPass';
  if(p.pos==='RB')return ['Catch','Pass'].includes(mode)?'rbCatch':'rbRush';
  return p.pos==='TE'?'te':playerRole(p)?.includes('slot')?'slot':'outside';
}
function heat(rank){return favorable(rank,true)?'soft':favorable(rank,false)?'tight':'';}
function rankText(r){return r?r.rank+(r.end>r.rank?'–'+r.end:'')+'/'+r.total:'—';}
function touchdown(p,td,plays){
  const z=redZone(plays,p.id);
  const dots=Array.from({length:20},(_,i)=>{
    const n=z.looks.filter(x=>x[3]===i+1);
    return n.length?`<button title="${i+1} yd · ${n.length} opportunities" aria-label="${i+1} yards out, ${n.length} opportunities" data-act="set" data-v="filmYard:${i+1}" aria-pressed="${Number(S.f.filmYard)===i+1}" style="left:${(i+.5)*5}%">${n.length}</button>`:'';
  }).join('');
  const snap=z.looks.filter(x=>x[3]===Number(S.f.filmYard));
  return `<div class="film-numbers">${number('Anytime TD',pct(td?.anytime,1))}${number('First TD',pct(td?.first,1))}${number('Season TD / xTD',td?td.td+' / '+round(td.xtd,1):'—')}</div>
    <div class="film-label">Red-zone opportunities <span>${z.looks.length} total</span></div>
    <div class="film-zone">${dots}</div><div class="film-label"><span>Goal line</span><span>10 yd</span><span>20 yd</span></div>
    ${snap.length?`<p>From the ${snap[0][3]} · ${snap.filter(x=>x[1]==='run').length} carries · ${snap.filter(x=>x[1]==='pass').length} targets · ${snap.filter(x=>offenseTd(x)===p.id).length} TDs</p>`:''}
    <div class="film-numbers">${number('Inside the 5',z.five)}${number('RZ target share',pct(z.share))}${number('End-zone targets',z.ez)}</div>
    <p class="film-caption">${td?'TD Board estimates · '+td.games+' games with tracked activity.':'No TD Board estimate for this player.'} Marks count carries and targets by snap distance. End-zone targets can start outside the 20.</p>`;
}
function links(players,plays,qb){
  const passers=players.filter(x=>x.pos==='QB'&&x.logs.some(r=>r.pass)).sort((a,b)=>total(b.logs,r=>r.pass)-total(a.logs,r=>r.pass));
  if(!passers.length)return '<p>No prior QB attempts.</p>';
  const preferred=passers.find(x=>x.id===qb?.id);
  if(preferred)passers.unshift(...passers.splice(passers.indexOf(preferred),1));
  const pick=passers.find(x=>x.id===S.f.filmQB)||passers[0];
  const rows=connections(plays,pick.id);
  return `${select('Passer','filmQB',passers.map(x=>[x.id,x.name]))}
    <div class="film-label">Target share <span>${total(rows,x=>x.targets)} named targets</span></div>
    ${rows.slice(0,6).map(x=>bar(S.data.players[x.id]?.[0]||'Unknown',x.caught+'/'+x.targets+' · '+pct(x.share),100*x.share)).join('')}
    <p class="film-caption">Top six · catches / targets. ${preferred?'Expected QB: '+esc(preferred.name)+' · '+esc(qb.source):'Historical passers only.'}</p>
    <details><summary>All receivers and target depth</summary>${rows.map(x=>`<p>${esc(S.data.players[x.id]?.[0])} · ${x.yards} yards · ${x.rz} RZ targets · ${round(x.depth)} avg depth</p>`).join('')}</details>`;
}
export function quoteWarning(iso,now=Date.now()){
  const age=now-Date.parse(iso);
  return !Number.isFinite(age)||age<0?'Unverified time · ':age>120*60000?'Stale quote · ':'';
}
export function lineHistory(row){
  const seen=new Set();
  const games=(row.gameLog||[]).filter(x=>{
    if(!x.game||!x.date||x.date>=row.date||!Number.isFinite(x.value)||seen.has(x.game))return false;
    seen.add(x.game);
    return true;
  }).sort((a,b)=>a.date.localeCompare(b.date)).slice(-8);
  return games.map(g=>({...g,result:g.value===row.quote.line?'Push':g.value>row.quote.line?'Over':'Under'}));
}
function chart(row){
  const games=lineHistory(row),line=row.quote.line;
  if(!games.length)return '<p>No dated activity games available.</p>';
  const high=Math.max(1,line,...games.map(g=>g.value)),low=Math.min(0,line,...games.map(g=>g.value));
  const y=x=>100*(x-low)/(high-low);
  const counts=['Over','Under','Push'].map(r=>games.filter(g=>g.result===r).length+' '+r.toLowerCase());
  return `<div class="film-label"><span>Last ${games.length} vs ${line}</span><span>${counts.join(' · ')}</span></div>
    <div class="film-history" style="--line:${y(line)}%;--zero:${y(0)}%">
      ${games.map(g=>`<div class="film-game ${g.result}" title="${esc(g.date+' · '+g.result)}">
        <b>${g.value}</b><i style="bottom:${Math.min(y(g.value),y(0))}%;height:${Math.abs(y(g.value)-y(0))}%"></i>
        <span>${logo(g.opp)}${esc(g.opp)}</span></div>`).join('')}
    </div><p class="film-caption">Oldest to newest · dashed line is the selected quote, applied to prior activity games.</p>`;
}
function comparison(row,similar){
  const games=similar(row);
  if(!games.length)return '<p class="film-caption">No comparable defenses met the matchup criteria.</p>';
  return `<details class="film-compare"><summary>Similar defenses · ${games.length} games</summary>
    <p class="film-caption">Closest first. Expand a game to compare what both defenses allowed before kickoff. GOING balances all three measures and shows up to six close matches.</p>
    ${games.map(g=>`<details><summary>${logo(g.opponent)} ${esc(g.opponent)} · ${esc(g.date.slice(5))} <strong>${g.value} · ${g.value===row.quote.line?'Push':g.value>row.quote.line?'Over':'Under'}</strong></summary>
    <div><b>Defensive profile</b><b>${esc(row.opp)}</b><b>${esc(g.opponent)}</b></div>
    ${defenseMatchMetrics(g.profile).map(m=>{
      const fmt=v=>m.percentage?pct(v,1):round(v,2);
      return `<div><span>${esc(m.label)}</span><b>${fmt(m.target)}</b><b>${fmt(m.past)}</b></div>`;
    }).join('')}</details>`).join('')}</details>`;
}
function production(p,data,id){
  const rows=data.rows.filter(x=>x.game.id===id&&x.player.id===p.id&&!['Anytime TD','First TD'].includes(x.stat)&&Number.isFinite(x.quote.line));
  if(!rows.length)return '<p>No matching main prop quotes for this player. Check Touchdowns or Logs for player history.</p>';
  const key=r=>JSON.stringify([r.stat,r.quote.provider,r.quote.line]);
  const fresh=r=>!quoteWarning(r.quote.capturedAt);
  const main=p.pos==='QB'?'Passing':p.pos==='RB'?'Rushing':'Receiving';
  rows.sort((a,b)=>Number(fresh(b))-Number(fresh(a))||Number(b.stat===main)-Number(a.stat===main));
  const row=rows.find(r=>key(r)===S.f.filmOffer)||rows[0],q=row.quote;
  const checks=evaluate([row],defaults).screened;
  return select('Line','filmOffer',rows.map(r=>[key(r),r.stat+' '+r.quote.line+' · '+r.quote.provider]))+
    `<div class="film-label"><span>Over ${esc(q.over??'—')} · Under ${esc(q.under??'—')}</span><span>${esc(quoteWarning(q.capturedAt)+stamp(q.capturedAt))}</span></div>
    <div class="film-numbers">${number('GOING',round(row.projection))}${number('Usage estimate',round(row.usage))}${number('Last 5 avg',round(row.recentAvg))}</div>
    ${chart(row)}${comparison(row,data.similar)}
    <details class="film-screen"><summary>Suggested Parlays · ${checks.some(l=>!l.cut)?'Qualifies':'Screened out'}</summary>
    ${checks.map(l=>`<p>${l.side} · ${esc(l.cut||'Passes default checks')}</p>`).join('')||'<p>No priced sides checked.</p>'}
    <p class="film-caption">Main lines under default filters. Usage uses recent volume and season efficiency. A projection gap alone does not qualify a leg.</p></details>`;
}
function script(games,p){
  const state=S.f.filmState||'all',sample=scriptSplit(games,state),all=scriptSplit(games,'all');
  const share=s=>div(s.runs,s.n);
  const use=s=>s.plays.filter(x=>x[1]==='run'?x[12]===p.id:x[10]===p.id&&!x[28]||x[11]===p.id).length;
  return choices('filmState',Object.entries(splitTitle),state)+
    `<p>${sample.games} games · ${sample.n} runs and dropbacks</p>`+
    bar('Run rate',pct(share(sample)),100*share(sample))+bar('All plays',pct(share(all)),100*share(all))+
    `<div class="film-numbers">${number('Player uses',use(sample))}${number('Per 60 plays',sample.n>=60?round(60*use(sample)/sample.n):'—')}${number('All / 60',all.n>=60?round(60*use(all)/all.n):'—')}</div>
    <p class="film-caption">Historical scenarios by offense win chance before the snap. Competitive 35–65%, favored above 65%, trailing outlook below 35%. Uses are carries, targets or pass attempts. Minimum 60 plays for rates per 60. No change to forecasts.</p>`;
}


function defense(angles,mode){
  const groups=mode==='Rush'?['qbRush','rbRush']:mode==='Catch'?['rbCatch','slot','outside','te']:['qbPass','qbRush','rbRush','rbCatch','slot','outside','te'];
  return groups.map(key=>{
    const a=angles.find(r=>r.group===key&&r.stat===(mode==='TD'?'td':mode==='Catch'?'catches':'yards'));
    if(!a)return '';
    return bar(a.label,round(a.season,mode==='TD'?2:1)+' · '+rankText(a.rank),a.rank?100*a.rank.rank/a.rank.total:0,heat(a.rank));
  }).join('')+'<p class="film-caption">Allowed per game · rank 1 allows least. Green and coral mark high and low thirds. WR alignment is estimated from target depth and location.</p>';
}
function availability(g,t,context,data){
  const flagged=context.report.filter(x=>nflOut(x.status)||/questionable|doubtful/i.test(x.status));
  const work=data.work.filter(x=>x.game===g.id&&x.team===t);
  const impacts=work.map(w=>`<div class="film-label">${esc(w.absent.name)} out <span>${esc(w.unit)}</span></div>
    ${w.gainers.map(x=>`<p>${esc(x.name)} · ${x.without==null?'Depth alternative only':pct(x.with)+' → '+pct(x.without)+' · '+x.games+' games without recorded usage by teammate'}</p>`).join('')||'<p>No clear beneficiary.</p>'}`).join('');
  return `<p>${context.inactivesPosted?'Inactives posted':'Inactives unconfirmed'} · ${stamp(S.nflAvailability?.reportAt)}</p>
    ${impacts||'<p class="film-caption">No measured redistribution for a recent high-volume absence.</p>'}
    <div class="film-status">${flagged.map(r=>`<span>${esc(r.name)} · ${esc(r.status)}</span>`).join('')||'No flagged entries in this report.'}</div>
    <p class="film-caption">Historical shares with → without teammate activity. Zero touches can also mean a player suited up. Check the official inactive list.</p>`;
}
const feeds=new Map();
export function compareFeed(previous,eligible,screened,now){
  const key=l=>legKey(l)+'|'+l.provider;
  const current=new Map(eligible.map(l=>[key(l),l]));
  const label=l=>[l.name,l.side,l.line,l.stat,l.provider].join(' ');
  const changes=[];
  if(previous){
    for(const [id,l] of current){
      const old=previous.current.get(id);
      if(!old)changes.push('New · '+label(l));
      else if(old.price!==l.price)changes.push(label(l)+' · '+old.price+' → '+l.price);
    }
    for(const [id,l] of previous.current)if(!current.has(id))
      changes.push(label(l)+' · '+(screened.find(x=>key(x)===id)?.cut||'Quote unavailable'));
  }
  return changes.length?{current,changes,now}:{current,changes:previous?.changes||[],now:previous?.now};
}
function monitor(g,data){
  const now=Date.now(),start=Date.parse(kickoff(g.date,g.time));
  const minutes=Math.ceil((start-now)/60000);
  const weather=S.weather?.[g.id];
  const sky=weather?.roof==='dome'?'Dome':weather?[weather.temp!=null?weather.temp+'°F':'',weather.wind!=null?weather.wind+' mph wind':'',weather.rainChance!=null?weather.rainChance+'% rain':''].filter(Boolean).join(' · '):'';
  const tickets=local('nfl-parlay-tickets',[]);
  const saved=(Array.isArray(tickets)?tickets:[]).flatMap(t=>Array.isArray(t?.legs)?t.legs:[]).filter(l=>l?.game===g.id&&l.result==='Pending');
  const rows=data.rows.filter(x=>x.game.id===g.id);
  const {eligible,screened}=evaluate(rows,defaults,{now});
  const feed=compareFeed(feeds.get(g.id),eligible,screened,now);
  feeds.set(g.id,feed);
  const seen=new Map(saved.map(l=>[legKey(l)+'|'+l.provider,l]));
  const notes=[...seen.values()].map(l=>{
    const found=screened.find(x=>legKey(x)===legKey(l)&&x.provider===l.provider);
    const change=found&&Number.isFinite(found.projection)&&Number.isFinite(l.projection)?' · projection '+round(l.projection)+' → '+round(found.projection):'';
    return `<p>${esc(l.name+' · '+l.side+' '+l.line+' '+l.stat)} · ${esc(found?found.cut||'Passes default checks':'Exact quote unavailable')}${change}</p>`;
  });
  return `<div class="film-watch"><div><small>Kickoff · ${esc(g.time)} ET</small><b data-film-clock="${start}">${minutes>0?Math.floor(minutes/60)+'h '+minutes%60+'m':'Pregame closed'}</b></div>
    <div><small>${esc(g.venue)} · ${stamp(weather?.checked)}</small><b>${esc(sky||'Weather unavailable')}</b></div>
    <div><small>Availability · ${stamp(S.nflAvailability?.reportAt)}</small><b>${[g.a,g.h].map(t=>esc(t)+' '+(S.nflAvailability?.games?.[g.id]?.[t]?.some(x=>x.status==='Inactive')?'posted':'pending')).join(' · ')}</b></div>
    ${btn('Refresh','nflParlayCheck','','outline')}</div>
    <details class="film-monitor"><summary>Game-day checks · ${eligible.length} qualifying legs · ${notes.length} saved</summary>
      <p>Default Suggested Parlays filters on this game’s main quotes. Your custom filters may differ.</p>
      ${feed.changes.length?`<b>Last change · ${stamp(feed.now)}</b>`+feed.changes.map(x=>'<p>'+esc(x)+'</p>').join(''):'<p>No qualifying-leg changes observed in this session.</p>'}
      ${eligible.map(l=>`<p>${esc(l.name+' · '+l.side+' '+l.line+' '+l.stat+' · '+l.provider+' '+l.price)} · ${pct(l.chance)}</p>`).join('')}
      ${notes.join('')||'<p>No pending saved legs for this game.</p>'}
      <a href="${href('long/suggested-parlays.html')}">Open Suggested Parlays →</a></details>`;
}
export function fieldRoom(g,{roster,games,angles,data,board}){
  const t=S.f.filmSide==='home'?g.h:g.a,opp=t===g.h?g.a:g.h;
  const ctx=nflInjuryContext(S.nflAvailability,S.injuries,g,t,opp,teamName);
  const status=new Map(ctx.report.map(r=>[nflName(r.name),r.status]));
  const expected=expectedQuarterback({game:{...g,iso:kickoff(g.date,g.time)},team:t,teamGames:games.map(x=>x.g.id),
    players:roster,report:ctx.report,projections:S.nflProjections,roster:S.data.players||{},now:Date.now()});
  const tdRows=board?.side[t]?.rows||[];
  const mode=S.f.filmMode||'TD',tab=S.f.filmPanel||'Touchdowns';
  const recent=new Set(games.slice(-3).map(x=>x.g.id));
  const players=roster.filter(p=>['RB','QB','WR','TE'].includes(p.pos)&&!nflOut(status.get(nflName(p.name)))&&p.logs.some(x=>recent.has(x.game))).map(p=>{
    const td=tdRows.find(x=>x.id===p.id);
    const rank=angles.find(x=>x.group===roleGroup(p,mode)&&x.stat===(mode==='TD'?'td':mode==='Catch'?'catches':'yards'))?.rank;
    const weight=total(p.logs.filter(l=>recent.has(l.game)),l=>l.targets+l.rush+l.pass);
    return {...p,td,rank,weight,status:status.get(nflName(p.name))};
  }).sort((a,b)=>b.weight-a.weight);
  const by=pos=>players.filter(x=>x.pos===pos);
  const qb=players.find(x=>x.id===expected.id)||by('QB')[0];
  const wr=by('WR').slice(0,3),slot=wr.find(x=>playerRole(x)?.startsWith('slot'));
  const outside=wr.filter(x=>x!==slot);
  const field=[outside[0],slot||outside[2],by('TE')[0],outside[1],qb,by('RB')[0]];
  const selected=players.find(x=>x.id===S.f.filmPlayer)||field.filter(Boolean).sort((a,b)=>(b.td?.anytime||0)-(a.td?.anytime||0))[0];
  const plays=games.flatMap(x=>x.off);
  const panel=tab==='Defense DNA'?defense(angles,mode):tab==='Injuries'?availability(g,t,ctx,data):
    tab==='QB links'?links(roster,plays,expected):!selected?'<p>No recent skill-player activity.</p>':
    tab==='Game script'?script(games,selected):tab==='Production'?production(selected,data,g.id):touchdown(selected,selected.td,plays);
  const nodes=field.map((p,i)=>{
    if(!p)return '';
    const value=mode==='TD'?pct(p.td?.anytime):mode==='Rush'?round(mean(p.logs,x=>x.rushY)):mode==='Catch'?round(mean(p.logs,x=>x.rec)):round(mean(p.logs,x=>p.pos==='QB'?x.passY:x.recY));
    const short=p.name.replace(/ (Jr\.?|Sr\.?|II|III|IV)$/i,'').split(' ').at(-1);
    return `<button class="film-node spot-${i} ${heat(p.rank)}" type="button" data-act="set" data-v="filmPlayer:${esc(p.id)}" aria-pressed="${p===selected}" aria-label="${esc(p.name+' '+value)}"><span>${esc(p.pos)}${photo(p)}</span><b>${esc(short)}${/questionable|doubtful/i.test(p.status)?' *':''}</b><small>${value}</small></button>`;
  }).join('');
  const selectedHeading=['Defense DNA','Injuries','QB links'].includes(tab)?`<h3>${esc(teamName(tab==='Defense DNA'?opp:t))}</h3>`:
    selected?`<div class="film-profile"><span>${photo(selected)}</span><div><small>${esc(t+' / '+selected.pos+' · '+selected.gp+' activity games')}${selected.status?' · '+esc(selected.status):''}</small>
      <h3>${esc(selected.name)}</h3></div>${btn('Logs','player',selected.id,'outline')}</div>`:'';
  return `<section class="film" style="--club:${color(t)};--rival:${color(opp)}">
    <div class="film-head"><h2>Matchup field</h2>
    ${select('Game','filmGame',[[g.id,g.a+' @ '+g.h+' · '+g.time+' ET'],...upcomingNflGames(S.games,Date.now()).filter(x=>x.id!==g.id).map(x=>[x.id,x.a+' @ '+x.h+' · '+x.date.slice(5)+' '+x.time+' ET'])])}${choices('filmSide',[['away',logo(g.a)+' '+esc(g.a)+' offense'],['home',logo(g.h)+' '+esc(g.h)+' offense']],t===g.a?'away':'home')}</div>
    <div class="film-layout"><div class="film-left">
    ${choices('filmMode',[['TD','TD chance'],['Rush','Rush yds'],['Pass','Pass / rec yds'],['Catch','Catches']],mode)}
    <div class="film-turf"><div class="film-end">${logo(opp)} ${esc(teamName(opp))} · DEF</div>
      <div class="film-lines"></div><div class="film-shade">${field.slice(0,4).map(p=>`<span class="${heat(p?.rank)}">${p?rankText(p.rank):''}</span>`).join('')}</div>
      <div class="film-line">● ● ● ● ●</div>${nodes}</div>
    <div class="film-key"><span class="soft">High allowance</span><span class="tight">Low allowance</span><span>Neutral / unranked</span></div>
    <p class="film-caption">Estimated roles from the last three games. Select a player. Colors show opponent rank thirds by role. ${mode==='TD'?'Anytime TD estimates · QB rank uses rushing TDs.':'Per activity game · dashes indicate missing data.'} * Check status.</p>
    ${players.length?select('Player','filmPlayer',[[selected.id,selected.name],...players.filter(p=>p!==selected).map(p=>[p.id,p.name+' · '+p.pos])]):''}
    </div><div class="film-right">
    ${choices('filmPanel',['Touchdowns','QB links','Production','Defense DNA','Game script','Injuries'].map(k=>[k,k]),tab)}
    ${selectedHeading}<div class="film-body">${panel}</div></div></div>
    ${monitor(g,data)}</section>`;
}
