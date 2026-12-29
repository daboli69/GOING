import {menus,href} from './config.mjs';
import {edgeTest,summaryError,ERROR_FALLBACK} from './edge-test.mjs';
import {nhlFit,teamMu,splitByMoneyline,gameMembers,teamSkaters,skaterRates,skaterShots,goalieSaves,poissonAtLeast,nbAtLeast,blendKey,kalshiMid,blendChance} from './nhl-model.mjs';
import {total,mean,round,pct,div,rate,heat,american,implied,signed,poissonTail,leaderShares} from './math.mjs';
import {current as S,esc,box,grid,card,metric,logo,team,teamName,teamBanner,table,cell,group,tools,btn,toggle,toggles,select,search,info,empty,slate,hero,versus,injuryList,oddsNote,person,market,basePlay,propOdds,propQuotes,gamesFor,gameDay,final,liveGame,dialog,badge,et,action} from './ui.mjs';

const archive=()=>S.data;
const nowData=()=>archive().teamRows||{};
const reg=()=>Object.keys(archive().teams||{});
const canon=s=>(s||'').normalize('NFD').replace(/\p{M}|[^\p{L}\p{N}]/gu,'').toLowerCase();
const areas=['Low Slot','High Slot','Left Circle','Right Circle','Point / Other'];
function zone(p){const d=89-Math.abs(p[3]),w=Math.abs(p[4]);return d<=21&&w<=13?areas[0]:d<=42&&w<=17?areas[1]:d<=40&&p[4]>13?areas[2]:d<=40&&p[4]<-13?areas[3]:areas[4];}
const gameLogs=(id,playedOnly=true)=>(archive().logs?.[id]||[]).filter(r=>!playedOnly||r[1]<S.day);
const currentTeam=x=>(x.teamAbbrevs||'').split(',').at(-1);
function toPerson(x){
  const id=String(x.playerId),l=gameLogs(id),name=x.skaterFullName||x.goalieFullName,team=currentTeam(x)||l.at(-1)?.[2];
  const goal=!!x.goalieFullName,past=l.length&&(S.day<S.today||l.length>=x.gamesPlayed-2);
  return {id,name,pos:x.positionCode||'G',team,img:archive().photos?.[id]?'https://a.espncdn.com/i/headshots/nhl/players/full/'+archive().photos[id]+'.png':
      'https://assets.nhle.com/mugs/nhl/'+S.ice+(S.ice+1)+'/'+team+'/'+id+'.png',
    logs:l,gp:past?l.length:x.gamesPlayed,goal,stats:x,min:past?div(mean(l,r=>r[5]),60):div(x.timeOnIcePerGame??div(x.timeOnIce,x.gamesPlayed),60),
    g:past?mean(l,r=>r[6]):div(x.goals,x.gamesPlayed),a:past?mean(l,r=>r[7]):div(x.assists,x.gamesPlayed),
    pts:past?mean(l,r=>r[6]+r[7]):div(x.points,x.gamesPlayed),sog:past?mean(l,r=>r[8]):div(x.shots,x.gamesPlayed),
    sv:past&&goal?div(total(l,r=>r[9]),total(l,r=>r[10])):x.savePct,saves:past&&goal?mean(l.filter(r=>r[11]),r=>r[9]):div(x.saves,x.gamesStarted),
    gs:past?l.filter(r=>r[11]).length:x.gamesStarted};
}
let last,day,playersCache;
function people(){
  if(last!==archive()||day!==S.day){last=archive();day=S.day;playersCache=[...(last.skaters||[]),...(last.goalies||[])].map(toPerson);}
  return playersCache||[];
}
const roster=(t,g=false)=>people().filter(p=>p.team===t&&p.goal===g);
const findNamed=(t,name,goal=false)=>roster(t,goal).find(p=>canon(p.name)===canon(name))||people().find(p=>p.goal===goal&&canon(p.name)===canon(name));
const before=t=>(archive().schedule?.[t]||[]).filter(g=>g.date<S.day&&final(g)).sort((a,b)=>a.date.localeCompare(b.date));
const newSlate=()=>slate({score:true});
// Team shots per game from the box-score logs (every skater's shots), and power-play goals and chances per game.
let clubMemo={};
function clubGames(){
  const a=archive();if(clubMemo.a===a)return clubMemo.v;
  const shots={};
  for(const rows of Object.values(a.logs||{}))for(const r of rows)((shots[r[2]]??={})[r[0]]??={date:r[1],opp:r[3],n:0}).n+=r[8]||0;
  clubMemo={a,v:shots};return shots;
}
function clubRates(t){
  const shots=clubGames(),own=Object.entries(shots[t]||{}).filter(([,g])=>g.date<S.day),pp=[0,0,0,0];
  const against=own.map(([id,g])=>shots[g.opp]?.[id]?.n).filter(n=>n!=null);
  let covered=0;const games=before(t);
  for(const g of games){
    const s=archive().special?.[g.id];if(!s)continue;covered++;
    const [mg,mc,og,oc]=g.a===t?s:[s[2],s[3],s[0],s[1]];pp[0]+=mg;pp[1]+=mc;pp[2]+=og;pp[3]+=oc;
  }
  const known=games.length&&covered>=games.length*.9;
  return {sf:own.length?mean(own,([,g])=>g.n):null,sa:against.length?mean(against,n=>n):null,
    pp:known&&pp[1]?pp[0]/pp[1]:null,pk:known&&pp[3]?1-pp[2]/pp[3]:null};
}
function seasonTeam(t){
  const club=clubRates(t);
  const s=nowData()[t]||{},l=before(t);
  const goal=(g,own)=>g.a===t?(own?g.sa:g.sh):(own?g.sh:g.sa);
  return {t,gp:l.length||s.gamesPlayed,w:l.length?l.filter(g=>goal(g,true)>goal(g,false)).length:s.wins,l:s.losses,ot:s.otLosses,pts:s.points,
    gf:l.length?mean(l,g=>goal(g,true)):s.goalsForPerGame,ga:l.length?mean(l,g=>goal(g,false)):s.goalsAgainstPerGame,
    sf:s.shotsForPerGame??club.sf,sa:s.shotsAgainstPerGame??club.sa,pp:s.powerPlayPct??club.pp,pk:s.penaltyKillPct??club.pk};
}
const allShotRows=()=>Object.entries(archive().shots||{}).filter(([gid])=>(archive().opening?.[gid]?.[0]||'')<S.day);
function shotsFor(t,against=false){
  const o=archive().opening||{};
  return allShotRows().flatMap(([id,r])=>o[id]&&(o[id][1]===t||o[id][2]===t)?r.filter(x=>(x[0]===t)!==against):[]);
}
function gameLines(g){
  const o=g.odds||{},mlA=implied(o.am),mlH=implied(o.hm),sum=(mlA||0)+(mlH||0);
  if(![o.am,o.hm,o.details,o.ao,o.ho,o.total,o.over,o.under].some(Boolean))
    return '<p class="subtle">No sportsbook lines in this game’s snapshot.</p>';
  return grid(3,[metric('Moneyline · Win Chance',`${logo(g.a)} ${esc(o.am||'—')} <small style="display:inline">${pct(mlA&&mlH?mlA/sum:null)}</small>　${logo(g.h)} ${esc(o.hm||'—')} <small style="display:inline">${pct(mlA&&mlH?mlH/sum:null)}</small>`),
    metric('Puck Line',esc(o.details||'—'),esc([o.ao,o.ho].filter(Boolean).join(' / '))),metric('Total Goals',esc(o.total??'—'),esc([o.over&&'O '+o.over,o.under&&'U '+o.under].filter(Boolean).join(' · ')))]);
}
function goalieBoard(t){
  return table(['Goalie','GP','GS','Record','SV%','GAA','Low Slot SV%','L5 SV%'],roster(t,true).sort((a,b)=>(b.gs||0)-(a.gs||0)).map(p=>{
    const l=p.logs.slice(-5), s=p.stats, ls=shotsFor(t,true).filter(r=>String(r[6])===p.id&&r[5]&&zone(r)===areas[0]);
    return [person(p),p.gp,p.gs,`${s.wins??0}–${s.losses??0}–${s.otLosses??0}`,cell(pct(p.sv,1),heat(p.sv,.901,.015)),round(s.goalsAgainstAverage,2),pct(rate(ls,x=>x[5]===1),1),pct(div(total(l,x=>x[9]),total(l,x=>x[10])),1)];
  }),{sort:'goalies-'+t});
}
function skaterBoard(t){
  return table(['Player','GP','TOI','G','A','PTS','SOG','L5 SOG','PP TOI','Low Slot'],roster(t).sort((a,b)=>b.pts-a.pts).slice(0,15).map(p=>{
    const l=p.logs.slice(-5), s=p.stats, low=shotsFor(t).filter(r=>String(r[1])===p.id&&zone(r)===areas[0]);
    return [person(p),p.gp,round(p.min),round(p.g,2),round(p.a,2),cell(round(p.pts,2),heat(p.pts,.6,.25)),round(p.sog,2),round(mean(l,r=>r[8]),2),l.some(r=>r[12])?round(div(mean(l,r=>r[12]),60)):'—',low.length];
  }),{sort:'skaters-'+t});
}
function hPreview(){
  const g=S.game;if(!g)return newSlate()+box('Game Previews',empty('No game selected.'));
  const {a,h}=g, stats=t=>seasonTeam(t);
  const low=t=>rate(shotsFor(t),r=>zone(r)===areas[0]);
  const teamTiles=t=>{const x=stats(t), rec=[x.w,x.l,x.ot].map(v=>v??'—').join('–');
    return teamBanner(t,rec+(x.pts?' · '+x.pts+' pts':''))+grid(5,[metric('Goal Diff / Game',signed(x.gf==null||x.ga==null?null:x.gf-x.ga,2)),metric('Goals / Game',round(x.gf,2)),metric('Allowed / Game',round(x.ga,2)),metric('Shot Share',pct(x.sf==null||x.sa==null?null:div(x.sf,x.sf+x.sa),1)),metric('Low Slot Share',pct(low(t),1)),metric('Power Play',pct(x.pp,1)),metric('Penalty Kill',pct(x.pk,1))]);};
  const compared=(t,o)=>{const x=stats(t),y=stats(o);return table(['',logo(t)+' '+t+' Offense',logo(o)+' '+o+' Allows'],[['Goals / Game',round(x.gf,2),round(y.ga,2)],['Shots / Game',round(x.sf),round(y.sa)],['Special Teams',pct(x.pp,1),pct(y.pk,1)],['Low Slot Share',pct(low(t),1),pct(rate(shotsFor(o,true),r=>zone(r)===areas[0]),1)]]);};
  const zoned=(t,o)=>{const own=shotsFor(t),opp=shotsFor(o,true);return table(['Zone','Shot Share','Opp Allows','Goals'],areas.map(z=>{const a=own.filter(x=>zone(x)===z),b=opp.filter(x=>zone(x)===z);return [z,pct(div(a.length,own.length)),pct(div(b.length,opp.length)),a.filter(x=>x[5]===2).length];}));};
  const recent=t=>table(['Date','Opp','Score','Result'],before(t).slice(-7).reverse().map(g=>{const a=g.a===t;return [esc(g.date),team(a?g.h:g.a),(a?g.sa:g.sh)+'–'+(a?g.sh:g.sa),(a?g.sa>g.sh:g.sh>g.sa)?badge('W','g'):badge('L','r')];}));
  return newSlate()+hero(g)+box('The Line',gameLines(g)+`<p class="tiny">${oddsNote(g)}</p>`)+box('The Teams',grid(2,[a,h].map(t=>'<div>'+teamTiles(t)+'</div>'),'ice-teams'))+
    box('Offense vs Defense',grid(2,[compared(a,h),compared(h,a)]),'Team rates are calculated from the NHL regular season.')+
    box('Where the Shots Come From',grid(2,[card(a,zoned(a,h)),card(h,zoned(h,a))]),'The zone breakdown uses cached NHL shot coordinates.')+
    box('Goalies',grid(2,[goalieBoard(a),goalieBoard(h)]),'The last five are the goalie’s most recent appearances with a recorded shot.')+
    box('Skaters',grid(2,[skaterBoard(a),skaterBoard(h)]),'TOI and scoring use the official NHL box scores.')+
    box('Injuries',grid(2,[card(a,injuryList(a)),card(h,injuryList(h))]))+box('Recent Games',grid(2,[teamBanner(a)+recent(a),teamBanner(h)+recent(h)]));
}
const official=t=>S.lineups?.[t];
function getLine(p){const a=official(p.team);if(!a)return null;if(p.goal)return a.goalies.findIndex(n=>canon(n)===canon(p.name))===0?'Expected':null;let i=a.forwards.findIndex(line=>line.some(n=>canon(n)===canon(p.name)));if(i>=0)return 'L'+(i+1);i=a.defense.findIndex(line=>line.some(n=>canon(n)===canon(p.name)));return i>=0?'D'+(i+1):null;}
function hLines(){
  const g=S.game;if(!g)return slate({tall:true})+box('Line Matchups',empty('No game selected.'));
  const render=t=>{
    const a=official(t);
    if(!a)return teamBanner(t)+empty('No official line combinations are available for this team and date.')+skaterBoard(t);
    const coverage=S.lineStats?._coverage?.[t];
    const sample=coverage?`<p class="tiny">Shift and shot data available for ${coverage.analyzed} of ${coverage.games.length} recent games.</p>`:'';
    const make=(list,label)=>list.map((names,i)=>{
      const p=names.map(n=>findNamed(t,n)).filter(Boolean);
      const shared=p.length?[...new Set(p[0].logs.map(x=>x[0]))].filter(g=>p.every(y=>y.logs.some(x=>x[0]===g))):[];
      const r=S.lineStats?.[t]?.[i+(label==='Pair'?a.forwards.length:0)]||[],sf=total(r,x=>x.sf),sa=total(r,x=>x.sa),ss=div(sf,sf+sa);
      const shares=r.length?grid(4,[metric('Shared ice',round(total(r,x=>x.sec)/60,0)+' min',r.length+' GP'),metric('Shot share',pct(ss),sf+'–'+sa,heat(ss,.5,.08)),metric('Goals',total(r,x=>x.gf)+'–'+total(r,x=>x.ga)),metric('Last 3 GP',pct(div(total(r.slice(0,3),x=>x.sf),total(r.slice(0,3),x=>x.sf+x.sa))))]):'<p class="tiny">'+shared.length+' games with all listed players in the box score · no shared shift totals available.</p>';
      return card(label+' '+(i+1),p.length?table(['Player','TOI / G','G / G','P / G','L5 SOG'],names.map(n=>{const q=findNamed(t,n);return q?[person(q),round(q.min),round(q.g,2),round(q.pts,2),round(mean(q.logs.slice(-5),r=>r[8]),2)]:[esc(n),'—','—','—','—'];}))+shares:esc(names.join(' · ')));
    });
    return teamBanner(t,'Projected Lineup')+sample+'<h3 class="section-label">Forward Lines</h3>'+grid(1,make(a.forwards,'Line'))+'<h3 class="section-label">Defense Pairs</h3>'+grid(1,make(a.defense,'Pair'))+'<h3 class="section-label">Goalies</h3>'+tools(a.goalies.map((n,i)=>badge(n,i===0?'g':'')).join(''));
  };
  return slate({tall:true})+box('Line Matchups · '+g.a+' @ '+g.h,'<p class="subtle">Projected lines from <a href="https://www.nhl.com/news/nhl-lineup-projections-2026-27-season" target="_blank" rel="noopener">NHL.com</a>. Shared ice uses overlapping shifts in the previous five games where the league supplies shift charts.</p>'+grid(2,[render(g.a),render(g.h)]),'Projected lineups can change before puck drop.');
}
// GOING GOAL v2 (nhl-model.mjs) prices today's and later games. Past days keep the earlier formula, because the
// published state already includes their results.
const modelState=()=>{const m=archive()?.model?.state;return m&&S.day>m.through?m:null;};
let v2memo={state:null,day:null,teams:new Map()};
function lineupIds(t){
  const a=official(t),st=modelState(),size=id=>(st.players[id]?.ewEv||0)+(st.players[id]?.ewPp||0);
  if(a){const ids=[...a.forwards.flat(),...a.defense.flat()].map(n=>findNamed(t,n)?.id).filter(Boolean);if(ids.length>=10)return ids;}
  return roster(t).filter(p=>st.players[p.id]).sort((x,y)=>size(y.id)-size(x.id)).slice(0,18).map(p=>p.id);
}
function teamModel(g,t){
  const st=modelState();if(!st||!g)return null;
  if(v2memo.state!==st||v2memo.day!==S.day||v2memo.lineups!==S.lineups)v2memo={state:st,day:S.day,lineups:S.lineups,teams:new Map()};
  const key=g.id+'|'+t;
  if(!v2memo.teams.has(key)){
    const opp=g.a===t?g.h:g.a,home=g.h===t,x=teamSkaters(st,lineupIds(t),t,opp,home);
    // With moneylines, the game's expected goals are split so the win chance matches the market's.
    const mine=implied(home?g.odds?.hm:g.odds?.am),theirs=implied(home?g.odds?.am:g.odds?.hm);
    if(mine>0&&theirs>0){
      const [mu]=splitByMoneyline(x.mu,teamMu(st,opp,t,!home),mine/(mine+theirs)),f=mu/x.mu;
      x.mu=mu;for(const p of x.players.values())p.goals*=f;
    }
    const raw=[...x.players.keys()].reduce((sum,id)=>sum+skaterRates(st,id,t,opp,home).goals,0);
    v2memo.teams.set(key,{...x,opp,home,factor:raw?x.mu/raw:1});
  }
  return v2memo.teams.get(key);
}
function skaterModel(p,g){
  const tm=teamModel(g,p.team);if(!tm||p.goal)return null;
  const own=tm.players.get(String(p.id));if(own)return own;
  const r=skaterRates(modelState(),p.id,p.team,tm.opp,tm.home);
  return r&&{...r,goals:r.goals*tm.factor};
}
const goalieModel=(p,g)=>{const st=modelState();if(!st||!g)return null;const opp=g.a===p.team?g.h:g.a;return goalieSaves(st,p.id,p.team,opp,g.h===p.team);};
// Chance of the Over at this line: the model, blended with the Kalshi midpoint when Kalshi prices the line.
// Ratings (Lean, Play) appear only once the pre-registered betting test in the Track Record passes; until then
// the model's edge is shown as a signal, not a play.
const edgesProven=()=>S.goalRecord?.tests?.betting?.status==='Pass';
// GOING GOAL's measured error for a market: how far its graded picks missed on average plus the 95% sampling margin
// (tracker goal-record.json). A market without enough graded picks uses the wide default.
const nhlError=m=>{const r=S.goalRecord, b=r?.byMarket?.find(x=>x.market===m);return summaryError(b||{})??summaryError(r?.legs||{})??ERROR_FALLBACK;};
function v2Mean(p,m,g){
  const sog=m==='Shots on Goal',tm=sog&&!p.goal?teamModel(g,p.team):null;
  const r=m==='Saves'||sog?null:skaterModel(p,g);
  return m==='Saves'?goalieModel(p,g):sog?tm&&skaterShots(modelState(),p.id,p.team,tm.opp,tm.home):m==='Anytime Goals'?r?.goals:r&&r.goals+r.assists;
}
function v2Chance(p,m,g,line,x){
  if(line==null)return null;
  const sog=m==='Shots on Goal',mean=v2Mean(p,m,g);
  if(!(mean>0))return null;
  const k=Math.floor(line)+1,model=m==='Saves'?nbAtLeast(mean,k):sog?nbAtLeast(mean,k,nhlFit.sogNb):poissonAtLeast(mean,k);
  const mid=x?.provider==='Kalshi'?kalshiMid(implied(x.over),implied(x.under)):null;
  return {over:blendChance(blendKey(m,line),model,mid),model,mean,mid};
}
const mNames={'Best Plays':'Best Plays',Shots:'Shots on Goal',Goals:'Anytime Goals',Points:'Points',Saves:'Saves'};
const mlist=['Shots on Goal','Anytime Goals','Points','Saves'];
const getLog=(r,m)=>m==='Saves'?r[9]:m==='Shots on Goal'?r[8]:m==='Anytime Goals'?r[6]:r[6]+r[7];
const getAvg=(p,m)=>m==='Saves'?p.saves:m==='Shots on Goal'?p.sog:m==='Anytime Goals'?p.g:p.pts;
let teamMemo={archive:null,date:null,rows:[],by:{}};
function propModel(p,m,g){
  const avg=getAvg(p,m),o=g.a===p.team?g.h:g.a;
  if(teamMemo.archive!==archive()||teamMemo.date!==S.day){
    const rows=reg().map(seasonTeam);teamMemo={archive:archive(),date:S.day,rows,by:Object.fromEntries(rows.map(x=>[x.t,x]))};
  }
  const stat=teamMemo.by[o]||seasonTeam(o);
  const adj=(key)=>{const b=mean(teamMemo.rows.map(x=>x[key]).filter(x=>x!=null)),v=stat[key];return v&&b?Math.max(.78,Math.min(1.25,v/b)):1;};
  const base=m==='Saves'?adj('sf'):m==='Shots on Goal'?adj('sa'):adj('ga');
  const sample=p.logs.filter(x=>m!=='Saves'||x[11]),recent=mean(sample.slice(-5),r=>getLog(r,m));
  const proj=avg==null?null:(.82*avg+.18*(recent??avg))*base;
  return {avg,proj,recent,opp:o,match:base};
}

export function nhlLadderProps(now){
  return people().flatMap(p=>{
    const game=gamesFor(p.team), tip=Date.parse(game?.iso);
    if(!(tip>now)||!['FUT','PRE'].includes(game.status)||p.gp<3||p.goal&&!getLine(p))return [];
    return mlist.flatMap(m=>{
      if((m==='Saves')!==p.goal)return [];
      const proj=propModel(p,m,game).proj;
      if(!(proj>0))return [];
      return propQuotes(p,m,S.odds).flatMap(quote=>{
        const {line,capturedAt,provider}=quote;
        if(!Number.isFinite(line)||quote.a!==game.a||quote.h!==game.h)return [];
        const v=v2Chance(p,m,game,line,quote);
        const over=v?v.over:poissonTail(proj,Math.floor(line)+1), under=v?1-v.over:1-poissonTail(proj,Math.ceil(line));
        const push=Math.max(0,1-over-under);
        return [['Over',quote.over,over],['Under',quote.under,under]].flatMap(([side,price,probability])=>
          !price||m==='Anytime Goals'&&side==='Under'?[]:[{sport:'nhl',id:game.id,iso:game.iso,a:game.a,h:game.h,
            team:p.team,player:p.id,name:p.name,market:m,side,line,price,probability,push,provider,checked:capturedAt,form:{n:p.gp}}]);
      });
    });
  });
}
function propsPage(){
  const name=mNames[S.route.title],best=name==='Best Plays',goals=name==='Anytime Goals',saves=name==='Saves',shots=name==='Shots on Goal',adv=S.f.advanced;
  const pricing=S.f.pricing||'All players', conf=S.f.confirm||'All players',status=S.f.status||'All games';
  const list=[];
  for(const p of people()){
    const g=gamesFor(p.team);
    if(!g||S.game&&!S.f.allGames&&g.id!==S.game.id||S.f.search&&!p.name.toLowerCase().includes(S.f.search.toLowerCase()))continue;
    if(status==='Not started'&&(final(g)||liveGame(g))||status==='Live / final'&&!final(g)&&!liveGame(g))continue;
    if(S.f.skater==='Forwards'&&p.pos==='D'||S.f.skater==='Defense'&&p.pos!=='D')continue;
    if(conf!=='All players'&&conf!=='All goalies'&&!getLine(p))continue;
    for(const m of (best?S.f.markets||mlist:[name])){
      if((m==='Saves')!==p.goal)continue;
      const x=propOdds(p,m),f=propModel(p,m,g);
      if(pricing==='Priced only'&&x?.line==null||best&&x?.line==null)continue;
      if(S.f.zoneMatch==='Zone Match only'&&f.match<1.045)continue;
      const line=x?.line==null?(m==='Anytime Goals'?.5:m==='Shots on Goal'&&S.f.researchLine?+S.f.researchLine:null):+x.line;
      const v=v2Chance(p,m,g,line,x);
      if(v){f.proj=v.mean;f.model=v.model;}else{const mean=v2Mean(p,m,g);if(mean>0)f.proj=mean;}
      const up=v?v.over:line!=null?poissonTail(f.proj,Math.floor(line)+1):null,under=v?1-v.over:line!=null?1-poissonTail(f.proj,Math.ceil(line)):null;
      const overEdge=x?.over==null||up==null?null:up-implied(x.over),underEdge=x?.under==null||under==null?null:under-implied(x.under);
      const side=S.f.side==='Unders'?'Under':S.f.side==='Overs'||m==='Anytime Goals'||(overEdge??-1)>=(underEdge??-1)?'Over':'Under';
      const edge=side==='Over'?overEdge:underEdge,prob=side==='Over'?up:under,model=v?(side==='Over'?v.model:1-v.model):null;
      // Kept for the tracker's record only; the page shows no rating until one has beaten the price. It needs the edge to clear the fee, half the spread and GOING GOAL's measured error for this market.
      const price=side==='Over'?x?.over:x?.under, test=prob==null||price==null?null:edgeTest(prob,price,{provider:x?.provider,paired:side==='Over'?x?.under:x?.over,error:nhlError(m)});
      const rating=edge==null||v&&!edgesProven()||!test?.clears?'—':edge>=.12?'Check':edge>=.06?'Play':'Lean';
      if(S.f.hideCheck&&rating==='Check'||S.f.plays&&(!edge||edge<.06)||+S.f.edge>0&&(edge??-1)*100<+S.f.edge)continue;
      list.push({p,g,m,x,line,side,edge,prob,rating,...f,model});
    }
  }
  list.sort((a,b)=>Number(final(a.g))-Number(final(b.g))||(b.edge??-1)-(a.edge??-1)||(b.proj??0)-(a.proj??0));
  const E=edgesProven()?'Edge':'Edge (signal)';
  const baseCols=best?['#','Player','Side','Chance','Model','Fair','Odds','Good To',E,'Notes','Puck Drop','Result']:
    ['#',saves?'Goalie':'Player',saves?'Starter':'Line',goals?'Anytime':'Side',...(goals?['Zone','G','xG']:name==='Points'?['P']:['Avg','Proj']),'Fair','Model',E,'Result'];
  const extras=adv?['TOI','Last 5','Opp Adjustment','Games']:[], cols=[...baseCols,...extras];
  const rows=list.slice(0,S.f.more?list.length:100).map((f,i)=>{
    const {p,g,m,x,line,side,edge,prob,rating,avg,proj,recent,opp,match,model}=f,price=side==='Over'?x?.over:x?.under;
    const play=basePlay(p,m,g,{line,side,odds:price,average:avg,projection:proj,prob,edge,rating});
    const label=x?((side==='Over'?'o':'u')+line+' '+(price??'')):line!=null?(goals?'Goal':(side==='Over'?'o':'u')+line):'—';
    const res=(archive().logs?.[p.id]||[]).find(r=>r[0]===g.id);
    const end=res?getLog(res,m):null;
    const b=[i+1,person(p)],e=cell(edge==null?'—':signed(edge*100),heat(edge,0,.045));
    const body=best?[market(label,play),pct(prob),pct(model),american(prob),esc(price??'—'),american(prob==null?null:prob-.03),e,esc(teamName(opp)),et(g),end??'—']:
      [badge(getLine(p)||'—',getLine(p)?'g':''),market(label,play),...(goals?[match>1.045?badge('Match','g'):'—',round(avg,2),round(proj,2)]:m==='Points'?[round(proj,2)]:[round(avg,2),cell(round(proj,2),heat(proj,line??avg,.25))]),american(prob),pct(model),e,end??'—'];
    return {cls:final(g)||liveGame(g)?'dim':'',cells:[...b,...body,...(adv?[round(p.min),round(recent,2),signed((match-1)*100,0)+'%',p.gp]:[])]};
  });
  return slate({date:true,tall:true})+goalNotice(S.goalRecord)+box('',`<h2 class="heading">${name} ${info('Click a player to see game-by-game results.')}${btn('YTD Model Performance','performance','NHL','outline')}</h2>`+
    `<div data-sheet="${[S.f.side,S.f.researchLine,S.f.skater,S.f.zoneMatch,S.f.search].filter(x=>x&&!/^(best side|all skaters|everyone)$/i.test(x)).length+(Number(S.f.edge)?1:0)}">`+tools((best?mlist.map(m=>btn((S.f.markets?.includes(m)??true?'✓ ':'')+m,'marketFilter',m,S.f.markets?.includes(m)??true?'on':'')).join(''):'')+
      (shots?select('Side','side',['Best side','Overs','Unders'],true)+select('Research line','researchLine',[['','None'],[.5,'0.5'],[1.5,'1.5'],[2.5,'2.5'],[3.5,'3.5'],[4.5,'4.5'],[5.5,'5.5']],true):'')+
      (!saves&&!best?select('Skaters','skater',['All skaters','Forwards','Defense'],true):'')+
      select(saves?'Starters':'Lineups','confirm',saves?['All goalies','Projected starter']:['All players','Projected lineup'],true)+
      select('Edge','edge',[[0,'Any edge'],...[3,5,7,10,15].map(n=>[n,n+'+ points'])],true)+
      (!best?select('Odds','pricing',['All players','Priced only'],true):'')+
      (goals?select('Zone Match','zoneMatch',['Everyone','Zone Match only'],true):'')+
      (shots?btn('Edge 6+ only','set','plays:1',S.f.plays?'on':'')+btn('Every line','set','plays:0',!S.f.plays?'on':''):'')+
      (goals||saves?btn('Edges over 12 points: '+(S.f.hideCheck?'Hidden':'Shown'),'flip','hideCheck'):'')+
      (!best?btn(adv?'Collapse advanced stats':'Expand advanced stats','flip','advanced'):''))+
    tools(toggles(['All games','Not started','Live / final'],'status')+btn(S.f.allGames?'Filter to a game':'Show entire slate','flip','allGames')+search())+'</div>'+
    '<p class="tiny">Line designations are projected. K marks a public Kalshi quote. A dash means no usable price or edge is available.</p>'+
    table(cols,rows,{sort:'nhl-props',wrap:'box',empty:'No plays match these filters. Market edges require an available player price.'})+
    (list.length>100?tools(btn(S.f.more?'Show fewer':'Show all '+list.length,'flip','more')):'')+`<details class="details"><summary>How the number is made, and how far to trust it</summary><p class="subtle">${modelState()?'GOING GOAL v2: expected ice time at even strength and on the power play times shrunk scoring rates, adjusted for both teams and scaled so each team’s skaters add up to its expected goals. Shots on Goal uses the same ice time times a shrunk shot rate. Saves and Shots on Goal use curves with more spread than Poisson. Where Kalshi prices the line, Fair starts from Kalshi’s price and adds the model; Model is the model alone. On the 2025-26 season, which the fit did not use, it was far more accurate than the earlier formula. On 2026-27 games it was about as accurate as Kalshi’s price, and combining the two was slightly better than either. No betting edge has been shown, so the edge is a signal only, and ratings such as Play stay off until the betting test in the Track Record below passes. Shots on Goal has no market to test against: Kalshi does not list it, which is why it has no graded picks.':'Season and recent averages are adjusted by the opposing team’s rates. The fair price is a Poisson estimate at the selected line; edge compares that estimate with the imported price.'}</p></details>`)+goalRecordBox(S.goalRecord);
}
// GOING GOAL v2 forward tests (site/goal-forward.mjs), graded at deploy time into tracker/goal-record.json.
// A plain warning at the top of the page when GOAL's pre-registered forward tests have failed (site/goal-forward.mjs).
function goalNotice(r){
  const t=r?.tests;if(!t)return '';
  const failed=[['calibration',t.calibration],['accuracy against the price',t.accuracy]].filter(([,x])=>x==='Fail').map(([n])=>n);
  const ahead=r.legs?.n?r.legs.mean-r.legs.actual:null;
  if(!failed.length)return '';
  return `<p class="callout"><strong>GOAL failed its own forward test${failed.length>1?'s':''}: ${esc(failed.join(' and '))}.</strong> ${ahead!=null?`Its chances have run about ${(ahead*100).toFixed(0)} points too high (${pct(r.legs.mean,1)} shown, ${pct(r.legs.actual,1)} hit across ${r.legs.n.toLocaleString('en-US')} legs). `:''}Read these as the model’s view, not as edges, and prefer the lower end of any chance shown. The full record is at the bottom of this page.</p>`;
}
function goalRecordBox(r){
  if(!r?.tests)return '';
  const t=r.tests,tone=x=>x==='Pass'?'good':x==='Fail'?'bad':'';
  const ll=x=>x==null?'—':x.toFixed(3),sum=x=>x.n?`${pct(x.mean,1)} shown, ${pct(x.actual,1)} hit; log loss ${ll(x.model)} vs Kalshi ${ll(x.price)}`:'—';
  const range=(x,unit)=>x.n?`${signed(x.mean*100,1)}${unit} (99% range ${signed(x.low*100,1)}${unit} to ${signed(x.high*100,1)}${unit})`:'—';
  const rows=[['Calibration',r.legs.n+' legs',sum(r.legs),'Within 2 points, 1,500+ legs',t.calibration],
    ['Accuracy against the price',r.legs.n+' legs',r.legs.n?`Log loss ${ll(r.legs.model)} vs ${ll(r.legs.price)}`:'—','Lower than Kalshi, 1,500+ legs',t.accuracy],
    ['Betting 2+ point edges at the ask plus Kalshi fee',t.betting.n+' bets',t.betting.n?range(t.betting,'%')+' return':'—','Range above zero, 400+ bets',t.betting.status],
    ['Closing-line value',t.clv.n+' bets',t.clv.n?range(t.clv,' pts'):'—','Range above zero, 400+ bets',t.clv.status]];
  const markets=table(['Market','Legs','Shown chance','Hit rate','Log loss (v2)','Log loss (Kalshi)'],r.byMarket.map(m=>[esc(m.market),m.n,pct(m.mean,1),pct(m.actual,1),ll(m.model),ll(m.price)]),{cls:'compact'});
  return box('Track Record',`<p class="subtle">${esc(`Forward tests written down on December 9, 2026, before the games they grade. Only Kalshi-priced Anytime Goals, Points and Saves legs from ${r.start} count, at the last price before puck drop. Failed tests stay here. Amended December 11 in the stricter direction only: betting returns pay Kalshi’s taker fee, and the five edge tests share one 95% error rate, so each range shown is 99%.`)}</p>`+
    table(['Test','Sample','So far','Pass rule','Status'],rows.map(([a,b,c,d,e])=>[esc(a),esc(b),esc(c),esc(d),cell(esc(e),tone(e))]),{cls:'compact'})+markets+
    (r.before?.n?`<p class="tiny">${esc(`Before v2, the earlier formula's ${r.before.n.toLocaleString('en-US')} priced legs averaged a ${pct(r.before.mean,1)} chance and hit ${pct(r.before.actual,1)}, with log loss ${ll(r.before.model)} against Kalshi's ${ll(r.before.price)}.`)}</p>`:''));
}
// Promo forward tests (site/goal-forward.mjs, promoRecord), graded at deploy time into tracker/goal-record.json.
function promoRecordBox(kind){
  const r=S.goalRecord?.promos;if(!r)return '';
  const tone=x=>x==='Pass'?'good':x==='Fail'?'bad':'',range=x=>x.n?`${signed(x.mean,2)} (99% range ${signed(x.low,2)} to ${signed(x.high,2)})`:'—';
  const row=kind==='ice'?['Icebreaker: log score of the first scorer vs goals-per-game baseline',r.ice.days+' days',r.ice.days?range(r.ice)+`; first scorer in GOING’s top 10 on ${r.ice.top10} days`:'—','Range above zero, 60+ days',r.ice.status]:
    kind==='hat'?['Hat Trick: count against GOING’s expected count',r.hat.n.toLocaleString('en-US')+' skater-games',r.hat.n?`${r.hat.actual} hat tricks; expected ${r.hat.expected.toFixed(1)} (range ${r.hat.low} to ${r.hat.high})`:'—','Inside the range, 10,000+ skater-games',r.hat.status]:
    ['Crease: log score of the saves leader vs an equal share',r.crease.days+' days',r.crease.days?range(r.crease):'—','Range above zero, 60+ days',r.crease.status];
  return box('Track Record',`<p class="subtle">${esc(`Forward test written down on December 9, 2026, before the days it grades. GOING logs this page’s numbers before the day’s first puck drop; only days from ${r.start} count. A failed test stays here.`)}</p>`+
    table(['Test','Sample','So far','Pass rule','Status'],[row.map((x,i)=>i===4?cell(esc(x),tone(x)):esc(x))],{cls:'compact'}));
}
const tabs=menus.nhl.Promos;
const promoTabs=()=>`<div class="tools">${tabs.map(([t,p,id])=>`<a class="pill ${S.route.id===id?'on':''}" href="${href(p)}" ${S.route.id===id?'aria-current="page"':''}>${t}</a>`).join('')}</div>`;
const multiGames=()=>S.games.filter(g=>(S.f.multi||S.games.map(x=>x.id)).includes(g.id));
const selectTimes=()=>tools([...new Set(S.games.map(et))].map(t=>btn(t+' ET '+S.games.filter(g=>et(g)===t).length,'multiTime',t,multiGames().every(g=>et(g)===t)&&multiGames().length?'on':'')).join(''));
// Starter: a goalie with a posted saves line comes first. Books and Kalshi list saves only once the starter is
// known; on 2026-27 games Kalshi voided 13 of 900 saves markets (1.4%) because the listed goalie did not start.
const listedGoalies=t=>roster(t,true).filter(p=>propOdds(p,'Saves')?.line!=null);
const goalieCandidates=(t)=>{
  const raw=roster(t,true), officialNames=official(t)?.goalies||[], listed=listedGoalies(t);
  if(listed.length===1)return listed[0];
  const p=officialNames.map(n=>findNamed(t,n,true)).find(Boolean)||[...raw].sort((a,b)=>(b.gs||0)-(a.gs||0))[0];
  return p;
};
const starterStatus=p=>listedGoalies(p.team).length===1&&propOdds(p,'Saves')?.line!=null?badge('Line posted','g'):(official(p.team)?.goalies||[]).some(n=>findNamed(p.team,n,true)?.id===p.id)?badge('Projected'):badge('Most starts','r');
function creaseSamples(gms){
  const raw=gms.flatMap(g=>[g.a,g.h].map(t=>[goalieCandidates(t),g])).filter(x=>x[0]);
  const samples=raw.map(([p,g])=>{
    const mod=propModel(p,'Saves',g), s=seasonTeam(mod.opp).sf, l=p.logs.filter(r=>r[11]),sd=Math.sqrt(mean(l,r=>(r[9]-(mod.avg||0))**2)||0);
    const v=goalieModel(p,g);
    if(v)return {p,g,opp:mod.opp,sf:s,proj:v,sd:Math.sqrt(v+v*v/30)};
    return {p,g,opp:mod.opp,sf:s,proj:s!=null&&p.sv!=null?mean([s*p.sv,mod.proj].filter(x=>x!=null)):mod.proj,sd:Math.max(4,sd)};
  }).filter(x=>x.proj!=null);
  return {samples,share:leaderShares(samples.map(x=>({...x,id:x.p.id})),x=>x.proj,x=>x.sd)};
}
function crease(){
  const {samples,share}=creaseSamples(multiGames());
  const rows=samples.sort((a,b)=>share.get(b.p.id)-share.get(a.p.id)).map(({p,g,opp,sf,proj})=>{
    const o=propOdds(p,'Saves'),l=p.logs.filter(r=>r[11]),results=(archive().logs?.[p.id]||[]).find(r=>r[0]===g.id);
    return [person(p),starterStatus(p),o?.line??'—',round(p.saves),pct(p.sv,1),Math.max(0,...l.map(r=>r[9]||0)),team(opp),round(sf),round(sf),cell(round(proj),heat(proj,25,4)),pct(modelState()?nbAtLeast(proj,35):poissonTail(proj,35)),cell(pct(share.get(p.id),1),heat(share.get(p.id),.08,.045)),o?.line!=null?signed(proj-o.line):'—',results?.[9]??'—'];
  });
  return promoTabs()+slate({multi:true,tall:true})+box('King of the Crease',tools(`<span class="subtle">${samples.length} goalie candidates · based on NHL projected lineups and recent starts</span>`+btn('Save image','export','King of the Crease','primary right'))+
    table(['Goalie','Starter','Line','SV/GS','SV%','High','Opp','Shots / G','Shots','Saves','35+','Lead the Day','vs His Line','Result'],rows,{sort:'crease',wrap:'box',groups:[group('',2),group('Market',1),group('His Season',3),group('Matchup',2),group('Tonight',2),group('Upside',2),group('Value',1),group('Result',1)]}),'Saves = expected shots against times a shrunk save rate. Starter: Line posted means a saves line is up, which books and Kalshi list once the starter is known; Projected comes from NHL projected lineups; Most starts is a guess. Lead share accounts for ties.')+
    box('Winners',history('crease',18))+promoRecordBox('crease');
}
function openRecords(){
  return Object.entries(archive().opening||{}).filter(([id,[date]])=>date<S.day).map(([id,[date,a,h,goals]])=>({id,date,a,h,goals:[...goals].sort((x,y)=>x[2]-y[2])}));
}
function promoRanking(selected,ice,scope){
  const active=new Set(selected.flatMap(g=>[g.a,g.h]));
  const all=people().filter(p=>active.has(p.team)&&!p.goal), op=openRecords(), so=allShotRows();
  const st=[...active].map(t=>{
    const g=selected.find(g=>g.a===t||g.h===t), o=g.a===t?g.h:g.a, a=seasonTeam(t),b=seasonTeam(o);
    const q=op.filter(r=>r.a===t||r.h===t), start=q.filter(r=>r.goals[0]?.[0]===t);
    const quick=div(total(so.filter(([id])=>q.some(x=>x.id===id)),([,rows])=>rows.filter(r=>r[0]===t&&r[2]<=300&&r[5]).length),q.length);
    const tm=teamModel(g,t);
    // v2: a team's chance to score the day's first goal (earliest by game clock) is its expected goals over the
    // expected goals of every team selected, if goals arrive at a steady rate.
    const val=tm?tm.mu:ice?(div(start.length+1,q.length+2)||.5)*Math.sqrt(Math.max(.01,(a.gf??3)*(b.ga??3))):Math.sqrt((a.gf??3)*(b.ga??3));
    return {t,g,o,a,b,val,q,start,quick,tm};
  }).sort((a,b)=>b.val-a.val);
  const denom=total(st,x=>x.val), by=Object.fromEntries(st.map(x=>[x.t,x]));
  // With the model on, only skaters in the projected lineup, whose expected goals add up to the team's.
  const ranking=all.filter(p=>(!scope||p.team===scope)&&(!by[p.team].tm||by[p.team].tm.players.has(String(p.id)))).map(p=>{
    const x=by[p.team],l=p.logs, avg=p.g||0,opGoals=x.q.flatMap(r=>r.goals.filter(g=>g[0]===p.team&&g[2]<=600)),quick=opGoals.filter(g=>String(g[1])===p.id).length;
    const v=x.tm&&skaterModel(p,x.g);
    const teamPct=div(x.val,denom), pctTeam=v?v.goals/x.tm.mu:div(quick+avg,opGoals.length+(x.a.gf||3)), proj=v?v.goals:avg*x.val/(x.a.gf||3);
    return {p,x,avg,quick,teamPct,pctTeam,proj,hat:v?nbAtLeast(proj,3,nhlFit.hatNb):poissonAtLeast(proj||0,3),model:ice?(teamPct||0)*(pctTeam||0):proj};
  }).sort((a,b)=>b.model-a.model);
  return {all,st,denom,ranking};
}
// Pregame promo numbers for every game on the slate, logged once a day by scripts/track.mjs and graded by
// scripts/goal-record.mjs (site/goal-forward.mjs, promo tests).
export function nhlPromoSnapshot(){
  const games=S.games,{ranking}=promoRanking(games,true,null),{samples,share}=creaseSamples(games);
  const r4=x=>x==null?null:+x.toFixed(4);
  return {games:games.map(g=>String(g.id)),
    ice:Object.fromEntries(ranking.filter(r=>r.model>0).map(r=>[r.p.id,[r4(r.model),r4(r.avg)]])),
    hat:Object.fromEntries(ranking.filter(r=>r.proj>0).map(r=>[r.p.id,[r4(r.proj),r4(r.hat)]])),
    crease:Object.fromEntries(samples.map(x=>[x.p.id,[r4(x.proj),r4(share.get(x.p.id))]]))};
}
function iceAndHat(ice=true){
  const selected=multiGames(),scope=S.f.teamFilter,{all,st,denom,ranking}=promoRanking(selected,ice,scope);
  const totalHat=people().filter(p=>!p.goal).reduce((s,p)=>s+p.logs.filter(x=>x[6]>=3).length,0);
  const totals=ice?'':grid(4,[metric('Hat Tricks',totalHat),metric('Games',archive().boxGames??'—'),metric('Players with a Hat Trick',people().filter(p=>!p.goal&&p.logs.some(r=>r[6]>=3)).length),metric('2+ Goal Games',people().filter(p=>!p.goal).reduce((s,p)=>s+p.logs.filter(r=>r[6]>=2).length,0))]);
  const title=ice?'Icebreaker':'King of the Hat Trick';
  const teamCols=ice?['Team','Chance','Top Skaters','1st Goal','Time','SOG 0–5','Opp Allows']:['Team','xG','Total','GF/GP','5+ G','2G','HT','PP%','GA/GP','5+ GA','Goalie','SV%'];
  const teamRows=st.map(x=>{
    const {t,g,o,a,b,q,start,quick,val}=x, goal=goalieCandidates(o),games=before(t),vs=before(o);
    const scored=(g,tm)=>g.a===tm?g.sa:g.sh;
    const left=btn(team(t)+' '+(g.a===t?'@':'vs')+' '+logo(o),'teamPromo',t,scope===t?'on':'');
    return ice?[left,cell(pct(div(val,denom),1),heat(div(val,denom),.065,.025)),esc(ranking.filter(r=>r.p.team===t).slice(0,3).map(r=>r.p.name.split(' ').at(-1)).join(', ')),start.length+'/'+q.length,round(mean(start,r=>r.goals[0][2]/60),1)+' min',round(quick),round(b.ga,2)]:
      [left,round(val,2),g.odds?.total??'—',round(a.gf,2),games.filter(r=>scored(r,t)>=5).length,roster(t).reduce((s,p)=>s+p.logs.filter(r=>r[6]>=2).length,0),roster(t).reduce((s,p)=>s+p.logs.filter(r=>r[6]>=3).length,0),pct(a.pp,1),round(b.ga,2),vs.filter(r=>scored(r,r.a===o?r.h:r.a)>=5).length,esc(goal?.name||'—'),pct(goal?.sv,1)];
  });
  const players=ice?['Player','Line','Chance','1 in','Of Team','First 10 G','SOG','TOI']:['Player','Line','xG','3+ Goals','GP','G','G/GP','2G','HT','L10','PPG','TOI','PP TOI','SOG','Slot','Opp GA','Goalie','Result'];
  const rows=ranking.slice(0,S.f.more?500:40).map(({p,x,avg,model,quick,pctTeam,proj,hat})=>{
    const goal=goalieCandidates(x.o),slot=shotsFor(p.team).filter(r=>String(r[1])===p.id&&zone(r)===areas[0]).length, res=(archive().logs?.[p.id]||[]).find(r=>r[0]===x.g.id);
    return ice?[person(p),badge(getLine(p)||'—'),cell(pct(model,1),heat(model,.012,.007)),model>0?Math.round(1/model):'—',pct(pctTeam,1),quick,round(p.sog),round(p.min)]:
      [person(p),badge(getLine(p)||'—'),cell(round(proj,2),heat(proj,.38,.16)),pct(hat,2),p.gp,total(p.logs,r=>r[6]),round(avg,2),p.logs.filter(r=>r[6]>=2).length,p.logs.filter(r=>r[6]>=3).length,total(p.logs.slice(-10),r=>r[6]),p.stats.ppGoals??'—',round(p.min),round(div(mean(p.logs,r=>r[12]),60)),round(p.sog),slot,round(x.b.ga,2),esc(goal?.name||'—'),res?.[6]??'—'];
  });
  return promoTabs()+`<h1>${title} ${info(modelState()?(ice?'Chance = the skater’s expected goals divided by the expected goals of every team selected: the first goal of the day by game clock is a race between all of them. Tested on 2025-26 days, this scored better than the earlier first-goal formula, but the winner is still mostly luck.':'Expected goals come from GOING GOAL v2: expected ice time times shrunk scoring rates, scaled to the team’s expected goals. The 3+ chance uses a curve with more spread than Poisson, because a skater’s scoring rate varies from game to game. On the 2025-26 season, which the fit did not use, it predicted 96 hat tricks against 93 that happened; plain Poisson predicted 78.'):ice?'The score uses the team’s first-goal frequency and each skater’s share of early goals.':'Expected goals use each skater’s scoring rate and the matchup’s goal environment.')}</h1>`+
    (ice?tools(btn('Historical Data','history','ice')):'')+
    box('',slate({navOnly:true})+(ice?selectTimes():'')+tools(btn('All games','allmulti','')+btn('Clear','clearmulti','')+selected.length+' games · '+all.length+' skaters')+
      `<div class="chips">${S.games.map(g=>btn((selected.includes(g)?'✓ ':'+ ')+logo(g.a)+' @ '+logo(g.h)+' '+et(g),'multi',g.id,selected.includes(g)?'on':'')).join('')}</div>`)+
    tools(btn('Save image','export',title,'primary'))+totals+box(ice?'Teams':'Teams Tonight',table(teamCols,teamRows,{sort:'promo-teams',cls:'compact'}))+
    box('Players',(scope?tools(btn('Clear '+scope,'teamPromo',scope,'on')):'')+table(players,rows,{sort:'promo-skaters',cls:'compact'})+tools(btn(S.f.more?'Show less':'Show all','flip','more')))+
    box(ice?'Winners':'Hat Tricks This Season',history(ice?'ice':'hat',30))+(ice?'':box('Defenses Giving Up 2+ To One Player',table(['Defense','GP','GA/GP','2G','HT'],reg().map(t=>{
      const x=seasonTeam(t),l=people().flatMap(p=>p.logs.filter(r=>r[3]===t&&r[6]>=2));
      return [team(t),x.gp,round(x.ga,2),l.length,l.filter(r=>r[6]>=3).length];
    }).sort((a,b)=>b[3]-a[3]),{sort:'hat-defense'})))+promoRecordBox(ice?'ice':'hat');
}
function history(mode,max=50){
  if(mode==='ice'){
    const days=new Map();
    for(const q of openRecords()){const r=q.goals[0];if(r&&(!days.has(q.date)||days.get(q.date).r[2]>r[2]))days.set(q.date,{q,r});}
    return table(['Day','Broke the Ice','When','Game'],[...days].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,max).map(([d,{q,r}])=>[esc(d),person(people().find(x=>x.id===String(r[1])))?.html||'—',Math.floor(r[2]/60)+':'+String(r[2]%60).padStart(2,'0'),versus(q)]),{sort:'ice-history',cls:'compact'});
  }
  if(mode==='hat'){
    return table(['Day','Hat Trick','VS','Goals'],people().filter(p=>!p.goal).flatMap(p=>p.logs.filter(r=>r[6]>=3).map(r=>[p,r])).sort((a,b)=>b[1][1].localeCompare(a[1][1])).slice(0,max).map(([p,r])=>[esc(r[1]),person(p),team(r[3]),r[6]]),{sort:'hat-history',cls:'compact'});
  }
  const days=new Map();
  for(const p of people().filter(p=>p.goal))for(const r of p.logs){if(r[9]!=null&&(!days.has(r[1])||days.get(r[1])[1][9]<r[9]))days.set(r[1],[p,r]);}
  return table(['Day','Goalie','Saves','Shots Against','Opp'],[...days].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,max).map(([d,[p,r]])=>[esc(d),person(p),r[9],r[10],team(r[3])]),{sort:'crease-history',cls:'compact'});
}
export function nhlPlayer(id){
  const p=people().find(p=>p.id===id);if(!p)return;
  const m=p.goal?'Saves':mNames[S.route.title]&&S.route.title!=='Best Plays'?mNames[S.route.title]:'Shots on Goal',o=propOdds(p,m);
  dialog(p.name,teamBanner(p.team,p.pos)+tools(market(o?.line==null?'Save '+m:o.line+' '+(o.over||''),basePlay(p,m,undefined,{line:o?.line,odds:o?.over,side:'Over'})))+
    table(p.goal?['Date','Opp','TOI','Saves','SA','SV%']:['Date','Opp','TOI','G','A','PTS','SOG'],[...p.logs].reverse().map(r=>[esc(r[1]),team(r[3]),round(div(r[5],60)),...(p.goal?[r[9],r[10],pct(div(r[9],r[10]),1)]:[r[6],r[7],r[6]+r[7],r[8]])])),true);
}
export function nhlAction(act,v){if(act==='history'){dialog('Historical Data',history(v,100),true);return true;}return false;}
// ---- Ensemble Forecasts: who wins each game (overtime and shootout included).
// The shown chance is the market's: the moneyline with the margin removed, which was the most accurate number in
// testing. The ensemble (Elo, the GOING GOAL Poisson model and rest days) is shown beside it, and stands in only
// where no moneyline is posted. Forward tests in site/goal-forward.mjs decide whether it ever earns weight.
const restLabel=d=>d>=4?'4+':String(Math.round(d));
function marketHome(g){const a=implied(g?.odds?.am),h=implied(g?.odds?.hm);return a>0&&h>0?h/(a+h):null;}
export function nhlEnsembleRows(games=S.games){
  const st=modelState();if(!st)return [];
  return games.filter(g=>(g.date||S.day)>st.through).map(g=>{const m=gameMembers(st,g.h,g.a,g.date||S.day),market=marketHome(g);
    return {g,...m,market,shown:market??m.ensemble};});
}
function nhlModels(){
  const rows=nhlEnsembleRows();
  const how=`<details class="details"><summary>How the forecast is made, and how far to trust it</summary><p class="subtle">${esc('Win chance is the home team’s chance to win, overtime and shootout included. Market is the moneyline with the bookmaker’s margin removed. Ensemble combines three members fitted on the 2022-23 to 2025-26 seasons: Elo (goal margin counts, overtime and shootout results count half), the GOING GOAL Poisson model (each team’s expected goals, turned into a win chance), and days of rest. On 2025-26, which the fit did not use, the ensemble was better than Elo alone. On 2026-27 games through December 8, Kalshi’s price an hour before puck drop was clearly more accurate than the ensemble (log loss 0.652 against 0.663). Mixing the ensemble into the price made it worse, and betting where the two disagreed lost money. So the shown chance is the market’s, and Gap is a signal only. The ensemble stands in where no moneyline is posted.')}</p></details>`;
  if(!rows.length)return slate({date:true,tall:true})+box('Ensemble Forecasts',how+empty('Forecasts cover today’s and later games. Earlier days are graded in the Track Record below.'))+ensembleRecordBox();
  const side=(p,g)=>p==null?'—':p>=.5?logo(g.h)+' '+pct(p):logo(g.a)+' '+pct(1-p);
  const body=rows.map(r=>{const {g}=r,done=final(g);
    const result=done?(g.sh>g.sa?logo(g.h):logo(g.a))+` ${g.sa}–${g.sh}`:liveGame(g)?'Live':'—';
    const gap=r.market==null?null:r.ensemble-r.market;
    return {cls:done||liveGame(g)?'dim':'',cells:[versus(g),et(g),cell(side(r.shown,g),heat(Math.abs(r.shown-.5),0,.12)),r.market==null?'—':pct(r.market),pct(r.ensemble),pct(r.elo),pct(r.goal),`${round(r.muAway,2)}–${round(r.muHome,2)}`,`${restLabel(r.restAway)} / ${restLabel(r.restHome)}`,gap==null?'—':signed(gap*100,1),esc(g.odds?.provider||'—'),result]};
  });
  return slate({date:true,tall:true})+box('Ensemble Forecasts',how+table(['Game','Puck Drop','Win Chance','Market (home)','Ensemble (home)','Elo','GOING GOAL','Expected Goals (away–home)','Rest Days (away / home)','Gap (signal)','Line','Result'],body,{sort:'nhl-ensemble',cls:'compact'}),'Market and member columns are the home team’s chance. Gap = ensemble minus market, in points.')+ensembleRecordBox();
}
function ensembleRecordBox(){
  const r=S.goalRecord?.ensemble;if(!r)return '';
  const t=r.tests,tone=x=>x==='Pass'?'good':x==='Fail'?'bad':'',ll=x=>x==null?'—':x.toFixed(4);
  const range=(x,unit)=>x.n?`${signed(x.mean*100,1)}${unit} (99% range ${signed(x.low*100,1)}${unit} to ${signed(x.high*100,1)}${unit})`:'—';
  const rows=[['Calibration',r.games.n+' games',r.games.n?`${pct(r.games.ensemble,1)} average ensemble chance, ${pct(r.games.actual,1)} won`:'—','Within 3 points, 400+ games',t.calibration],
    ['Accuracy against the market',r.games.n+' games',r.games.n?`Log loss ${ll(r.games.llEnsemble)} vs ${ll(r.games.llMarket)}`:'—','Lower than the market, 400+ games',t.accuracy],
    ['Betting 3+ point gaps at the posted price',t.betting.n+' bets',t.betting.n?range(t.betting,'%')+' return':'—','Range above zero, 300+ bets',t.betting.status]];
  return box('Track Record',`<p class="subtle">${esc(`Forward tests written down on December 9, 2026, before the games they grade. Only games from ${r.start} count, at the last moneyline GOING saw before puck drop. A failed test stays here.`)}</p>`+
    table(['Test','Sample','So far','Pass rule','Status'],rows.map(([a,b,c,d,e])=>[esc(a),esc(b),esc(c),esc(d),cell(esc(e),tone(e))]),{cls:'compact'}));
}
export function nhlPage(){return ({'nhl-preview':hPreview,'nhl-lines':hLines,'nhl-props':propsPage,crease,'nhl-ensemble':nhlModels,ice:()=>iceAndHat(true),hat:()=>iceAndHat(false)})[S.route.id]();}
export function nhlResult(p){
  const row=(archive().logs?.[p.id]||[]).find(x=>x[0]===p.game);
  return row?getLog(row,p.market)??null:null;
}
