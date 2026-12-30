import {bet as slipBet,gameBets,pricesFor} from './bet-slip.mjs';
import {per100} from './plain-chance.mjs';
import {series,rankMeter} from './visuals.mjs';
import {bandErrors,errorAt,edgeTestFromFair,edgeText} from './edge-test.mjs';
import {nbaPropTabs,href} from './config.mjs';
import {total,mean,round,pct,div,rate,heat,signed,seasonLimit,distanceZone,american} from './math.mjs';
import {current as S,esc,box,plain,grid,card,metric,logo,team,teamName,teamBanner,table,cell,tile,group,tools,btn,toggle,toggles,select,search,info,empty,slate,hero,versus,injuryList,oddsNote,person,market,basePlay,propOdds,gameDay,gamesFor,final,dialog,badge,action,local,et,dateKey,dateAdd,store,matchupTable,matchupNote,ordinal,stacked} from './ui.mjs';
import {calls,seasonHigh,winningPra} from './nba-king-calls.mjs';
import {courtOut,courtDefense,courtField,courtLines,courtRecord,courtRecentGames,courtThresholds,pra} from './nba-court.mjs';
import {absenceFactor,teamOuts,statKey as jackpotKey} from './nba-jackpot-players.mjs';
import {openingTables,teamFirst,shotTables,makeEdge,earlyShares,blendShare,scorerShares,fairChances,impliedChance,americanFrom,roundRobin,regression,convictionTier} from './first-basket.mjs';
import {propQuotes} from './ui.mjs';
import {teamCode} from './market-watch-data.mjs';
import {nbaName} from './nba-names.mjs';
import {kalshiOver} from './market-chance.mjs';
import {nbaFairChain,verdictText} from './fair-price.mjs';
import {nbaFairEvidence} from './nba-fair-evidence.mjs';
import {allowedRanks,markets} from './nba-parlay-engine.mjs';
import {rotationTeammates,teammateSplits} from './nba-lineup-splits.mjs';
import {pricingTable} from './lab-core.mjs';
import {typeLetters as letters,minimumTypeShots,shotMixLabels,eligibleShot,shotMix,playerProfile,assistLabels,assistArchive,assistMatchup} from './nba-research.mjs';

import {currentStint,evidenceGroups,exactRecord,firstBasketHistory,pastDefenseRanks,propStats,propValue,roleTrend,sharedAvailability,teamStrength} from './nba-role-data.mjs';
import {playerTracking} from './nba-tracking-stats.mjs';
import {pageCode} from './page-code.mjs';
import {makerAction} from './nba-parlay-maker.mjs';
import {leanNote,openLean} from './nba-prop-leans.mjs';
import {showRotations,verifyStarters} from './nba-rotation-view.mjs';
import {evidenceBody,exactQuoteComparison,formatQuoteTime,legEvidenceButton} from './nba-evidence-view.mjs';


const nbaKeys=propStats;
const positions=['All','PG','SG','SF','PF','C','G','F'];
const zones=['Restricted Area','Paint','Mid-Range','Corner 3','Above the Break 3'];
const periods=['Season','Last 10','Last 5','Last 3'];
const source=()=>S.data;
const teams=()=>Object.keys(source().teams||{}).sort((a,b)=>teamName(a).localeCompare(teamName(b)));
const played=(l,d=S.day)=>l.filter(r=>r[1]<d).sort((a,b)=>a[1].localeCompare(b[1]));
let memo, archive, lastDay;
function reset(){
  if(archive!==source()||lastDay!==S.day){
    archive=source();lastDay=S.day;memo={players:null,shots:null,team:{},types:{}};
  }
  return memo;
}
function shots(){
  const m=reset();if(m.shots)return m.shots;
  const map={all:[],players:{},off:{},def:{},games:{}};
  for(const [gid,rs] of Object.entries(source().shots||{})){
    const date=source().dates?.[gid]||source().first?.[gid]?.date;
    if(!date||date>=S.day)continue;
    map.games[gid]=rs;
    for(const r of rs){map.all.push(r);(map.players[r[0]]??=[]).push(r);(map.off[r[1]]??=[]).push(r);(map.def[r[2]]??=[]).push(r);}
  }
  return m.shots=map;
}
const profile=id=>reset().types[id]??=playerProfile((shots().players[id]||[]).filter(eligibleShot));
const type=id=>profile(id).letter||'—';
const typeLabel=id=>[type(id),profile(id).lean].filter(Boolean).join(' / ');
function players(){
  const m=reset();if(m.players)return m.players;
  // Past slates keep the team he played for then.
  const moved=source().roster?.day<=S.day?source().roster.players:null;
  return m.players=Object.entries(source().players||{}).map(([id,[name,pos,img,team]])=>{
    const l=played(source().pg?.[id]||[]),a=mean(l,x=>x[8]),reb=mean(l,x=>x[9]);
    const position=pos==='G'?a>=3.2?'PG':'SG':pos==='F'?reb>=5?'PF':'SF':pos;
    const last=l.at(-1)?.[2]||team, now=moved?.[id]||last;
    return {id,name,pos:position,rawPos:pos,img,team:now,...(now!==last?{newTeam:true}:{}),logs:l,gp:l.length,min:mean(l,x=>x[5])};
  }).filter(p=>p.gp);
}
const scheduled=(all=false)=>players().filter(p=>all||gamesFor(p.team));
const filtered=()=>scheduled(!S.games.length).filter(p=>(S.f.position==='All'||!S.f.position||p.pos===S.f.position||p.rawPos===S.f.position)&&(!S.f.search||p.name.toLowerCase().includes(S.f.search.toLowerCase()))&&(!S.f.gameFilter||S.f.gameFilter==='All games'||gamesFor(p.team)?.id===S.f.gameFilter)&&(!S.game||S.f.allGames||[S.game.a,S.game.h].includes(p.team)));
const offenseFields=[['PPG','ppg'],['ORTG','ortg'],['3PM','threes'],['3PA Rate','tpr'],['FT Rate','ftr'],['TOV %','tov'],['OREB %','oreb'],['Paint Share','paint'],['Paint FG%','paintFg'],['Mid Share','mid'],['Mid FG%','midFg'],['Trans Share','trans'],['Trans Pts','transPts'],['Ball Move','assist']];
const defFields=offenseFields.map(([a,b])=>[a==='ORTG'?'DRTG':a==='TOV %'?'Forced TOV%':a==='OREB %'?'DREB %':a,b]);
const percentKeys=new Set(['tpr','ftr','tov','oreb','paint','paintFg','mid','midFg','trans','assist','dreb']);
const display=(k,v)=>percentKeys.has(k)?pct(v,0):round(v,['ortg','ppg','pace','net','margin','avgTotal'].includes(k)?1:0);
function teamStat(t,window='Season'){
  const m=reset(), key=t+window;if(m.team[key])return m.team[key];
  const data=source().tg||{}, l=seasonLimit(played(data[t]||[]),window);
  const other=l.map(r=>(data[r[2]]||[]).find(x=>x[0]===r[0])).filter(Boolean);
  const sample=new Set(l.map(x=>x[0]));
  const event=(s)=>s.filter(x=>sample.has(x[0]));
  const n=(rows,x)=>total(rows,r=>r[x]), avg=(rows,x)=>mean(rows,r=>r[x]);
  const poss=rows=>mean(rows,r=>r[7]+.44*r[10]-r[11]+r[13]);
  const shotMap=shots();
  const makes=(raw)=>raw.filter(x=>x[7]).length;
  const sums=(rows,opp,raw)=>{
    const pa=raw.filter(x=>x[5]<13&&x[6]!==3),mid=raw.filter(x=>x[5]>=13&&x[6]!==3);
    return {ppg:avg(rows,4),ortg:div(avg(rows,4)*100,poss(rows)),threes:avg(rows,8),tpr:div(n(rows,9),n(rows,7)),ftr:div(n(rows,10),n(rows,7)),tov:div(avg(rows,13),poss(rows)),
      oreb:div(n(rows,11),n(rows,11)+n(opp,12)),dreb:div(n(rows,12),n(rows,12)+n(opp,11)),paint:div(n(rows,14),n(rows,4)),paintFg:div(makes(pa),pa.length),
      mid:div(mid.length,raw.length),midFg:div(makes(mid),mid.length),trans:div(n(rows,15),n(rows,4)),transPts:avg(rows,15),assist:div(n(rows,16),n(rows,6))};
  };
  const raw=[...sample].flatMap(g=>shotMap.games[g]||[]), o=sums(l,other,raw.filter(r=>r[1]===t)),d=sums(other,l,raw.filter(r=>r[2]===t));
  d.oreb=o.dreb;
  const game={pace:mean([poss(l),poss(other)].filter(x=>x!=null)),net:o.ortg!=null&&d.ortg!=null?o.ortg-d.ortg:null,margin:mean(l,r=>r[4]-r[5]),avgTotal:mean(l,r=>r[4]+r[5])};
  return m.team[key]={t,o,d,game,l,other};
}
// Where the lower number is better: what a defense allows (but not the turnovers it forces or its own rebounds), and an offense's turnovers.
const lowIsBetter=(side,key)=>side==='d'?!['oreb','tov'].includes(key):side==='o'&&key==='tov';
function ranks(list,access,inv=false){
  return new Map(list.filter(x=>access(x)!=null).sort((a,b)=>(access(b)-access(a))*(inv?-1:1)).map((x,i)=>[x.t,i+1]));
}
const gameMetrics=[['Pace','pace'],['Net RTG','net'],['Avg Margin','margin'],['Avg Total','avgTotal'],['ATS','ats'],['O/U','ou']];

function trendSample(leg,context){
  const row=roleData().players.find(x=>x.p.id===leg.player);
  if(!row)return null;
  const groups=evidenceGroups(row.p.logs,{opponent:leg.opp,team:leg.team,
    venue:gamesFor(leg.team)?.h===leg.team?'home':'away',day:leg.date,teamGames:source().tg||{},without:row.without?.without});
  const group=groups.find(g=>g.label===(context==='Head-to-head'?'Vs '+leg.opp:context));
  if(!group||context==='Back-to-back'&&!group.todayBackToBack)return null;
  return exactRecord(group.sample,leg.stat,leg.line,leg.side);
}
function weeklyStrength(){
  const earlier=dateAdd(S.day,-7);
  const rows=teams().map(t=>{
    const all=played(source().tg[t]||[]);
    const recent=all.slice(-10), previous=all.filter(row=>row[1]<earlier).slice(-10);
    const current=teamStrength(recent), before=teamStrength(previous);
    return {t,current,before};
  }).filter(row=>row.current.n).sort((a,b)=>b.current.net-a.current.net);
  return box('Team Strength & Weekly Movement',table(['Rank','Team','Recent games','Off / 100','Def / 100','Net / 100','Δ vs last week','Pace'],
    rows.map(({t,current,before},i)=>[i+1,team(t),current.n,round(current.offense),round(current.defense),round(current.net),
      current.n>=5&&before.n>=5&&current.net!=null&&before.net!=null?signed(current.net-before.net):'—',round(current.pace)]),
    {cls:'compact',sort:'nba-strength',wrap:'box'}),
    'Ranked by net points per 100 estimated possessions over the last 10 team games. Weekly change compares that window with the one available seven days earlier. Pace is estimated possessions per game.');
}

function league(){
  const w=S.f.window||'Season';
  const list=teams().map(t=>teamStat(t,w));
  const colsets=[['o',offenseFields],['d',defFields],['game',gameMetrics]];
  const metrics=colsets.map(([k,fields])=>fields.map(([,key])=>ranks(list,x=>x[k][key],lowIsBetter(k,key))));
  return slate()+box('League Stats Chart',tools(toggles(periods,'window')+btn(S.f.rank?'Show Values':'Show Rank','flip','rank')+btn(S.f.todayTeams?'All Teams':"Today's Teams Only",'flip','todayTeams'))+
    table(['Team',...colsets.flatMap(([,f])=>f.map(([n])=>n))],list.filter(x=>!S.f.todayTeams||gamesFor(x.t)).sort((a,b)=>(b.game.net??-100)-(a.game.net??-100)).map(x=>[team(x.t),...colsets.flatMap(([k,f],i)=>f.map(([,key],j)=>{
      const rank=metrics[i][j].get(x.t),v=x[k][key];return cell(S.f.rank?ordinal(rank):display(key,v),heat(rank,15.5,5,true),ordinal(rank)+' in the league');
    }))]),{cls:'wide',groups:[group('',1),group('Offense',14),group('Defense (Allowed)',14),group('Game & Betting',6)],sort:'nba-league',wrap:'box'}),
    'Rankings compare the selected window of regular-season games. Unavailable historical prices are left blank.')+weeklyStrength();
}
const tabbar=(labels,key)=>`<div class="viewtabs">${labels.map(v=>`<button type="button" class="viewtab ${S.f[key]===v?'on':''}" ${action('set',key+':'+v)}>${esc(v)}</button>`).join('')}</div>`;
const matchupMeasures={
  ppg:['Points',6],ortg:['Points',6],threes:['Threes',7],tpr:['3PA',11],oreb:['Offensive Rebounds',13],
  ftr:['FTA',12],paint:['Paint Points',null],paintFg:['Paint Points',null],mid:['Mid-Range Points',null],
  midFg:['Mid-Range Points',null],trans:['Fast Break Points',null],transPts:['Fast Break Points',null],assist:['Assists',8],
};
function matchupMetric(label,key,klass=''){
  return Object.hasOwn(matchupMeasures,key)?btn(label,'matchupDetail',key,klass):label;
}
function matchupDetail(g,key){
  const [label,index]=matchupMeasures[key];
  const window=S.f.window||'Season';
  const shotValues=new Map();
  if(index==null){
    const inZone=key==='paint'||key==='paintFg'?s=>s[6]===2&&s[5]<13:
      key==='mid'||key==='midFg'?s=>s[6]===2&&s[5]>=13:s=>s[11]===1;
    for(const [game,events] of Object.entries(shots().games)){
      if((key==='trans'||key==='transPts')&&!events.some(s=>s[11]===0||s[11]===1))continue;
      const counts=new Map();
      for(const s of events)if(s[7]&&inZone(s))counts.set(s[0],(counts.get(s[0])||0)+s[6]);
      shotValues.set(game,counts);
    }
  }
  const value=(p,r)=>index==null?(shotValues.has(r[0])?shotValues.get(r[0]).get(p.id)||0:null):r[index];
  const onTeam=(p,t)=>p.logs.filter(r=>r[2]===t);
  const gameWindow=new Map(teams().map(t=>[t,teamStat(t,window).l]));
  const gameIds=new Map([...gameWindow].map(([t,logs])=>[t,new Set(logs.map(r=>r[0]))]));
  const allowed=new Map(positions.slice(1,6).map(pos=>[pos,new Map()]));
  for(const p of players()){
    const byDefense=allowed.get(p.pos);
    if(!byDefense)continue;
    for(const r of p.logs){
      const defense=r[3], result=value(p,r);
      if(!gameIds.get(defense)?.has(r[0])||result==null)continue;
      const values=byDefense.get(defense)||new Map();
      values.set(r[0],(values.get(r[0])||0)+result);
      byDefense.set(defense,values);
    }
  }
  const panels=[[g.a,g.h],[g.h,g.a]].map(([t,o])=>{
    const sample=gameIds.get(t)||new Set();
    const rows=players().filter(p=>onTeam(p,t).length).map(p=>{
      const logs=onTeam(p,t).filter(r=>sample.has(r[0]));
      const values=logs.map(r=>value(p,r)).filter(x=>x!=null);
      return {p,logs,values,avg:mean(values),min:mean(logs,r=>r[5])};
    }).filter(x=>x.logs.length).sort((a,b)=>b.min-a.min);
    const rotation=rows.filter(x=>x.min>=12&&x.logs.length>=3);
    const offenseTotal=total(rows,x=>total(x.values));
    const byPosition=[...allowed].map(([pos,byDefense])=>{
      const denominator=t=>gameWindow.get(t).filter(r=>index!=null||shotValues.has(r[0])).length;
      const averages=teams().map(t=>[t,div(total([...(byDefense.get(t)?.values()||[])]),denominator(t))]);
      const rank=allowedRanks(averages).get(o);
      const own=div(total(rotation.filter(x=>x.p.pos===pos),x=>total(x.values)),denominator(t));
      return [pos,round(averages.find(([team])=>team===o)?.[1]),rankLabel(rank)+rankMeter(rank),round(own)];
    });
    const stat=key==='threes'||key==='tpr'?'Threes':'Points';
    const rotationShots=rotation.flatMap(x=>(shots().players[x.p.id]||[]).filter(s=>s[1]===t&&eligibleShot(s)));
    const byType=letters.map(letter=>{
      const count=rotationShots.filter(s=>type(s[0])===letter).length;
      const match=defenseLogs(stat,letter,nbaKeys[stat],true),values=match.deltas.get(o)||[];
      return {letter,count,values,rank:match.rank.get(o)};
    }).filter(x=>x.count).map(x=>[x.letter,signed(mean(x.values)),x.values.length,rankLabel(x.rank),pct(div(x.count,rotationShots.length))]);
    return card(teamBanner(t,'Offense vs '+o),table(['Player','Type','MIN',label,'Team Share'],rows.map(x=>({
      cls:rotation.includes(x)?'':'subtle',
      cells:[person(x.p),typeLabel(x.p.id),round(x.min),round(x.avg),pct(div(total(x.values),offenseTotal))],
    })))+box('Allowed by Position',table(['Position',o+' Allows','Rank',t+' Rotation'],byPosition))+
    box('Allowed by Type',table(['Type','+/− '+stat,'Games','Rank','Shot Share'],byType)));
  });
  dialog(label+' · '+window,grid(2,panels),true);
}

function getSummary(g,w){
  const league=teams().map(t=>teamStat(t,w)), fields=[['Points per 100','ortg'],['Pace','pace'],['Fast Break Share','trans'],['Threes Made','threes'],['Free Throw Rate','ftr'],['Rebound Share','oreb'],['Turnover Rate','tov'],['Paint FG%','paintFg'],['Mid-Range FG%','midFg']];
  const place=(k,key)=>ranks(league,x=>x[k][key],lowIsBetter(k,key));
  const sideTable=(a,d)=>matchupTable(a,d,fields.map(([n,k])=>{
    // Both teams set the pace, so a fast team helps the offense from either side. 1st is the fastest.
    const pace=k==='pace', own=pace?'game':'o', their=pace?'game':'d', x=teamStat(a,w), y=teamStat(d,w), r=place(their,k).get(d);
    return {name:matchupMetric(n,k,'link'),off:{text:display(k,x[own][k]),rank:place(own,k).get(a)},def:{text:display(k,y[their][k]),rank:r,...(pace&&r!=null?{t:1-(r-1)/(league.length-1)}:{})}};
  }),league.length);
  return grid(2,[sideTable(g.a,g.h),sideTable(g.h,g.a)],'matchup-pair')+matchupNote;
}
function keys(){
  const g=S.game,w=S.f.window||'Season',v=S.f.view||'Summary',top=slate();
  if(!g)return top+box('Matchup Keys',empty('No matchup selected.'));
  const under=Date.parse(g.iso)<=Date.now();
  const heading=tools(`${versus(g)}<span class="right"></span>${under?`<a class="pill" href="${href('up/live.html')}">Live lines</a><span class="tiny">Before tip:</span>`:''}${badge('Spread  '+(g.odds?.details??'—'))}${badge('Total  '+(g.odds?.total??'—'))}${badge('ML  '+g.a+' '+(g.odds?.am??'—')+' / '+g.h+' '+(g.odds?.hm??'—'))}`)+gameBets('nba',g.a,g.h,{tip:g.iso})+grid(2,[g.a,g.h].map(t=>card(logo(t)+' '+t+' Injuries',injuryList(t))));
  let body='';
  if(v==='Summary')body=`${getSummary(g,w)}`;
  if(v==='Categories')body=grid(2,[g.a,g.h].map(t=>{
    const x=teamStat(t,w);
    const league=teams().map(q=>teamStat(q,w)), at=(side,k)=>{const r=ranks(league,q=>q[side][k],lowIsBetter(side,k)).get(t);return r==null?'—':tile(stacked(display(k,x[side][k]),ordinal(r)),r,1-(r-1)/(league.length-1));};
    return card(teamName(t),table(['Stat','Offense','Defense'],offenseFields.map(([n,k])=>[matchupMetric(n,k,'link'),at('o',k),at('d',k)]),{cls:'compact tiles board-teams matchup',wrap:'fit'})+'<p class="tiny">Green is near the top of the league for this team, red near the bottom.</p>');
  }));
  if(v==='Overview')body=grid(2,[g.a,g.h].map(t=>teamBanner(t)+grid(3,[['PPG','ppg'],['ORtg','ortg'],['3PM','threes'],['Pace','pace'],['Net rating','net'],['Avg margin','margin']].map(([n,k])=>metric(n,matchupMetric(display(k,teamStat(t,w).o[k]??teamStat(t,w).game[k]),k))))))+getSummary(g,w);
  if(v==='Rotations & History')body=grid(2,[g.a,g.h].map(t=>teamBanner(t)+table(['Player','MIN','PTS','AST','REB'],players().filter(p=>p.team===t).sort((a,b)=>b.min-a.min).slice(0,12).map(p=>[person(p),round(p.min),...[6,8,9].map(k=>round(mean(p.logs,r=>r[k])))]))+table(['Date','Opp','Score','Margin'],teamStat(t,w).l.slice(-6).reverse().map(r=>[esc(r[1]),team(r[2]),r[4]+'–'+r[5],signed(r[4]-r[5],0)]))));
  return top+box('Matchup Keys',tools(toggles(periods,'window')+btn('Show All Summaries','allSummaries',''))+heading+tabbar(['Overview','Categories','Rotations & History','Summary'],'view')+body+`<p class="tiny">${oddsNote(g)}</p>`,'Season and recent-game statistics are matched offense against defense.','nba-matchup-keys');
}
const outStatus = status => /^(out|injured reserve|suspension|suspended)$/i.test(status||'');

function assistData(player,opponent){
  const memo=reset();
  if(memo.assistInjuries!==S.injuries){
    memo.assistInjuries=S.injuries;
    memo.assistRows=new Map();
  }
  const id=JSON.stringify([player.id,opponent]);
  if(memo.assistRows.has(id))return memo.assistRows.get(id);
  if(!memo.assistArchive){
    const games={};
    for(const [id,events] of Object.entries(shots().games)){
      if(!events.length)continue;
      games[id]={id,offenses:new Map(events.map(shot=>[shot[1],shot[2]]))};
    }
    memo.assistArchive=assistArchive(source(),players(),games,id=>profile(id).letter);
  }
  const roster=players().filter(p=>p.team===player.team&&p.id!==player.id);
  const report=nbaInjuryReport(player.team);
  const statuses=new Map(report.map(row=>[nbaName(row.name),row.status]));
  const unavailable=new Set(roster.filter(p=>outStatus(statuses.get(nbaName(p.name)))).map(p=>p.id));
  const recent=teamStat(player.team).l.slice(-3).map(log=>log[0]);
  const newAbsences=new Set(roster.filter(p=>unavailable.has(p.id)&&
    recent.filter(id=>p.logs.some(log=>log[0]===id&&log[2]===p.team)).length>=2).map(p=>p.id));
  const result=assistMatchup(memo.assistArchive,player,roster,opponent,unavailable,newAbsences,id=>profile(id).letter);
  const own=teamStat(player.team),defense=opponent?teamStat(opponent):null;
  const league=memo.leagueMakes??=mean(teams().flatMap(t=>teamStat(t).l),log=>log[6]);
  const ownMakes=mean(own.l,log=>log[6]),allowed=mean(defense?.other||[],log=>log[6]);
  result.chances=ownMakes!=null&&allowed!=null&&league>0?(ownMakes+allowed)/(2*league)-1:null;
  result.volume=own.o.tpr;
  result.leagueMix=memo.assistArchive.league;
  memo.assistRows.set(id,result);
  return result;
}
const pullLabel=value=>value>0?'Over':value<0?'Under':'Even';
const readCell=(label,title='')=>cell(esc(label),label==='Over'?'good heat':label==='Under'?'bad heat':label==='Mixed'?'mid heat':'',title);
const rankLabel=rank=>rank?'#'+rank.rank+' of '+rank.total:'—';
function assistRecipientRow(recipient,n){
  const {player,mix,out,defense,letter}=recipient;
  return [person(player,false),letter?badge(typeLabel(player.id)):'—',
    ...mix.map(count=>cell(count,heat(count,2,2))),
    pct(div(recipient.n,n)),out?'Out':defense?cell(rankLabel(defense.rank),defense.n<5?'subtle':'',
      signed(defense.delta)+' assisted makes vs baseline · '+defense.above+' of '+defense.n+' above'):'—'];
}
function assistsVsLine(player,line){
  if(line==null)return empty('No quoted assists line for this game.');
  const logs=player.logs.slice(-15);
  const max=Math.max(line,...logs.map(log=>log[8]),1);
  const bars=logs.map(log=>{
    const value=log[8],cls=value>line?'good':value<line?'bad':'mid';
    return `<div class="assist-bar" title="${esc(log[1]+' · '+log[3]+' · '+value+' assists')}">
      <b>${value}</b><span class="assist-bar-track"><i class="${cls}" style="height:${100*value/max}%"></i></span>
      <small>${esc(log[1].slice(5))}</small></div>`;
  });
  return `<p class="subtle">Tonight’s line ${esc(line)} · Last ${logs.length} games</p>
    <div class="assist-line-chart" role="img" aria-label="${esc('Assists by game: '+logs.map(log=>log[8]).join(', ')+'; line '+line)}">
      <div class="assist-bar-marker" style="bottom:${100*line/max}%"></div>${bars.join('')}</div>`;
}
function assistPanel(player,opponent,line){
  const data=assistData(player,opponent);
  const {recipients,kinds,events,former,leagueMix,signals,read,lineup}=data;
  const headers=['Recipient','Type',...assistLabels,'Share','Vs Type'];
  const top=recipients.filter(r=>r.n).slice(0,4),rest=recipients.filter(r=>!top.includes(r));
  const recipientRows=top.map(r=>assistRecipientRow(r,events));
  if(rest.length){
    recipientRows.push(['Everyone Else','—',...assistLabels.map((_,i)=>total(rest,r=>r.mix[i])),
      pct(div(total(rest,r=>r.n),events)),'—']);
  }
  if(former)recipientRows.push(['Former teammates','—',...kinds.map((k,i)=>k.n-total(recipients,r=>r.mix[i])),pct(div(former,events)),'—']);
  recipientRows.push(['Total','—',...kinds.map(k=>pct(div(k.n,events))),events,'—'],
    [esc(opponent||'Opponent')+' Allows','—',...kinds.map(k=>rankLabel(k.rank)),'—','—']);
  const shortLog=player.logs.slice(-6).reverse();
  const [targets,types,lineupRead]=signals;
  return box(esc(player.name)+' · Assist Spots',grid(2,[
    card('Who He Assists',table(headers,recipientRows)+
      (rest.length?`<details><summary>Everyone Else +${rest.length}</summary>${table(headers,rest.map(r=>assistRecipientRow(r,events)))}</details>`:'')),
    card('The Read',table(['Factor','Player / Matchup','Pull'],[
      ['Chances',data.chances==null?'—':signed(data.chances*100)+'%','Context'],
      ['Targets',data.targetDelta==null?'Small sample':signed(data.targetDelta)+' assisted makes · '+pct(div(data.covered,events))+' covered',readCell(pullLabel(targets))],
      ['Assist Types',data.mixEdge==null?'Small sample':esc(opponent||'Opponent')+' vs his assist mix',readCell(pullLabel(types))],
      ['Lineup',data.lineupDelta==null?'No qualified split':signed(data.lineupDelta)+' assists in games without',readCell(pullLabel(lineupRead))],
      ['Volume',pct(data.volume)+' team 3PA share','Context'],
      ['The Read',events+' assisted makes',readCell(read)],
    ])),
    card('Assist Types',table(['Type','Assists','Player Share','League Share','Defense per Game','Rank'],kinds.map((k,i)=>
      [assistLabels[i],k.n,pct(div(k.n,events)),pct(div(leagueMix[i],total(leagueMix))),round(k.avg),rankLabel(k.rank)]))),
    card('Vs The Line',assistsVsLine(player,line)),
    card('Game Log',table(['Date','Opponent','MIN','AST','Vs Tonight’s Line'],shortLog.map(log=>
      [esc(log[1]),team(log[3]),round(log[5]),log[8],line==null?'—':signed(log[8]-line)]))),
    card('Lineup',table(['Teammate','With · AST/G','Games','Without · AST/G','Games','Status'],lineup.map(r=>
      [person(r.player,false),round(r.withAvg),r.withN,round(r.withoutAvg),r.withoutN,r.recentOut?'New absence':'—']))),
  ]),'HoopR assisted field goals. Lineup splits compare whole games with and without each teammate.');
}

// Fair price chain (site/fair-price.mjs): model distribution at tonight's line, recalibrated out of sample, priced.
const fairFor=(p,m,price)=>{
  const st=S.opportunity,row=st?.players?.[String(p.id)];
  if(!row||price?.line==null)return null;
  const outs=S.day===dateKey()?teamOuts(st,p.team,nbaInjuryReport(p.team).filter(x=>courtOut(x.status))):null;
  return nbaFairChain(row,m,price.line,{over:price.over,under:price.under,provider:price.provider},st.params,undefined,outs?.players.length?absenceFactor(jackpotKey[m],outs):1);
};
const fairCells=f=>{
  if(!f)return ['—','—','—','—'];
  const r=f.range,pct1=x=>x==null?'—':pct(x,1);
  const model=cell(round(f.mean)+(r?'<br><small>'+r[.1]+'–'+r[.9]+' (80%)</small>':''),'','Model mean and the middle 80% of its distribution');
  const fair=cell(pct1(f.fair.over)+' / '+pct1(f.fair.under)+'<br><small>'+esc(f.fairOdds.over||'—')+' / '+esc(f.fairOdds.under||'—')+(f.push>.005?' · push '+pct1(f.push):'')+'</small>','',
    'Calibrated chance of Over / Under and the fair odds for each side');
  const mk=f.market?cell(pct1(f.market.over)+'<br><small>hold '+pct1(f.market.hold)+'</small>','','Over after removing the book margin from both sides'):'—';
  // A model this far from the price is usually missing something, so it gets no color.
  const apart=f.market&&Math.abs(f.fair.over-f.market.over)>.08;
  const e=f.best==null?'—':cell((f.best>=0?'+':'')+pct(f.best,1)+'<br><small>'+(f.side==='over'?'Over':'Under')+(f.netOfFees?' · after fee':'')+(apart?' · far from the market':'')+'</small>',f.best>0&&!apart?heat(f.best,0,.05):'',apart?'The model and the market differ by more than 8 per 100. That usually means the model is missing something.':verdictText[f.verdict]);
  return [model,fair,mk,e];
};
const fairNote=()=>{
  const e=nbaFairEvidence,w=e.walkForward;
  return `<p class="tiny">Fair Price: the GOING UP model's distribution for tonight (no market inputs), its chance at the exact line, recalibrated on ${w.lines.toLocaleString()} later DraftKings lines it had not seen, and the fair odds. Edge is the expected profit per unit at the listed price, after Kalshi's fee on Kalshi quotes. Out of sample the recalibrated model was still less accurate than DraftKings' no-vig price (log loss ${w.logLoss.recalibrated_model} vs ${w.logLoss.no_vig_market}), and betting its edges lost money at every size tested, so these are fair prices to compare, not bet signals. ${S.opportunity?'':'Model projections are not loaded for this slate.'} <a href="${href('up/fair-prices.html')}">Calibration and backtest</a>.</p>`;
};
const navProps=()=>`<div class="subnav">${nbaPropTabs.map(r=>`<a href="${href(r.path)}" class="${S.route.path===r.path?'on':''}" ${S.route.path===r.path?'aria-current="page"':''}>${esc(r.title)}</a>`).join('')}</div>`;
const hitCell=(l,key,line)=>{
  if(line==null)return cell('—','none');
  const hits=l.filter(r=>r[key]>line).length,val=div(hits,l.length);return cell(val==null?'—':pct(val)+'<br><small>'+hits+' of '+l.length+'</small>',heat(val,.5,.1));
};
function propTable(){
  const a=S.route.title,all=a==='All Props',ast=a==='Assist Spots';
  const markets=all?Object.keys(nbaKeys).filter(k=>S.f.markets?.includes(k)??true):[ast?'Assists':a];
  const priced=S.f.pricing==='With A Line', expanded=S.f.filters;
  const data=filtered().filter(p=>p.min>=12);
  const filters=S.f.propBounds||{};
  const metrics={Line:r=>r.price?.line,Average:r=>r.avg,Minutes:r=>r.p.min,
    'Game Total':r=>gameNumber(gamesFor(r.p.team)?.odds?.total),
    'Opponent Allows':r=>{
      const game=gamesFor(r.p.team),opp=game?(game.a===r.p.team?game.h:game.a):null;
      return mean(defenseLogs(r.m,r.p.pos,nbaKeys[r.m],false).samples.get(opp)||[]);
    }};
  const bound=(v,limit,compare)=>limit==null||limit===''||(v!=null&&compare(Number(v),Number(limit)));
  const list=data.flatMap(p=>markets.map(m=>({p,m,price:propOdds(p,m),avg:mean(p.logs,r=>r[nbaKeys[m]])})))
    .filter(r=>(!priced||r.price?.line!=null)&&Object.entries(filters).every(([name,range])=>{
      if(!Object.hasOwn(metrics,name)||!range||(!range.min&&!range.max))return true;
      const v=metrics[name](r);
      return bound(v,range.min,(x,y)=>x>=y)&&bound(v,range.max,(x,y)=>x<=y);
    }));
  const bounds=Object.keys(metrics).map(name=>`<fieldset class="prop-range"><legend>${esc(name)}</legend>${
    ['min','max'].map(key=>`<label>${key==='min'?'Min':'Max'} <input type="number" step="any" data-nba-prop-bound="${esc(name+'|'+key)}" value="${esc(filters[name]?.[key]??'')}"></label>`).join('')
  }</fieldset>`).join('');
  const screens=local('nba-prop-screens',[]);
  const savedScreens=tools(`<label class="field">Screen name <input type="text" id="nba-prop-screen" maxlength="40"></label>`+
    btn('Save This Screen','nbaPropSave','','outline')+
    screens.map(screen=>btn(esc(screen.name),'nbaPropLoad',screen.name)).join(''));
  list.sort((a,b)=>b.avg-a.avg);
  const savedPlays=local('plays',[]);
  const rows=list.map(({p,m,price,avg})=>{
    const k=nbaKeys[m],l=p.logs,g=gamesFor(p.team),opp=g?(g.a===p.team?g.h:g.a):null,line=price?.line;
    const play=basePlay(p,m,g,{line,side:'Over',odds:price?.over,average:avg});
    const over=price?.over!=null?market(price.over,play):market('—',play), under=price?.under!=null?market(price.under,{...play,side:'Under',odds:price.under}):'—';
    const saved=savedPlays.filter(x=>x.sport==='nba'&&x.date===S.day&&x.id===p.id&&x.market===m&&String(x.game)===String(g?.id)&&line!=null&&x.line!=null&&Number.isFinite(Number(x.line))&&Number(x.line)!==Number(line));
    const alt=side=>saved.some(x=>(x.side||'Over')===side)?' '+badge('✓ Alt','g'):'';
    const lean=leanNote(p.id,m), who=person(p), b=[all||!lean?who:{...who,html:who.html+lean},...(all?[badge(m)+lean]:[]),line??'—',over+alt('Over'),under+alt('Under'),cell(round(avg),heat(avg,line??(m==='Points'?12:2),m==='Points'?4:1))];
    const fc=ast?[]:fairCells(fairFor(p,m,price));
    if(ast){
      const data=assistData(p,opp),[targets,types,lineup]=data.signals;
      const research=btn('Research','assistResearch',p.id,'outline')+(line==null?'':legEvidenceButton({player:p.id,stat:m,side:'Over',line}));
      const read=readCell(data.read);
      read.html+= ' '+research;
      return [...b,round(div(avg,p.min)*36),hitCell(l.slice(-5),k,line),hitCell(l,k,line),
        readCell(data.targetDelta==null?'Small sample':pullLabel(targets),data.targetDelta==null?'':signed(data.targetDelta)+' assisted makes vs baseline'),
        readCell(data.mixEdge==null?'Small sample':pullLabel(types)),
        readCell(data.lineupDelta==null?'—':pullLabel(lineup)),read,
        data.chances==null?'—':signed(data.chances*100)+'%',pct(data.volume)];
    }
    const vs=defenseLogs(m,p.pos,k,false).samples.get(opp)||[];
    const trend=mean(l.slice(-5),x=>x[k]);
    const reads=[trend,mean(l.slice(-10),r=>r[k]),avg,mean(l.filter(x=>x[4]==='home'),r=>r[k]),mean(l.filter(x=>x[4]==='away'),r=>r[k]),mean(vs)];
    const last=l.at(-1)?.[k],gap=last==null||avg==null?null:last-avg;
    const lastGame=cell(last==null?'—':last+' <small>'+signed(gap)+'</small>',gap==null?'':heat(gap,0,Math.max(1,avg*.2)),'Last game vs season average');
    return [...b,...fc,...(!all?[round(m==='Threes'?mean(l,r=>r[11]):p.min),round(m==='Points'?mean(l,r=>r[10]):m==='Threes'?mean(l,r=>r[11]):p.min)]:[]),lastGame,
      hitCell(l.slice(-5),k,line),hitCell(l.slice(-10),k,line),hitCell(l,k,line),hitCell(l.filter(x=>x[4]==='home'),k,line),hitCell(l.filter(x=>x[4]==='away'),k,line),
      round(mean(vs)),type(p.id),opp?team(opp):'—',line==null?'—':reads.filter(x=>x!=null&&x>line).length,line==null?'—':reads.filter(x=>x!=null&&x<line).length,opp?round(teamStat(opp).game.pace):'—',esc(g?.odds?.details||'—'),g?.odds?.total??'—',line==null?'—':legEvidenceButton({player:p.id,stat:m,side:'Over',line}),cell(esc(namedAbsences(p).map(x=>x.name).join(' · ')||'—'))];
  });
  const columns=ast?['Player','Line','Over','Under','AVG','AST/36','L5','Season','Targets','Types','Lineup','Read','Chances','Volume']:['Player',...(all?['Stat']:[]),'Line','Over','Under','AVG','Model','Fair O / U','Market Over','Expected return',...(!all?[a==='Threes'?'3PA':'MIN','Volume']:[]),'Last Game','L5','L10','Season','Home','Away','Opp Allows','Type','Matchup','O','U','Pace','Spread','Total','Evidence','Teammates on the report'];
  // The table comes first: filters sit in one panel (a sheet on phones) and the reading notes follow the table.
  const changed=[S.f.position&&!/^all/i.test(S.f.position),S.f.search,S.f.gameFilter&&S.f.gameFilter!=='All games',S.f.markets&&S.f.markets.length<Object.keys(nbaKeys).length&&all,...Object.values(filters).map(r=>r?.min||r?.max)].filter(Boolean).length;
  const how=info('Click a player to open the game log. K marks a public Kalshi quote. DraftKings main lines fill markets without recent exchange quotes. Guard and forward sub-positions are inferred from box scores when the feed only lists G or F.');
  return navProps()+slate({date:true})+
    `<section class="panel slate" data-sheet="${changed}">`+tools(toggles(['With A Line','Every Player'],'pricing')+(!S.f.allGames?btn('All games','flip','allGames'):'')+btn(expanded?'Fewer filters':'More filters','flip','filters','outline sheet-hide')+(all?Object.keys(nbaKeys).map(k=>btn(k,'marketFilter',k,S.f.markets?.includes(k)??true?'on':'')).join(''):'')+`<span class="tiny">${list.length} ${priced?'priced markets':'player and market rows'}${!S.odds.length?' · No player price feed connected. Season averages are available under Every Player.':''}</span>`+how,'tight')+
      `<div class="sheet-more"${expanded?' data-open':''}>`+(tools(select('Position','position',positions)+search()+select('Game','gameFilter',['All games',...S.games.map(g=>[g.id,g.a+' @ '+g.h])]))+tools(bounds)+savedScreens)+'</div></section>'+
    table(columns,rows,{cls:'wide',wrap:'box',sort:'nba-props',limit:50,cards:ast?'TSwwmxmmxxxmx':all?'TsSwwmmxxmmxx':'TSwwmmxxmxxmxx',empty:priced?'No prices match these filters. Choose Every Player to see the public game logs.':'No players match these filters.',
      groups:ast?[group('',6),group('Hit Rate – Over Tonight’s Line',2),group('Reads',4),group('Tonight’s Game',2)]:[group('',all?6:5),group('Fair Price',4),group('',all?1:3),group('Hit Rate – Over Tonight’s Line',5),group('Reads',5),group('Tonight’s Game',5)]})+
    (ast?'':fairNote())+
    `<p class="callout">The angle with the best early results is <a href="${href('up/book-lag.html')}">Book Lag</a>, lines a book prices below Kalshi, and it is still being tested.</p>`;
}
const cardCats=['All','Points','Threes','Paint & Mid-Range','Rebounds','Turnovers','Free Throws','Pace & Total'];
const features=[['Points','Scoring','ppg'],['Threes','Three-Point Volume','threes'],['Paint & Mid-Range','Paint Scoring','paint'],['Rebounds','Glass','oreb'],['Turnovers','Ball Security','tov'],['Free Throws','Free Throw Rate','ftr'],['Pace & Total','Pace','pace']];
function standouts(){
  const w=S.f.window||'Season',all=teams().map(t=>teamStat(t,w)),cards=[];
  for(const g of S.games)for(const t of [g.a,g.h]){
    const o=t===g.a?g.h:g.a,x=teamStat(t,w),y=teamStat(o,w);
    for(const [cat,n,k] of features){
      const p=k==='pace'?'game':'o',q=k==='pace'?'game':'d';
      const rr=ranks(all,a=>a[p][k],lowIsBetter(p,k)).get(t),dd=ranks(all,a=>a[q][k],lowIsBetter(q,k)).get(o);
      if(rr==null||dd==null)continue;
      const strength=dd-rr;
      if(Math.abs(strength)<8)continue;
      cards.push({cat,g,t,o,strength,n,rr,dd,val:x[p][k],opp:y[q][k],k});
    }
  }
  const v=S.f.cat||'All',list=cards.filter(r=>v==='All'||v===r.cat).sort((a,b)=>Math.abs(b.strength)-Math.abs(a.strength));
  const teamMark=t=>`<span class="standout-team"><span class="standout-logo" aria-hidden="true">${logo(t)}</span> <span>${esc(t)}</span></span>`;
  const matchupMark=g=>`<span class="standout-matchup">${teamMark(g.a)} <span class="muted">@</span> ${teamMark(g.h)}</span>`;
  const render=r=>card(teamMark(r.t)+' <span class="standout-feature">'+esc(r.n)+'</span>',
    `<p class="tiny standout-context">${matchupMark(r.g)} <span class="standout-category">${esc(r.cat)}</span></p>`+
    grid(2,[metric(r.t+' Offense',display(r.k,r.val),ordinal(r.rr)),metric(r.o+' Defense',display(r.k,r.opp),ordinal(r.dd))],'standout-metrics'),
    'standout-card '+(r.strength>0?'good':'bad'));
  const board=rows=>grid(3,rows.map(render),'standout-grid');
  return `<h1>Slate Standouts ${info('Teams stand out when a strength meets a vulnerable opponent, or the reverse.')}</h1>`+slate({navOnly:true})+
    tools(cardCats.map(k=>toggle(k+(k==='All'?'':' '+cards.filter(r=>r.cat===k).length),'cat',k)).join('')+toggles(['Season','Last 10'],'window')+btn(S.f.sortGame?'Sort By Strength':'Sort By Game','flip','sortGame'))+
    tools(badge('▲ '+list.filter(x=>x.strength>0).length+' Standouts','g')+badge('▼ '+list.filter(x=>x.strength<0).length+' Tough Spots','r')+badge(S.games.length+' Games'))+
    (S.f.sortGame?S.games.map(g=>box(matchupMark(g),board(list.filter(x=>x.g===g)))).join(''):
    box('▲ Biggest Standouts Tonight',board(list.filter(x=>x.strength>0).slice(0,18)))+box('▼ Tough Spots Tonight',board(list.filter(x=>x.strength<0).slice(0,18))));
}
// Attempts and makes in every zone, counted once per shot list. The page asks for each zone of each player and team.
const zoneCounts=new WeakMap();
function shotZoneReport(list,zone){
  let counts=zoneCounts.get(list);
  if(counts?.size!==list.length){
    counts={size:list.length,zones:new Map()};
    for(const shot of list){
      const key=distanceZone(shot),c=counts.zones.get(key)||{n:0,fg:0};
      c.n++;if(shot[7])c.fg++;
      counts.zones.set(key,c);
    }
    zoneCounts.set(list,counts);
  }
  const {n,fg}=counts.zones.get(zone)||{n:0,fg:0};
  return {n,fg,p:div(fg,n),s:div(n,list.length)};
}
// The teammates on tonight's report who play the most, not the first two ESPN lists.
function namedAbsences(p){
  const memo=reset();memo.minutesByName??=new Map(players().map(x=>[nbaName(x.name),x.min||0]));
  const list=nbaInjuryReport(p.team).filter(x=>nbaName(x.name)!==nbaName(p.name)).map(x=>({...x,min:memo.minutesByName.get(nbaName(x.name))||0})).sort((a,b)=>b.min-a.min);
  const said=list.slice(0,2).map(x=>({name:x.name+' ('+(courtOut(x.status)?'out':x.status.toLowerCase())+')'}));
  return list.length>2?[...said,{name:'+'+(list.length-2)+' more'}]:said;
}
// Players ruled out are left out, and a zone mix needs about 50 shots to mean much.
function zoneTargets(){
  const source=shots(),m=S.f.zoneMarket||'Points',mv=S.f.zoneView||'Best & Worst Spots', minimum=+(S.f.minimum??=50);
  const absent=new Set(S.day===dateKey()?teams().flatMap(t=>nbaInjuryReport(t).filter(x=>courtOut(x.status)).map(x=>nbaName(x.name))):[]);
  let rows=scheduled().filter(p=>!absent.has(nbaName(p.name))&&source.players[p.id]?.length>=minimum&&source.players[p.id]?.length>0).map(p=>{
    const g=gamesFor(p.team),opp=g.a===p.team?g.h:g.a,own=source.players[p.id],op=source.def[opp]||[];
    const z=zones.filter(z=>m==='Points'||z.includes('3')).map(z=>[z,shotZoneReport(own,z),shotZoneReport(op,z),shotZoneReport(source.all,z)]);
    const v=total(z,([,p,d,b])=>(p.s||0)*((d.p??b.p??0)-(b.p||0)));
    const sh=total(z,([,p,d,b])=>(p.s||0)*((d.s??b.s??0)-(b.s||0)));
    const top=[...z].sort((a,b)=>(b[1].s||0)-(a[1].s||0)).slice(0,2).map(([z,p])=>z+' '+pct(p.s)).join(' · ');
    return {p,g,opp,v,sh,top,o:propOdds(p,m),n:own.length};
  });
  if(mv==='Matchup View'&&S.game)rows=rows.filter(x=>x.g===S.game);
  const render=(list,side)=>table(['Player','VS','Type','Score','Shots','Makes','Line','Odds','Why','Sample'],list.slice(0,S.f.more?100:10).map(r=>[person(r.p),team(r.opp),type(r.p.id),cell(signed((r.v+r.sh)*100)+'%',heat(r.v+r.sh,0,.025)),signed(r.sh*100)+'%',signed(r.v*100)+'%',r.o?.line??'—',esc((side?r.o?.over:r.o?.under)||'—'),esc(r.top),r.n]),{sort:side?'zones-over':'zones-under',wrap:'box'});
  return `<h1>Zone Matchup Targets ${info('Shot frequency and opponent field-goal percentage by zone, compared with the league.')}</h1>`+
    tools(toggles(['Best & Worst Spots','Matchup View'],'zoneView')+toggles(['Points','Threes'],'zoneMarket')+btn('YTD Model Performance','performance','NBA')+select('His Shots','minimum',[[0,'Any'],[20,'20+'],[50,'50+'],[100,'100+']]))+slate(mv==='Matchup View'?{}:{navOnly:true})+
    '<p class="subtle">Green indicates a favorable zone mix. Red indicates the opponent has defended those shots well.</p>'+
    box('Best Spots · Overs',render([...rows].sort((a,b)=>b.v+b.sh-a.v-a.sh),true))+box('Tough Spots · Unders',render([...rows].sort((a,b)=>a.v+a.sh-b.v-b.sh),false))+tools(btn(S.f.more?'Show less':'Show All','flip','more'));
}
function typeDefenseTable(){
  const metricName=S.f.typeDefense||'Points';
  const byTeam=teams().map(t=>({t,games:played(source().tg?.[t]||[]).length,shots:(shots().def[t]||[]).filter(eligibleShot)}));
  function stats(list,games){
    const made=list.filter(s=>s[7]);
    return {
      n:list.length,
      value:metricName==='FG%' ? div(made.length,list.length) :
        div(metricName==='Shots' ? list.length : metricName==='Threes Made' ? made.filter(s=>s[6]===3).length : total(made,s=>s[6]),games),
    };
  }
  const allGames=total(byTeam,x=>x.games);
  const columns=letters.map(letter=>{
    const samples=byTeam.map(({t,games,shots})=>({t,games,shots:shots.filter(s=>type(s[0])===letter)}));
    const values=samples.map(({t,games,shots})=>[t,stats(shots,games)]);
    const rank=allowedRanks(values.map(([t,x])=>[t,x.n>=30?x.value:null]));
    return {league:stats(samples.flatMap(x=>x.shots),allGames).value,values:new Map(values),rank};
  });
  const format=value=>metricName==='FG%'?pct(value,1):round(value);
  return tools(toggles(['Points','Threes Made','Shots','FG%'],'typeDefense'))+
    box('League Average',table(letters,[columns.map(x=>format(x.league))]))+
    table(['Team',...letters],byTeam.map(({t})=>[team(t),...columns.map(({values,rank})=>{
      const x=values.get(t),r=rank.get(t);
      return cell(format(x.value),r?heat(r.rank,(r.total+1)/2,r.total/6,true):'subtle',
        x.n+' shots'+(r?' · '+r.rank+' of '+r.total:' · Small sample'));
    })]),{sort:'types-def',wrap:'box'})+
    '<p class="tiny">Rank 1 allows the least. A minimum of 30 shots is required to rank. Points are from made field goals.</p>';
}

function typeTonight(list){
  const entries=list.filter(p=>S.games.some(g=>[g.a,g.h].includes(p.team))&&(!S.game||S.f.allGames||[S.game.a,S.game.h].includes(p.team)));
  return slate({date:true})+table(['Player','Team','Type','Vs','Line','Avg','+/− Avg','Beat Avg','Line','Avg','+/− Avg','Beat Avg'],
    entries.sort((a,b)=>mean(b.logs,x=>x[6])-mean(a.logs,x=>x[6])).map(p=>{
      const game=gamesFor(p.team),opp=game.a===p.team?game.h:game.a;
      return [person(p),team(p.team),badge(typeLabel(p.id)),team(opp),...['Points','Threes'].flatMap(stat=>{
        const k=nbaKeys[stat], values=defenseLogs(stat,type(p.id),k,true).deltas.get(opp)||[];
        const delta=mean(values),above=values.filter(x=>x>0).length;
        return [propOdds(p,stat)?.line??'—',round(mean(p.logs,r=>r[k])),
          cell(signed(delta),values.length>=5?heat(delta,0,stat==='Points'?1:.3):'subtle',values.length+' games'),
          values.length?above+' of '+values.length:'—'];
      })];
    }),{groups:[group('',4),group('His Points',2),group('Defense vs His Type',2),group('His Threes',2),group('Defense vs His Type',2)],
      sort:'types-tonight',wrap:'box'});
}

function typePage(){
  const view=S.f.view==='The 11 Types'?'The 12 Types':S.f.view||'The 12 Types';
  const sh=shots(),list=players().filter(p=>type(p.id)!=='—');
  const mixCells=mix=>mix.map((value,i)=>cell(value==null?'—':i?round(value,0)+'%':round(value),
    heat(value,i?20:13,i?15:5)));
  const byShots=(a,b)=>sh.players[b.id].length-sh.players[a.id].length;
  let body;
  if(view==='Defense vs Type'){
    body=typeDefenseTable();
  }else if(view==='Tonight'){
    body=typeTonight(list);
  }else if(view==='Every Player'){
    const filter=S.f.typeFilter;
    body=tools(search()+select('Type','typeFilter',['All',...letters]))+
      table(['Player','Type','Shots',...shotMixLabels],list
        .filter(p=>(!filter||filter==='All'||type(p.id)===filter)&&(!S.f.search||p.name.toLowerCase().includes(S.f.search.toLowerCase())))
        .sort(byShots).map(p=>[person(p),badge(typeLabel(p.id)),sh.players[p.id].filter(eligibleShot).length,...mixCells(profile(p.id).mix)]),
      {sort:'types-players',wrap:'box',groups:[group('',3),group('Where',2),group('Jumpers',3),group('Inside',5),group('',1)]});
  }else{
    body=table(['Type','Players',...shotMixLabels,'Most Shots in the Type'],letters.map(letter=>{
      const groupPlayers=list.filter(p=>type(p.id)===letter).sort(byShots);
      const groupShots=groupPlayers.flatMap(p=>sh.players[p.id].filter(eligibleShot));
      return [btn(letter,'typeOpen',letter,'outline'),groupPlayers.length,...mixCells(shotMix(groupShots)),esc(groupPlayers.slice(0,6).map(p=>p.name).join(', '))];
    }),{sort:'types-index',wrap:'box',groups:[group('',2),group('Where',2),group('Jumpers',3),group('Inside',5),group('',2)]});
  }
  return `<h1>Player Types ${info('Profiles use at least '+minimumTypeShots+' attempts before the selected date. A second letter marks a close fit. The profiles are fixed and assignments use prior games only.')}</h1>`+
    tools(toggles(['Tonight','The 12 Types','Every Player','Defense vs Type'],'view'))+body;
}

function nbaInjuryReport(team){
  const report=S.injuries?.[teamName(team)];
  return Array.isArray(report)?report.filter(row=>row&&typeof row.name==='string'):[];
}
const gameNumber=value=>value==null||value===''||!Number.isFinite(Number(value))?null:Number(value);
function defenseLogs(stat,profile,key,byType){
  const memo=reset();
  memo.parlayDefense??=new Map();
  const tag=[stat,profile,byType].join('/');
  if(memo.parlayDefense.has(tag))return memo.parlayDefense.get(tag);
  const byOpponent=new Map();
  const samples=new Map();
  for(const player of players()){
    if((byType?type(player.id):player.pos)!==profile)continue;
    const usable=player.logs.filter(log=>Number.isFinite(log[key])&&log[5]>0);
    if(byType&&usable.length<2)continue;
    const sum=total(usable,r=>r[key]);
    for(const log of usable){
      const games=byOpponent.get(log[3])||new Map();
      const values=games.get(log[0])||[];
      values.push(byType?log[key]-(sum-log[key])/(usable.length-1):log[key]);
      games.set(log[0],values);byOpponent.set(log[3],games);
      const sample=samples.get(log[3])||[];
      sample.push(log[key]);samples.set(log[3],sample);
    }
  }
  const deltas=new Map([...byOpponent].map(([opponent,games])=>[opponent,[...games.values()].map(values=>byType?mean(values):total(values))]));
  const rank=allowedRanks([...deltas].map(([opponent,values])=>[opponent,!byType||values.length>=3?mean(values):null]));
  const result={deltas,rank,samples};
  memo.parlayDefense.set(tag,result);
  return result;
}


function rotationFor(code,roster,report){
  const entries=roster.map(p=>({id:p.id,name:p.name,games:p.logs.map(r=>({id:r[0],date:r[1],team:r[2],minutes:r[5]}))}));
  return rotationTeammates(code,entries,report??(Array.isArray(S.injuries?.[teamName(code)])?nbaInjuryReport(code):null),
    played(source().tg?.[code]||[]).slice(-3).map(game=>game[0]));
}

function roleData(){
  const m=reset();
  if(m.role?.games===S.games&&m.role?.injuries===S.injuries){
    const checked=S.f.nbaRoleInjuryChecked;
    return {...m.role,checked:checked?formatQuoteTime(checked):null};
  }
  const historical=S.day<dateKey(), rows=[];
  const cards=S.games.map(game=>({game,sides:[game.a,game.h].map(code=>{
    const roster=players().filter(p=>p.team===code);
    const report=historical?[]:nbaInjuryReport(code);
    const line=projectedStarters(code,report,[]).starters;
    const out=historical?[]:rotationFor(code,roster,report).filter(p=>p.current==='listed out');
    const roleRows=roster.map(p=>{
      const logs=currentStint(p.logs,code,S.day);
      const teammates=out.filter(x=>x.id!==p.id);
      const starter=line.find(x=>x.p.id===p.id);
      const status=report.find(row=>nbaName(row.name)===nbaName(p.name))?.status;
      const role=fbOutNow(status)?'out':starter?(starter.lastStarted?'starter':'new starter'):'other';
      const absences=teammates.map(x=>({...sharedAvailability(logs,[x]),name:x.name}));
      return {p,role,status,logs,absences,without:sharedAvailability(logs,teammates)};
    });
    rows.push(...roleRows);
    return {code,starters:line,report:report.map(entry=>{
      const key=nbaName(entry.name);
      const beneficiaries=roleRows.flatMap(r=>{
        const split=r.absences.find(x=>nbaName(x.name)===key);
        const playerOut=report.some(i=>nbaName(i.name)===nbaName(r.p.name)&&fbOutNow(i.status));
        if(playerOut||!split||Math.min(split.together.length,split.without.length)<3)return [];
        const minutes=mean(split.without,x=>x[5])-mean(split.together,x=>x[5]);
        return minutes>=1?[{name:r.p.name,minutes,n:split.without.length}]:[];
      }).sort((a,b)=>b.minutes-a.minutes).slice(0,3);
      return {...entry,player:roster.find(p=>nbaName(p.name)===key),beneficiaries};
    })};
  })}));
  m.role={cards,players:rows,historical,games:S.games,injuries:S.injuries};
  return roleData();
}

const roleStats=(logs,index)=>round(mean(logs.map(r=>r[index]).filter(Number.isFinite)));
function playerRolePanel({p,logs,absences,without}){
  const trend=roleTrend(logs,Number(S.f.nbaRoleWindow)||5);
  const stats=[['Minutes','minutes'],['Field goal attempts','fga'],['Three-point attempts','three'],['Free throw attempts','fta'],
    ['Points','points'],['Assists','assists'],['Rebounds','rebounds'],['Field goal percentage','fg']];
  const data=table(['Stat','Recent · '+trend.recent.n+' games','Earlier · '+trend.prior.n+' games'],
    stats.map(([label,key])=>[label,...[trend.recent,trend.prior].map(row=>key==='fg'?pct(row[key],1):round(row[key]))]),{cls:'compact',wrap:'box'});
  const splits=absences.length?table(['Teammates','Games with / out','MIN with / out','FGA with / out','AST with / out','REB with / out'],
    [...absences,...(absences.length>1&&without?[{...without,name:'All listed out together'}]:[])].map(
      ({name,together,without})=>[esc(name),together.length+' / '+without.length,
        ...[5,10,8,9].map(index=>roleStats(together,index)+' / '+roleStats(without,index))]),{cls:'compact',wrap:'box'}):'';
  return '<p class="subtle">'+esc(p.team)+' team stint · '+trend.recent.starts+' recent starts, '+trend.prior.starts+' earlier starts.</p>'+
    data+(splits?box('Teammate Availability',splits,'Comparisons begin at the latest first appearance among the selected teammates. The same games can appear in more than one row.'):'');
}

// Same-Game Pricer ladders, rebuilt only when the price board or slate changes.
function sgpDesk(){
  const memo=reset(), board=S.f.nbaPriceBoard;
  if(memo.sgp?.board===board&&memo.sgp?.games===S.games)return memo.sgp.desk;
  const desk=pageCode['nba-sgp'].priceDesk(board,S.games,scheduled());
  memo.sgp={board,games:S.games,desk};
  return desk;
}
export function parlayData(quotes=S.odds){
  const memo=reset(), cacheKey=quotes===S.odds?'parlayData':quotes===S.f?.nbaPriceBoard?.builderQuotes?'builderData':
    quotes===S.f?.nbaJackpotQuotes?'jackpotData':null;
  const previous=cacheKey&&memo[cacheKey];
  const exchange=S.f?.nbaPriceBoard?.comparisonQuotes;
  if(previous&&previous.games===S.games&&previous.odds===quotes&&previous.injuries===S.injuries&&previous.exchange===exchange)return previous;
  const byPlayer=new Map();
  for(const quote of Array.isArray(quotes)?quotes:[]){
    if(!quote||(quote.id==null&&!quote.player))continue;
    const key=quote.id==null?'name:'+nbaName(quote.player):'id:'+quote.id, list=byPlayer.get(key)||[];
    list.push(quote);byPlayer.set(key,list);
  }
  const kalshi=[...(exchange||[]),...(S.f?.nbaPriceBoard?.exchangeAlternates||[])].filter(q=>q?.provider==='Kalshi');
  const roster=scheduled();
  const byTeam=new Map();
  for(const p of roster){
    const list=byTeam.get(p.team)||[];
    list.push(p);byTeam.set(p.team,list);
  }
  const logGame=r=>({id:r[0],date:r[1],team:r[2],minutes:r[5]});
  const rotations=new Map([...byTeam].map(([teamCode,players])=>[teamCode,rotationFor(teamCode,players)]));
  const roleTrends=new Map(roster.map(p=>[p.id,roleTrend(currentStint(p.logs,p.team,S.day))]));
  const rows=roster.flatMap(player=>{
    const game=gamesFor(player.team), opp=game.a===player.team?game.h:game.a;
    const spread=gameNumber(game.odds?.spread)??gameNumber(game.odds?.details?.match(/([+-]\d+(?:\.\d+)?)\s*$/)?.[1]);
    const report=nbaInjuryReport(player.team);
    const status=report.find(x=>nbaName(x.name)===nbaName(player.name))?.status;
    const isOut=x=>/^(out|injured reserve|suspension|suspended)$/i.test(x||'');
    return markets.flatMap(stat=>{
      const matches=propQuotes(player,stat,[...byPlayer.get('id:'+player.id)||[],...byPlayer.get('name:'+nbaName(player.name))||[]])
        .filter(quote=>quote.game==null||String(quote.game)===String(game.id));
      if(!matches.length)return [];
      const kalshiQuotes=kalshi.length?propQuotes(player,stat,kalshi):[];
      const key=nbaKeys[stat], logs=player.logs.filter(r=>r[5]>0&&Number.isFinite(r[key]));
      const season=logs.map(r=>r[key]), home=logs.filter(r=>r[4]==='home').map(r=>r[key]),
        away=logs.filter(r=>r[4]==='away').map(r=>r[key]);
      const last5=season.slice(-5), last10=season.slice(-10), avg=mean(season);
      const pType=type(player.id), needsType=stat==='Points'||stat==='Threes';
      const defense=defenseLogs(stat,needsType?pType:player.pos,key,needsType);
      const vs=defenseLogs(stat,player.pos,key,false);
      const assistContext=stat==='Assists'?assistData(player,opp):null;
      const lineup=teammateSplits(player.id,player.team,logs.map(r=>({...logGame(r),value:r[key]})),rotations.get(player.team));
      // Match the prop board's read inputs, including the position average per player appearance.
      const gameLog=logs.map(r=>({date:r[1]}));
      const daysOff=logs.length>=5?Math.round((Date.parse(S.day)-Date.parse(logs.at(-1)[1]))/864e5):null;
      return matches.map(quote=>({date:S.day,player,game,opp,stat,quote,kalshiOver:kalshiOver(kalshiQuotes,quote.line),spread:spread==null?null:Math.abs(spread),
        total:gameNumber(game.odds?.total),avg,gameLog,daysOff,form:{season,last5,last10,home,away,venue:game.h===player.team?home:away},
        reads:[mean(last5),mean(last10),avg,mean(home),mean(away),mean(vs.samples.get(opp)||[])].filter(x=>x!=null),
        assistResearch:assistContext,
        type:pType,typeDeltas:needsType&&pType!=='—'?defense.deltas.get(opp)||[]:[],typeRank:needsType?defense.rank.get(opp):null,posRank:vs.rank.get(opp),
        pace:mean([teamStat(player.team).game.pace,teamStat(opp).game.pace].filter(x=>x!=null)),
        threeRate:teamStat(player.team).o.tpr,out:isOut(status),uncertain:/day.to.day|questionable|doubtful|^dtd$/i.test(status||'')?status:null,
        // ESPN leaves out a team with nobody hurt, so a missing team in a loaded report means no injuries.
        injuryReport:Array.isArray(S.injuries?.[teamName(player.team)])||Object.keys(S.injuries||{}).length>=10,
        lineup,roleTrend:roleTrends.get(player.id),absences:lineup.filter(x=>x.current==='listed out').map(({name,withoutTeammate})=>({
          name,n:withoutTeammate.length,delta:withoutTeammate.length>=3?mean(withoutTeammate)-avg:null
        }))}));
    });
  });
  const data={rows,roster,games:S.games,odds:quotes,injuries:S.injuries,exchange};
  if(cacheKey)memo[cacheKey]=data;
  return data;
}
function courtSvg(data,label){
  const dots=data.filter(r=>r[3]!=null&&r[4]!=null).slice(-1600).map(r=>{
    const x=190+(r[4]||0)*7.15,y=324-(47-Math.abs(r[3]))*6.9;
    return `<circle cx="${Math.min(372,Math.max(8,x))}" cy="${Math.min(330,Math.max(9,y))}" r="3" fill="${r[7]?'#35db89':'#f37682'}" opacity=".62"/>`;
  }).join('');
  return `<svg role="img" aria-label="${esc(label)}" class="chart-svg" viewBox="0 0 380 345"><g fill="none" stroke="#607393" stroke-width="1.4"><path d="M11 13 H369 V331 H11 Z M11 13 A53 53 0 0 0 117 13 M137 331 V198 H243 V331 M150 331 V198 H230 V331 M137 198 A53 53 0 0 1 243 198 M32 331 V243 A170 170 0 0 1 348 243 V331 M158 302 H222"/><circle cx="190" cy="287" r="7"/><path d="M160 289 A30 30 0 0 1 220 289"/></g>${dots}</svg>`;
}
function shotCharts(){
  const g=S.game, t=S.f.offense||g?.a||teams()[0],o=S.f.defense||g?.h||teams().find(x=>x!==t);
  const sh=shots(), roster=players().filter(p=>p.team===t).sort((a,b)=>(sh.players[b.id]?.length||0)-(sh.players[a.id]?.length||0)),p=roster.find(p=>p.id===S.f.player)||roster[0];
  const ps=p?sh.players[p.id]||[]:[],ds=sh.def[o]||[];
  const head=tools(S.games.flatMap(g=>[[g.a,g.h],[g.h,g.a]].map(([a,b])=>btn(logo(a)+' '+a,'shotMatch',a+':'+b,t===a?'on':''))).join(''))+
    tools(roster.slice(0,18).map(x=>btn(esc(x.name),'set','player:'+x.id,p?.id===x.id?'on':'')).join(''));
  const sec=tools(select('Offense','offense',teams().map(x=>[x,teamName(x)]))+select('Player','player',roster.map(x=>[x.id,x.name+' ('+(sh.players[x.id]?.length||0)+')']))+'<span class="subtle">vs</span>'+select('Defense','defense',teams().map(x=>[x,teamName(x)])));
  return slate()+head+box('Shot Charts',sec+grid(2,[card(esc(p?.name||'Offense'),courtSvg(ps,'Player shot chart')),card(esc(teamName(o))+' Defense',courtSvg(ds,'Opponent shot chart'))],'courtgrid')+
    '<p class="tiny">Green = made; red = missed. Free throws are excluded.</p>','Shot coordinates and outcomes come from hoopR play-by-play.')+box('Zone By Zone',
      table(['Zone','FG','FG%','vs LG','Share','FG','FG%','vs LG','Share','FG%','Share','Call'],zones.map(k=>{
        const a=shotZoneReport(ps,k),b=shotZoneReport(ds,k),c=shotZoneReport(sh.all,k);
        return [esc(k),a.fg+'/'+a.n,cell(pct(a.p),heat(a.p,c.p,.06)),a.p!=null&&c.p!=null?signed((a.p-c.p)*100)+'%':'—',pct(a.s),b.fg+'/'+b.n,cell(pct(b.p),heat(b.p,c.p,.06,true)),b.p!=null&&c.p!=null?signed((b.p-c.p)*100)+'%':'—',pct(b.s),pct(c.p),pct(c.s),a.n&&b.p>c.p?'Favorable':'—'];
      }),{groups:[group('',1),group(esc(p?.name||'Offense'),4),group(o+' Defense Allows',4),group('League',2),group('',1)],sort:'shot-zones',wrap:'box'}));
}
// ---- First basket: the whole-slate board (first-basket.mjs holds the model). ----
const fbOutNow=x=>/^(out|injured reserve|suspension|suspended)$/i.test(x||'');
const fbPrices=()=>local('fb-prices:'+S.day,{});
const fbScratched=()=>local('fb-out:'+S.day,[]);
// Prices the books have up now, read once when the board opens and again every two minutes.
let fbNow={day:null,at:0,by:new Map()};
export async function fbLivePrices(){
  if(Date.now()-fbNow.at<120000&&fbNow.day===S.day||S.day<dateKey())return false;
  const rows=firstBasketBoard().rows, at=Date.now(), day=S.day;fbNow={...fbNow,day,at};
  const found=await pricesFor(rows.map(r=>({sport:'nba',player:r.p.name,market:'First basket',tip:r.game.iso,game:r.game.a+'@'+r.game.h})));
  fbNow={day,at,by:new Map(rows.map((r,i)=>[r.p.id,found[i]]).filter(([,v])=>v))};
  return fbNow.by.size>0;
}
export function fbPrice(id,value){const all=fbPrices();if(String(value).trim())all[id]=String(value).trim();else delete all[id];store('fb-prices:'+S.day,all);}
// Projected starters: who started the team's last game, minus anyone listed out or scratched here, filled by recent starts.
function projectedStarters(t,report,scratched){
  const roster=players().filter(p=>p.team===t);
  const games=(source().tg?.[t]||[]).filter(r=>r[1]<S.day).sort((a,b)=>a[1].localeCompare(b[1]));
  const last=games.at(-1)?.[0], recent=new Set(games.slice(-5).map(r=>r[0]));
  const status=p=>report.find(x=>nbaName(x.name)===nbaName(p.name))?.status;
  const starts=p=>p.logs.filter(r=>r[16]&&recent.has(r[0])).length;
  const ranked=[...roster].sort((a,b)=>Number(b.logs.some(r=>r[0]===last&&r[16]))-Number(a.logs.some(r=>r[0]===last&&r[16]))||starts(b)-starts(a)||b.min-a.min);
  const out=roster.filter(p=>fbOutNow(status(p))||scratched.includes(p.id));
  return {starters:ranked.filter(p=>!out.includes(p)).slice(0,5).map(p=>({p,status:status(p)||null,lastStarted:p.logs.some(r=>r[0]===last&&r[16])})),
    out:out.filter(p=>ranked.indexOf(p)<5).map(p=>({p,status:scratched.includes(p.id)?'Scratched here':status(p)}))};
}
export function firstBasketBoard(){
  const m=reset(), key=JSON.stringify([fbScratched(),S.games.map(g=>g.id)]);
  if(m.fb&&m.fbKey===key&&m.fbInjuries===S.injuries)return m.fb;
  const src=source(), first=src.first||{}, opening=openingTables(first,S.day), shotT=shotTables(src.shots,S.day,src.dates), sh=shots();
  const scratched=fbScratched(), games=[], teamGames=new Map(Object.entries(src.tg||{}).map(([t,rows])=>[t,new Map(rows.map(r=>[r[0],r]))]));
  for(const g of S.games){
    const tf=teamFirst(opening,g.a,g.h), side={};
    for(const t of [g.a,g.h]){
      const opp=t===g.a?g.h:g.a, report=S.injuries[teamName(t)]||[], {starters,out}=projectedStarters(t,report,scratched);
      const startsBy=Object.fromEntries(starters.map(({p})=>[p.id,p.logs.filter(r=>r[16]&&r[2]===t).map(r=>r[0])]));
      const early=earlyShares(first,t,startsBy,S.day);
      const cands=starters.map(({p})=>{
        // A traded player's games are compared with the team he played them for, not only his current one.
        const played=r=>teamGames.get(r[2])?.get(r[0]), l=p.logs.filter(played);
        const att=total(l,r=>r[10]+.44*r[12]), mins=total(l,r=>r[5]), teamAtt=total(l,r=>{const x=played(r);return x[7]+.44*x[10];});
        const usage=mins&&teamAtt?Math.min(.45,att/mins*48*l.length/teamAtt):.2;
        const fta=total(l,r=>r[12]), ftm=total(l,r=>r[6]-2*r[15]-r[7]), ftPct=(ftm+20*.78)/(fta+20);
        const edge=makeEdge(sh.players[p.id]||[],opp,shotT);
        return {id:p.id,share:blendShare(early[p.id]||{},usage),usage,make:shotT.early*edge,edge,
          ftShare:att?.44*fta/att:.15,ftScore:1-(1-ftPct)**2,ftPct,parts:early[p.id]||{}};
      });
      const given=scorerShares(cands,shotT.early);
      side[t]={opp,out,bench:given.bench,starters:starters.map(({p,status,lastStarted},i)=>{
        const c=cands[i], s=given.players[p.id];
        return {p,status,lastStarted,team:t,opp,game:g,teamFirst:tf.first[t],share:s.share,given:s.given,prob:tf.first[t]*s.given,
          usage:c.usage,edge:c.edge,ftShare:c.ftShare,ftPct:c.ftPct,early:c.parts.early,firstShot:c.parts.firstShot,games:c.parts.games||0,
          firstShots:c.parts.firstShots||0,teamFirstCount:c.parts.teamFirst||0,gameFirst:c.parts.gameFirst||0,regression:regression(c.parts),tf};
      })};
      // Rank each starter's early share within his team, for the reasons.
      const order=[...side[t].starters].sort((a,b)=>(b.early??-1)-(a.early??-1));
      for(const r of side[t].starters)r.earlyRank=order.indexOf(r)+1;
    }
    const rows=[g.a,g.h].flatMap(t=>side[t].starters);
    games.push({g,tf,side,rows,sum:rows.reduce((a,r)=>a+r.prob,0),opening});
  }
  m.fb={games,rows:games.flatMap(x=>x.rows),league:opening.league,early:shotT.early};m.fbKey=key;m.fbInjuries=S.injuries;
  return m.fb;
}
// GOING's measured first-basket error by probability band, from the saved boards graded after the games.
let fbErrorMemo={log:null,bands:null};
function fbErrorBands(){
  const log=S.fbLog;
  if(fbErrorMemo.log===log&&fbErrorMemo.bands)return fbErrorMemo.bands;
  const pairs=[...(log?.live||[]),...(log?.backtest||[])].filter(x=>x.actual!=null).flatMap(x=>(x.players||[]).map(p=>[p[3],String(p[0])===String(x.actual)]));
  fbErrorMemo={log,bands:bandErrors(pairs,[[0,.05],[.05,.08],[.08,.11],[.11,.15],[.15,1.01]])};
  return fbErrorMemo.bands;
}
// Every starter's price check, conviction and written reasons, shared by the board, the suggestions and the Why dialog.
function fbAnalysis(){
  const board=firstBasketBoard(), f=S.f, prices=fbPrices(), hold=(+f.fbHold||30)/100, minEdge=(+f.fbMinEdge||0)/100, ratio=+f.fbRatio||1;
  const kalshi=r=>propQuotes(r.p,'First Basket',S.odds)[0]?.over, now=fbNow.day===S.day?fbNow:null;
  // One book per game, so its margin can be taken out: Fanatics or DraftKings, whichever prices more of the starters.
  const bookOf=new Map(board.games.map(x=>{const n=c=>x.rows.filter(r=>now?.by.get(r.p.id)?.[c]!=null).length;return [x.g.id,n('f')||n('d')?n('f')>=n('d')?'f':'d':null];}));
  const filled=r=>{const c=bookOf.get(r.game.id), v=c&&now.by.get(r.p.id)?.[c];return v==null||!v?null:(v>0?'+':'')+v;};
  const priceOf=r=>prices[r.p.id]??filled(r)??kalshi(r)??'', sourceOf=r=>prices[r.p.id]!=null?'Your price':filled(r)!=null?{f:'Fanatics',d:'DraftKings'}[bookOf.get(r.game.id)]:kalshi(r)!=null?'Kalshi':null;
  const fair={};
  for(const x of board.games)Object.assign(fair,fairChances(Object.fromEntries(x.rows.map(r=>[r.p.id,priceOf(r)]).filter(([,v])=>v!=='')),hold).fair);
  const ranked=[...board.rows].sort((a,b)=>b.prob-a.prob);
  const rows=ranked.map((r,i)=>{
    const fc=fair[r.p.id], price=priceOf(r);
    // The edge counts only past the fee, half the spread and GOING's measured error at this chance.
    const test=fc==null?null:edgeTestFromFair(r.prob,fc,price,{kalshi:sourceOf(r)==='Kalshi',error:errorAt(fbErrorBands(),r.prob)});
    const v=fc==null?null:{fair:fc,edge:r.prob-fc,ratio:r.prob/fc,test,play:r.prob-fc>=minEdge&&r.prob>=ratio*fc&&!!test?.clears,price};
    const reasons=[], add=(w,text)=>reasons.push({w,text});
    const t=r.team, o=r.opp, tf=r.tf, [tw,tn]=tf.tipRecord[t], pos=tf.pos[t];
    const tipMine=t===r.game.a?tf.tip:1-tf.tip;
    add(r.teamFirst>=.55?1:r.teamFirst<=.42?-1:0,`${t} scores first ${pct(r.teamFirst,0)}: wins the tip ${pct(tipMine,0)} (${tw} of ${tn} tips, pulled toward 50%), scores on ${pct(pos.pOff,0)} of opening possessions and ${o} allows ${pct(pos.pAllow,0)} (matchup ${pct(pos.p,0)} per possession).`);
    if(r.early!=null)add(r.early>=.27||r.earlyRank===1?1:r.early<.15?-1:0,`Takes ${pct(r.early,0)} of ${t}'s attempts in its first 8 possessions over ${r.games} starts${r.earlyRank===1?' (team high)':', '+['','1st','2nd','3rd','4th','5th'][r.earlyRank]+' on the team'}. With his ${pct(r.usage,0)} usage, that makes him the scorer in ${pct(r.given,0)} of the times ${t} scores first.`);
    else add(-1,`No early-possession starts yet; his share leans on season usage (${pct(r.usage,0)}).`);
    if(r.games)add(r.firstShot>=.3?1:0,`Took ${t}'s first shot in ${r.firstShots} of ${r.games} starts (${pct(r.firstShot,0)}).`);
    if(r.edge>=1.05)add(1,`Shot-type edge: his early shot mix converts about ${pct(r.edge-1,0)} better than average against ${o} (his makes and ${o}'s allowed rate by shot type, shrunk hard).`);
    else if(r.edge<=.95)add(-1,`Shot-type drag: his early shot mix converts about ${pct(1-r.edge,0)} worse than average against ${o}.`);
    if(r.ftShare>=.22)add(r.ftShare>=.28?1:0,`Draws fouls: ${pct(r.ftShare,0)} of his attempts are free-throw trips (${pct(r.ftPct,0)} at the line), and free throws count as the first basket.`);
    const g=r.regression;
    if(g?.kind==='positive')add(1,`Positive regression: scored ${t}'s first points ${g.actual} times in ${r.games} starts, but his shot volume says ${round(g.expected,1)}. He keeps getting the early looks (${r.firstShots} first shots); the makes should come, and a price built on recent first baskets may underrate him.`);
    else if(g?.kind==='negative')add(-1,`Negative regression: scored ${t}'s first points ${g.actual} times in ${r.games} starts against ${round(g.expected,1)} expected from his volume${r.firstShots<g.actual?', with only '+r.firstShots+' first shots':''}. Results ran hot; expect fewer, and watch for a price that chases them.`);
    else if(g&&r.games>=5)add(0,`Results track volume: ${g.actual} team-first scores against ${round(g.expected,1)} expected.`);
    if(r.games&&r.games<4)add(-1,`Small sample: ${r.games} starts of early-possession data.`);
    if(r.status)add(-1,`${r.status} on the injury report: confirm he starts before betting.`);
    if(!r.lastStarted)add(-1,'Projected starter who did not start the last game: confirm the lineup.');
    if(i<5)add(1,`Model ${pct(r.prob,1)}, ${['1st','2nd','3rd','4th','5th'][i]} on the slate (fair odds ${americanFrom(r.prob)}).`);
    if(v)add(v.play?2:-2,v.play?`Priced ${v.price}: ${pct(v.fair,1)} after removing the vig, against the model's ${pct(r.prob,1)}. Edge ${pct(v.edge,1)} at ${round(v.ratio,2)}× the price. ${edgeText(v.test)}`:
      `Priced ${v.price}: ${pct(v.fair,1)} after removing the vig against the model's ${pct(r.prob,1)}. ${v.edge<minEdge?'Edge under '+pct(minEdge,1):v.ratio<ratio?'Ratio '+round(v.ratio,2)+'× is under '+ratio+'×':edgeText(v.test)}, so no play at this price.`);
    const score=reasons.reduce((a,x)=>a+x.w,0);
    const tier=convictionTier(score,!!v,v?.play)||(r.prob>=.1&&!v&&score>=4?'Lean':null);
    return {r,v,reasons,score,tier:r.prob<.08?null:tier,rank:i+1};
  });
  return {board,rows,priceOf,sourceOf};
}
const fbReasonList=reasons=>`<ul class="fb-reasons">${reasons.map(x=>`<li class="${x.w>0?'good':x.w<0?'bad':''}">${x.w>0?'▲':x.w<0?'▼':'•'} ${esc(x.text)}</li>`).join('')}</ul>`;
function fbWhy(id){
  const a=fbAnalysis().rows.find(x=>x.r.p.id===id);if(!a)return;
  dialog(a.r.p.name+' · first basket',`<p class="subtle">${esc(a.r.team+' vs '+a.r.opp+' · '+et(a.r.game)+' ET')} · Model ${pct(a.r.prob,1)} · Signals ${a.score>0?'+':''}${a.score}</p>`+fbReasonList(a.reasons));
}
function firstBasketView(){
  const {board,rows,priceOf,sourceOf}=fbAnalysis(), f=S.f;
  if(typeof document!=='undefined')fbLivePrices().then(got=>{if(got&&S.route?.id==='basket'&&!document.activeElement?.dataset?.fbPrice)document.dispatchEvent(new Event('going:render'));});
  if(!board.rows.length)return box('First Basket Board · Whole Slate',empty('No games on this slate.'));
  const shown=f.fbShow==='All starters'?rows:rows.slice(0,30);
  const regBadge=g=>g?.kind==='positive'?' '+badge('↑ Positive regression','g'):g?.kind==='negative'?' '+badge('↓ Negative regression','r'):'';
  const marks=r=>(r.status?' '+badge(r.status,'r'):'')+(!r.lastStarted?' '+badge('Fill-in starter'):'')+regBadge(r.regression);
  const nameCell=r=>cell(person(r.p).html+marks(r),'player-cell');
  // Rows, not a table: on a phone the chance, price and buttons sit under the name instead of off the side of the screen.
  const board1=`<div class="fb-board"><div class="fb-row fb-head" aria-hidden="true"><span>#</span><span>Player</span><span>Scores first</span><span>How it adds up</span><span>Your price</span><span>Edge</span><span>Signals</span><span></span></div><ol>`+
    shown.map(({r,v,score},i)=>`<li class="fb-row"><span class="fb-rank">${i+1}</span>`+
      `<div class="fb-who">${person(r.p).html}<small>${esc(r.game.a+' @ '+r.game.h)} · ${esc(et(r.game))}</small>${marks(r)}${slipBet({sport:'nba',player:r.p.name,market:'First basket',tip:r.game.iso})}</div>`+
      `<div class="fb-chance"><strong>${pct(r.prob,1)}</strong><small>fair ${esc(americanFrom(r.prob))}</small></div>`+
      `<small class="fb-path">${esc(r.team)} scores first ${pct(r.teamFirst,0)} × his share ${pct(r.given,0)}</small>`+
      `<label class="fb-ask"><span>${sourceOf(r)??'Your price'}</span><input class="fb-price" type="text" inputmode="text" placeholder="+600" aria-label="Price for ${esc(r.p.name)}" data-fb-price="${esc(r.p.id)}" value="${esc(priceOf(r))}"></label>`+
      `<div class="fb-edge${v?v.edge>=.03?' good':v.edge<0?' bad':'':''}"><span>Edge</span>${v?`<strong>${per100(v.edge)}</strong><small>book ${pct(v.fair,1)}</small>`:'<strong aria-label="No price yet">—</strong>'}</div>`+
      `<div class="fb-signals${score>=4?' good':score<0?' bad':''}"><span>Signals</span><strong>${score>0?'+':''}${score}</strong></div>`+
      `<div class="fb-actions">${btn('Why','fbWhy',r.p.id,'outline')}${btn('Scratch','fbOut',r.p.id,'outline')}</div></li>`).join('')+'</ol></div>';
  const out=board.games.flatMap(x=>Object.values(x.side).flatMap(s=>s.out));
  const scratchedList=fbScratched();
  const scratched=out.map(o=>scratchedList.includes(o.p.id)?btn(esc(o.p.name)+' · undo scratch','fbOut',o.p.id,'outline'):badge(o.p.name+' · '+(o.status||'out'))).join('');
  // Suggestions: every starter whose signals line up, several per game allowed.
  const picks=rows.filter(x=>x.tier).sort((a,b)=>(b.v?.edge??-1)-(a.v?.edge??-1)||b.score-a.score||b.r.prob-a.r.prob);
  const byGame=new Map();for(const x of picks){const l=byGame.get(x.r.game.id)||[];l.push(x);byGame.set(x.r.game.id,l);}
  const suggestions=picks.length?`<div class="fb-picks">${picks.map(x=>{
    const mates=(byGame.get(x.r.game.id)||[]).filter(y=>y!==x).map(y=>y.r.p.name);
    return `<details class="mb-row" data-screen="fb-${esc(x.r.p.id)}"><summary><strong>${esc(x.r.p.name)}</strong> <span class="subtle">${esc(x.r.team)} · ${esc(et(x.r.game))}</span><span class="fb-pick-read">${pct(x.r.prob,1)} · fair ${esc(americanFrom(x.r.prob))}${x.v?` · edge ${(x.v.edge*100).toFixed(1)} pts`:''}</span></summary>`+
      fbReasonList(x.reasons.filter(y=>y.w!==0||y.text.startsWith(x.r.team+' scores first')))+
      (mates.length?`<p class="subtle">Also here from this game: ${esc(mates.join(', '))}. Only one player can score first, so never put them on the same ticket.</p>`:'')+'</details>';
  }).join('')}</div>`:empty('No starter has enough signals lined up yet. Enter prices to test the edge, or check back after lineups post.');
  const watch=rows.filter(x=>x.r.regression?.kind).sort((a,b)=>a.r.regression.diff-b.r.regression.diff);
  const regression=watch.length?table(['Player','Game','Starts','First shots','Scored team-first','Expected from volume','Difference','Read'],watch.map(({r})=>[
    nameCell(r),esc(r.game.a+' @ '+r.game.h),r.games,r.firstShots,r.regression.actual,round(r.regression.expected,1),(r.regression.diff>0?'+':'')+round(r.regression.diff,1),
    r.regression.kind==='positive'?badge('Due: positive regression','g'):badge('Fade: negative regression','r')]),{wrap:'box',cls:'compact'}):empty('No starter on this slate is far enough from his expected count to flag yet.');
  const plays=rows.filter(x=>x.v?.play&&x.tier).map(x=>({r:x.r,edge:x.v.edge,game:x.r.game.id}));
  const rr=roundRobin(plays,Math.max(2,Math.min(8,+f.fbRR||3)),Math.max(2,Math.min(4,+f.fbBy||2)));
  const rrBody=rr.picks.length<2?empty('Fewer than two priced suggestions clear the edge filters. Enter prices to compare, or lower the minimum edge.'):
    `<p class="subtle">Top ${rr.picks.length} priced suggestions by edge, by ${f.fbBy||2}s: ${rr.combos.length} tickets.${rr.skipped?` ${rr.skipped} combination${rr.skipped>1?'s':''} with two players from the same game ${rr.skipped>1?'were':'was'} skipped, since only one can score first.`:''} Each ticket pays only if every player in it scores first in his game.</p>`+
    (rr.combos.length?table(['Ticket','Players','Model chance','Price (combined)'],rr.combos.map((c,i)=>{
      const p=c.reduce((a,x)=>a*x.r.prob,1), q=c.reduce((a,x)=>a*impliedChance(priceOf(x.r)),1);
      return [i+1,esc(c.map(x=>x.r.p.name).join(' + ')),pct(p,2),esc(americanFrom(q))];
    }),{wrap:'box',cls:'compact'}):empty('Every combination pairs two players from the same game. Add plays from other games.'));
  const checks=table(['Game','Tip','Score per possession','Team scores first','Starters total',''],board.games.map(x=>{
    const {g,tf}=x, ok=x.sum>=.9&&x.sum<=1.001;
    return [esc(g.a+' @ '+g.h),esc(g.a+' '+pct(tf.tip,0)+' ('+tf.tipRecord[g.a].join('/')+' tips) · '+g.h+' '+pct(1-tf.tip,0)+' ('+tf.tipRecord[g.h].join('/')+')'),
      esc(g.a+' '+pct(tf.pos[g.a].p,0)+' · '+g.h+' '+pct(tf.pos[g.h].p,0)),esc(g.a+' '+pct(tf.first[g.a],1)+' · '+g.h+' '+pct(tf.first[g.h],1)),
      cell(pct(x.sum,1),ok?'good heat':'bad heat'),ok?'':badge('Check model','r')];
  }),{wrap:'box',cls:'compact'});
  const more=(id,title,body)=>`<details class="details fb-more" data-screen="fb-${id}"><summary>${title}</summary>${body}</details>`;
  return box('First Basket Board · Whole Slate',
    `<p class="callout"><strong>Use these as small side bets.</strong> Over 248 graded games the top pick scored first 13.3% of the time, not the 16.3% the tool stated.</p>`+
    tools(select('Show','fbShow',['Top 30','All starters']))+
    (scratched?`<div class="fb-out"><span class="subtle">Out:</span>${scratched}</div>`:'')+board1+
    more('settings','Price settings',tools(`<label class="field">Min. extra wins per 100 <input type="number" min="0" max="20" step=".5" data-field="fbMinEdge" value="${esc(f.fbMinEdge)}"></label>`+
      `<label class="field">Min. ratio <input type="number" min="1" max="3" step=".05" data-field="fbRatio" value="${esc(f.fbRatio)}"></label>`+
      `<label class="field">Hold for partial boards % <input type="number" min="0" max="80" step="1" data-field="fbHold" value="${esc(f.fbHold)}"></label>`)+
      '<p class="subtle">These decide which priced players count as plays in Round Robin and the signals list. With every starter priced, the book’s margin is removed exactly. With only some priced, the hold above is used.</p>')+
    more('method','How the chance is worked out',`<p class="subtle">Chance of scoring first = chance his team scores first × chance he scores those points. The team part uses tip-off wins (pulled toward 50%) and how often each team scores on opening possessions against this opponent (league ${pct(board.league,0)}). The player part uses his share of the team’s shots in its first 8 possessions, a ${pct(board.early,0)} early make rate adjusted for matchup, and free throws, which count. Signals adds points for a player and subtracts points against. Tap Why for the full list.</p>`+
      '<p class="subtle">Starters are projected from the last game and the injury report. Scratch anyone ruled out when lineups post and the board re-runs.</p>'),
    'Type your sportsbook’s price for any player. Kalshi’s price fills in when Kalshi lists this market. Your prices are saved in this browser for this date.')+
  box('Where the signals line up',`<p class="subtle">At least an 8% chance with several signals in his favor. Tap a name for the reasons. This is research: no rating is shown because none has held up.</p>`+suggestions)+
  box('Round Robin',tools(`<label class="field">Plays <input type="number" min="2" max="8" data-field="fbRR" value="${esc(f.fbRR)}"></label>`+select('By','fbBy',[['2','2s'],['3','3s'],['4','4s']]))+rrBody)+
  box('Behind the board',
    more('regression','Regression Watch',`<p class="subtle">Players who scored their team’s first points far less often than their early shots predict (positive regression, due for more) or far more often (negative regression, a fade). Flags need a gap of at least 1.5 scores and one standard deviation.</p>`+(watch.length?series('Team-first scores above or below expected · largest gaps',watch.slice().sort((a,b)=>Math.abs(b.r.regression.diff)-Math.abs(a.r.regression.diff)).slice(0,10).map(({r})=>({
    value:r.regression.actual-r.regression.expected,tone:r.regression.actual>r.regression.expected?'hit':'miss',
    label:r.p.name+' · '+round(r.regression.expected,1)+' expected · '+r.regression.actual+' actual'
  }))):'')+regression)+
    more('check','Model Check',checks+'<p class="subtle">A game’s ten starters should total about 95–100% (the bench takes the rest). A total outside 90–100% means a starter is missing or a share is off.</p>')+
    more('calibration','Calibration Log',fbCalibration()));
}
function fbCalibration(){
  const summary=(list,label)=>{
    const graded=list.filter(x=>x.actual!=null), nights=new Set(graded.map(x=>x.date)).size;
    const rows=graded.flatMap(x=>x.players.map(([id,,,p])=>({p,hit:x.actual===id?1:0})));
    const bins=[[0,.05],[.05,.1],[.1,.15],[.15,.2],[.2,.3],[.3,1]].map(([a,b])=>{const r=rows.filter(x=>x.p>=a&&x.p<b);return [pct(a,0)+'–'+pct(b,0),r.length,r.length?pct(mean(r,x=>x.p),1):'—',r.length?pct(mean(r,x=>x.hit),1):'—'];});
    const brier=rows.length?mean(rows,x=>(x.p-x.hit)**2):null, even=rows.length?mean(rows,x=>(.097-x.hit)**2):null;
    const teamRight=graded.filter(x=>x.actualTeam).filter(x=>{const t=k=>x.players.filter(p=>p[2]===k).reduce((a,p)=>a+p[3],0);return (t(x.a)>t(x.h))===(x.actualTeam===x.a);}).length;
    const missed=graded.filter(x=>!x.players.some(p=>p[0]===x.actual)).length;
    return card(label,`<p class="subtle">${graded.length} games over ${nights} game-nights.${brier!=null?' Brier '+round(brier,4)+' vs '+round(even,4)+' for an even split among starters (lower is better).':''}${graded.length?' Team side right in '+teamRight+' of '+graded.length+'. First scorer not on the board: '+missed+'.':''}</p>`+
      table(['Model chance','Starters','Average model','Scored first'],bins,{wrap:'box',cls:'compact'}));
  };
  const log=S.fbLog||{live:[],backtest:[]}, nights=new Set((log.live||[]).filter(x=>x.actual!=null).map(x=>x.date)).size;
  return `<p class="subtle">${nights<100?'Under 100 live game-nights: treat the numbers as rough.':'Use this to adjust the shrinkage and weights.'} The backtest replays each past night with only the data available before it and starters projected from the previous game, without injury reports, so most of its misses are lineup changes.</p>`+
    grid(2,[summary(log.live||[],'Live: saved before tip'),summary(log.backtest||[],'Backtest: this season')])+
    '<p class="subtle">Each hourly run saves the board before tip. The first scorer (free throws count) grades it the next morning.</p>';
}
function basket(){
  const g=S.game,title='<h1>1st Basket</h1>';if(!g)return title+slate()+firstBasketView();
  const first=source().first||{},sh=shots(),window=S.f.fbHistory||'Season';
  const roster=t=>players().filter(p=>p.team===t&&p.logs.some(x=>x[16])).sort((a,b)=>total(b.logs.slice(-5),x=>x[16])-total(a.logs.slice(-5),x=>x[16])||b.min-a.min).slice(0,5);
  const item=(t,o)=>teamBanner(t,'Recent starters')+table(['Player','Shot Early','1st Shot','Scored 1st','Team Share','1st FG','Took game’s 1st shot','Scored game’s 1st points','Defense Type','Best'],roster(t).map(p=>{
    const r=p.logs.filter(x=>x[16]&&first[x[0]]);
    const event=(k,teamOnly=false)=>rate(r,x=>(teamOnly?first[x[0]].by[t]?.[k]:first[x[0]][k])===p.id);
    const open=(sh.players[p.id]||[]).filter(x=>x[9]),all=sh.players[p.id]||[];
    const recent=firstBasketHistory(currentStint(p.logs,t,S.day),first,p.id,o,window);
    return [person(p),pct(div(open.length,all.length)),pct(event('firstShot')),pct(event('firstPts')),pct(event('shot',true)),pct(event('firstFg')),recent.tookFirstShot+'/'+recent.firstShots,recent.firstPoints+'/'+recent.n,type(p.id),cell(pct(event('pts',true)),heat(event('pts',true),.14,.1))];
  }),{sort:'basket-'+t});
  const history=t=>Object.values(first).filter(x=>x.date<S.day&&x.by[t]);
  return title+slate()+firstBasketView()+hero(g,true)+tools(select('Opening history','fbHistory',['Season','Last 10','Last 5','Last 3','Head-to-head']))+box('Starters',
    '<p class="subtle">Starting candidates from recent box scores. First points include free throws.</p>'+grid(2,[item(g.a,g.h),item(g.h,g.a)]),'Click a player to see game-by-game stats.')+
    box('The Matchup',table([team(g.a),'The Tip',team(g.h)],[['Tip win rate','Season','Tip win rate'],[pct(rate(history(g.a),x=>x.tip===g.a)),'Jump ball',pct(rate(history(g.h),x=>x.tip===g.h))]]))+
    box('By Player Type: Every Letter Against Tonight’s Defense',table(['Team',...letters],[g.a,g.h].map(t=>[team(t),...letters.map(k=>history(t).filter(x=>x.by[t]?.pts&&type(x.by[t].pts)===k).length)]),{sort:'basket-types'}));
}
// Everyone who could lead the night, with what the page knows about them. Also read by scripts/track-king-calls.mjs, so the record and the page agree.
export function courtTonight(){
  const memo=reset(), defense=memo.courtDefense??=courtDefense(players());
  const current=S.day===dateKey(), reports=current?Object.keys(S.injuries||{}).length:0;
  const statuses=new Map(current&&reports?teams().map(t=>[t,new Map(nbaInjuryReport(t).map(x=>[nbaName(x.name),x.status]))]):[]);
  const lines=courtLines(S.courtQuotes?.day===S.day?S.courtQuotes.rows:[],nbaName), lined=Object.keys(lines).length>0;
  const {rows,excluded}=courtField(players(),current&&!reports?[]:S.games,defense,{
    linesFor:p=>lines[nbaName(p.name)],
    statusFor:p=>statuses.get(p.team)?.get(nbaName(p.name)),
    scoringType:(p,opp)=>{
      const letter=type(p.id);
      return letter==='—'?null:{type:letter,typeDeltas:defenseLogs('Points',letter,6,true).deltas.get(opp)};
    }
  });
  return {rows,excluded,defense,current,reports,statuses,lines,lined};
}
// What the trends need to know about tonight.
export const kingInput=({current,statuses,lines,reports})=>({date:S.day,totals:S.nbaTotals,leans:S.nbaLeans,calls:S.kingCalls,review:S.nightReview,players:players(),games:current&&!reports?[]:S.games,out:p=>courtOut(statuses.get(p.team)?.get(nbaName(p.name))),lines:p=>lines[nbaName(p.name)]});
function kotc(){
  const night=courtTonight(), {excluded,defense,current,reports,lined}=night, trends=pageCode.court;
  const watch=new Map((S.nbaLeans?.days?.[S.day]?.highs??[]).map(p=>[String(p.id),p])), found=trends?trends.callsTonight(kingInput(night),night.rows):new Map(), need=winningPra[Math.min(13,S.games.length)]?.[1], rows=night.rows.map(p=>({...p,...found.get(p.id),high:seasonHigh(source().pg?.[p.id],S.day,need),watch:watch.get(String(p.id))})).sort((a,b)=>(b.chance??0)-(a.chance??0)||b.lead-a.lead);
  const only=calls.some(c=>c.id===S.f.kingCall)?S.f.kingCall:null, listed=only?rows.filter(p=>p.call===only):rows, cutoff=S.f.more?listed.length:25;
  const most=courtThresholds.map((_,i)=>Math.max(0,...[...defense.teams.values()].map(b=>b.counts[i])));
  const defBoard=teams().filter(t=>!S.f.todayTeams||gamesFor(t)).map(t=>{
    const board=defense.teams.get(t);
    return [team(t),gamesFor(t)?'✓':'—',...(board?.counts||courtThresholds.map(()=>0)).map((c,i)=>tile(c,c,most[i]?c/most[i]:0)),board?.top==null?'—':tile(round(board.top),board.top,(board.top-34)/8),
      ...['PG','SG','SF','PF','C'].map(k=>{const v=board?.rates[k]?.pra, usual=defense.league[k]?.pra;return v==null?'—':tile(round(v),v,usual?.5+(v/usual-1)*100/24:.5);}),board?.gp||0];
  });
  const coverage=current?reports?'Today’s injury report is applied. Questionable and day-to-day players remain provisional.':
    'Today’s injury report is unavailable. Lead shares will appear after it loads.':'Availability is unverified for the selected date.';
  const thresholds=courtThresholds.map(n=>n+'+');
  return `<h1>King of the Court ${info('PRA is points plus rebounds plus assists. Projected PRA is the player’s PRA per minute this season times his minutes (half his last '+courtRecentGames+' games, half the season), adjusted a little for the opponent. When he has betting lines, their points, rebounds and assists count for three quarters of it, because they were closer to what players did. “Final %” starts from Lead % and the trends, then adds the player leans and the over/under lean. Top Target is 10% or more, Worth a Look 4%, Long Shot 1%, and Avoid is below that. “Lead %” is how often he has the most PRA of every player playing that day in 10,000 simulations, with ties split; “Lead game” counts only the two teams in his game, which is what the sportsbook bet is on. Fair odds convert “Lead %” to American odds with no margin; a promo or market paying more than that is a better-than-fair price. Lines is the PRA the betting lines expect, Avg is his season PRA, 40+ to 60+ count his games at that many, Opp top is the average best PRA the opponent allows, and Vs pos is what the opponent gives up to his position against the league. Swipe the chart for the bet, fair odds, minutes and boost.')}</h1>`+
    tools(btn('Historical Data','history','NBA')+(current?btn('Check injuries','nbaCourtCheck',''):'')+btn('Save full chart','export','King of the Court Chart','right')+btn('Save image','export','King of the Court','primary'))+slate({navOnly:true})+
    `<p class="subtle">${rows.length} players in the PRA field. ${coverage} Matchup boosts add up to 1.0 PRA before simulation. ${lined?rows.filter(p=>p.lines!=null).length+' players have betting lines, which count for three quarters of their projection.':'Betting lines are not out yet, so this uses our numbers alone.'}</p>`+
    (rows.length&&found.size?callKey(rows,only):'')+
    (excluded.length?`<details><summary>${excluded.length} players removed for availability</summary><p class="subtle">${esc(excluded.join(', '))}</p></details>`:'')+
    courtChart(listed.slice(0,cutoff),rows,thresholds)+
    (listed.length>25?tools(btn(S.f.more?'Show less':'Show all '+listed.length,'flip','more')):'')+
    (trends?trends.kingTrends({...kingInput(night),rows}):'')+
    (trends&&found.size?trends.shareSheet({...kingInput(night),rows},S.games.length,current?new Date().toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}):''):'')+
    courtTrackRecord()+
    box('Defense Board',tools(btn(S.f.todayTeams?'Show All Teams':'Hide Teams Not Playing','flip','todayTeams')+btn('Save image','export','Defense Board','primary'))+
    table(['Team','Tonight',...thresholds,'Top Opp PRA','vs PG','vs SG','vs SF','vs PF','vs C','GP'],defBoard,{sort:'kotc-defense',cls:'compact tiles board-teams'}),
    'Position columns show PRA allowed per 48 player minutes.')+
    box('Nightly Leaders',nightly(16)+tools(btn('Show more','history','NBA')))+box('Leader Trends',tools(toggles(['Pregame Rank','Spread & Total'],'trend')+btn('Save image','export','Leader Trends','primary'))+
      (S.f.trend==='Spread & Total'?table(['Game','Spread','Total'],S.games.map(g=>[versus(g),esc(g.odds?.details||'—'),g.odds?.total??'—'])):nightly(8)));
}
const callName=Object.fromEntries(calls.map(c=>[c.id,c.name]));
// The color key above the chart. Each color is a button that shows only those players.
function callKey(rows,only){
  const n=id=>rows.filter(p=>p.call===id).length;
  return `<div class="tools king-key">${btn('All','set','kingCall:All',only?'':'on')}${calls.map(c=>btn(`${c.many} ${n(c.id)}`,'set','kingCall:'+c.id,`call-${c.id} ${only===c.id?'on':''}`)).join('')}</div>
    <p class="tiny">The color sums up the whole page: projection, betting lines, injuries, trends, the four leans and the over/under lean. Final % is the chance to win the slate after all of it. Tap a color to see only those players. High is his best PRA this season, greener when it is near what usually wins a slate this size. “Big Night Watch” means more than usual points to a big night, mostly teammates being out.</p>`;
}
// The King of the Court chart: one colored tile a number, red through tan to green. The colors compare players within a column.
function courtChart(shown,field,thresholds){
  const top=f=>Math.max(...field.map(f)), totals=field.map(p=>Number(p.g.odds?.total)).filter(x=>x>0), low=Math.min(...totals), high=Math.max(...totals);
  const leadTop=top(p=>p.lead), most=courtThresholds.map((_,i)=>top(p=>p.counts[i]));
  const spread=p=>{
    const m=String(p.g.odds?.details??'').match(/^([A-Z]+)\s+([-+−]?\d+(?:\.\d+)?)$/);
    if(!m)return /^(pk|pick|even)/i.test(p.g.odds?.details??'')?'PK':'—';
    const line=Number(m[2].replace('−','-')), own=teamCode('nba',m[1])===teamCode('nba',p.team)?line:-line;
    return own?signed(own,1):'PK';
  };
  const called=field.some(p=>p.call), best=top(p=>p.chance||0), cols=['#','Player',...(called?['Final %']:[]),{t:'Lead %',cls:'lead'},'Proj','Lines','Avg','High',...thresholds,'Opp','Opp top','Vs pos','Total','Spread','Lead game','Most PRA in his game','Fair odds','Min L'+courtRecentGames,'Boost'];
  return table(cols,shown.map((p,i)=>{
    const total=Number(p.g.odds?.total)||NaN, change=p.recentMinutes-p.seasonMinutes, vs=(p.mod-1)*100;
    const who=person(p);if(p.call)who.html=who.html.replace('</small></span>',`</small><b class="king-call">${callName[p.call]}</b>${p.watch?.mark?'<b class="high-watch">Big Night Watch</b>':''}</span>`),who.cls+=' call-'+p.call;
    return [i+1,who,...(called?[tile(pct(p.chance||0,1),p.chance||0,(p.chance||0)/best)]:[]),tile(p.lead>=.095?pct(p.lead,0):pct(p.lead,1),p.lead,p.lead/leadTop),tile(round(p.projected),p.projected,(p.projected-14)/28),p.lines==null?'—':tile(round(p.lines),p.lines,(p.lines-14)/28),tile(round(p.av),p.av,(p.av-14)/28),
      p.high?{...tile(p.high.pra,p.high.pra,p.high.shade),title:`Season high, ${esc(p.high.date)}${p.watch?`. Chance of a new one: ${pct(p.watch.chance,1)}`:''}`}:'—',
      ...p.counts.map((c,n)=>tile(c,c,most[n]?c/most[n]:0)),
      {html:`<span class="court-opp"><i>${p.g.a===p.team?'@':'vs'}</i>${team(p.opp)}</span>`,value:p.opp},
      p.oppTop==null?'—':tile(round(p.oppTop),p.oppTop,(p.oppTop-34)/8),tile(signed(vs,0)+'%',vs,.5+vs/24),
      Number.isFinite(total)?tile(total,total,high>low?(total-low)/(high-low):.5):'—',esc(spread(p)),
      tile(pct(p.gameLead,0),p.gameLead,p.gameLead/.5),slipBet({sport:'nba',player:p.name,market:'Most PRA',day:S.day})||'—',american(p.lead),
      {...tile(round(p.recentMinutes),p.recentMinutes,.5+change/8),title:signed(change,0)+' against his season average'},
      {html:p.matchup.boost?'+'+round(p.matchup.boost):'—',value:p.matchup.boost||0,title:p.matchup.reasons.join(' · ')}];
  }),{sort:'kotc',cls:'compact tiles',empty:'No eligible players to project for this slate.'});
}
function courtTrackRecord(){
  const memo=reset(), record=memo.courtRecord??=courtRecord(players(),{before:S.day,slates:10});
  if(!record.length)return '';
  const wins=record.filter(day=>day.won).length, top5=record.filter(day=>day.top5).length;
  const expected=record.reduce((sum,day)=>sum+day.pick.lead,0);
  const who=row=>`${esc(row.name)} <small class="muted">${esc(row.team)}</small>`;
  return box('Track Record',`<p class="subtle">The last ${record.length} slates replayed as the model would have seen them: stats from before each date and the players who actually played. The top pick won ${wins} of ${record.length} (its lead shares added up to ${round(expected,1)} expected wins). The actual leader ranked in the top five ${top5} times.</p>`+
    table(['Date','Games','Top Pick','Lead %','His PRA','Actual Leader','PRA','Leader’s Rank','Leader’s Lead %'],[...record].reverse().map(day=>[
      esc(day.date),day.games,who(day.pick),pct(day.pick.lead,1),day.pick.value??'—',
      cell(day.leaders.map(who).join('<br>'),'player-cell'),day.leaders[0].value,
      cell(day.leaders.map(row=>row.rank?'#'+row.rank:'—').join('<br>'),day.won?'good':''),
      day.leaders.map(row=>pct(row.lead,1)).join('<br>')]),{sort:'kotc-record',cls:'compact'}),
    'Ties for the lead list every tied player. The betting lines and the small scoring-type boost are left out of the replay, so it shows our numbers alone. Knowing who played makes the replay a little easier than a live pick.');
}
function nightly(n=40){
  const map=new Map();
  for(const p of players())for(const r of p.logs){
    const value=pra(r), best=map.get(r[1]);
    if(value==null||!(r[5]>0))continue;
    if(!best||value>best.value)map.set(r[1],{value,players:[p]});
    else if(value===best.value)best.players.push(p);
  }
  return table(['Day','Nightly Leader','PRA'],[...map].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,n)
    .map(([date,{players,value}])=>[esc(date),cell(players.map(p=>person(p).html).join(' '),'player-cell'),value]),{sort:'nba-history',cls:'compact'});
}
function playerShotMatchup(player,opponent){
  const archive=shots(),own=(archive.players[player.id]||[]).filter(eligibleShot);
  const defense=(archive.def[opponent]||[]).filter(eligibleShot),league=archive.all.filter(eligibleShot);
  const rows=zones.map(zone=>{
    const a=shotZoneReport(own,zone),b=shotZoneReport(defense,zone),c=shotZoneReport(league,zone);
    const ownGap=a.p==null||c.p==null?null:a.p-c.p;
    const defenseGap=b.p==null||c.p==null?null:b.p-c.p;
    const enough=a.n>=15&&b.n>=30;
    const call=!enough?'Small sample':ownGap>=.025&&defenseGap>=.025?'Target':ownGap<=-.025&&defenseGap<=-.025?'Tough':'—';
    return [zone,a.fg+'/'+a.n,pct(a.p,1),pct(a.s,1),b.fg+'/'+b.n,pct(b.p,1),pct(b.s,1),pct(c.p,1),
      cell(call,call==='Target'?'good heat':call==='Tough'?'bad heat':'')];
  });
  return grid(2,[card(esc(player.name),courtSvg(own,'Player shot chart')),
    card(opponent?esc(teamName(opponent))+' Defense':'Defense',opponent?courtSvg(defense,'Opponent shot chart'):empty('No opponent on the selected date.'))],'courtgrid')+
    box('Zone by Zone',table(['Zone','Makes / Att','FG%','Share','Makes / Att','FG%','Share','League FG%','Read'],rows,
      {groups:[group('',1),group(esc(player.name),3),group('Defense Allows',3),group('',2)]}),
    'Target or Tough requires both percentages to differ from the league by at least 2.5 points, with 15 player attempts and 30 defense attempts.');
}

function playerOddsPanel(player){
  const rows=markets.flatMap(stat=>propQuotes(player,stat,S.odds).flatMap(quote=>['Over','Under'].flatMap(side=>{
    const price=quote[side.toLowerCase()];
    if(price==null)return [];
    const play=basePlay(player,stat,undefined,{line:quote.line,side,odds:price,provider:quote.provider});
    return [[stat,quote.line,side,esc(quote.provider||'—'),market(price,play)]];
  })));
  return table(['Market','Line','Side','Source','Price'],rows,{empty:'No player quotes for the selected date.'});
}

export function nbaPlayer(id,tab='Game Log'){
  const player=players().find(p=>p.id===id);
  if(!player)return;
  const game=gamesFor(player.team),opponent=game?(game.a===player.team?game.h:game.a):null;
  const nav=tools(['Game Log','Odds','Shot Chart'].map(name=>btn(name,'nbaPlayerTab',JSON.stringify([id,name]),tab===name?'on':'')).join(''));
  const log=()=>table(['Date','Opp','MIN','PTS','3PM','AST','REB','FGA','3PA','FTA'],[...player.logs].reverse().map(x=>[esc(x[1]),team(x[3]),...x.slice(5,13)]));
  const body=tab==='Shot Chart'?playerShotMatchup(player,opponent):tab==='Odds'?playerOddsPanel(player):log();
  dialog(player.name,teamBanner(player.team,player.pos+' · Type '+typeLabel(id))+nav+body,true);
}

function shotProfileEvidence(player,opponent,stat){
  const archive=shots(), onlyThrees=stat==='Threes';
  const accept=r=>eligibleShot(r)&&(!onlyThrees||r[6]===3);
  const own=(archive.players[player.id]||[]).filter(r=>r[1]===player.team&&accept(r));
  const summarize=rows=>{
    const map=new Map();
    for(const r of rows){
      if(!r[8])continue;
      const s=map.get(r[8])||{n:0,makes:0};
      s.n++;s.makes+=r[7]*(r[6]===3?1.5:1);map.set(r[8],s);
    }
    return map;
  };
  const categories=summarize(own), defense=summarize((archive.def[opponent]||[]).filter(accept)),
    league=reset()[onlyThrees?'leagueThreeMix':'leagueShotMix']??=summarize(archive.all.filter(accept));
  if(!categories.size)return '';
  const efg=row=>row?row.makes/row.n:null;
  const splits=[...categories].sort((a,b)=>b[1].n-a[1].n).map(([kind,player])=>{
    const opp=defense.get(kind), base=league.get(kind);
    return {kind,player,opp,base,edge:player.n>=15&&opp?.n>=30&&base?efg(opp)-efg(base):null};
  });
  const supported=splits.filter(row=>row.edge!=null), covered=total(supported,row=>row.player.n);
  const weighted=div(total(supported,row=>row.edge*row.player.n),covered);
  const note=weighted==null?'':('<p class="subtle">Across '+covered+' of '+own.length+' player attempts in supported categories, the opponent allowed '+
    signed(weighted*100)+' percentage points vs league average, weighted by the player’s shot mix.</p>');
  const rows=splits.slice(0,5).map(({kind,player,opp,base,edge})=>[esc(kind),pct(player.n/own.length),
    pct(efg(player),1)+' · '+player.n+' att',pct(efg(opp),1)+' · '+(opp?.n||0)+' att',pct(efg(base),1),
    edge==null?'Small sample':signed(100*edge)+' pp']);
  return box('Shot Mix vs '+opponent,note+table(['Shot type','Share of attempts','Player eFG%','Defense allowed eFG%','League eFG%','Defense vs league'],
    rows,{cls:'compact',wrap:'box'}),'Shot types come from ESPN’s play descriptions. Differences are shown with at least 15 player attempts and 30 opponent attempts.');
}

function showPropEvidence([id,stat,side,line]){
  const player=players().find(p=>p.id===id);
  const game=player&&gamesFor(player.team);
  if(!game||stat!=='PRA'&&!Object.hasOwn(nbaKeys,stat)||!['Over','Under'].includes(side)||!Number.isFinite(line)||line<0)return;
  const opponent=game.a===player.team?game.h:game.a;
  const detail={stat,side,line,opponent,tip:game.iso};
  const role=roleData().players.find(row=>row.p.id===id);
  if(!role)return;
  const groups=evidenceGroups(player.logs,{opponent,team:player.team,venue:game.h===player.team?'home':'away',day:S.day,
    teamGames:source().tg||{},without:role.without?.without});
  const quoteSets=[...S.odds,...(S.f.nbaPriceBoard?.builderQuotes||[]),...(S.f.nbaPriceBoard?.comparisonQuotes||[]),...(S.f.nbaPropBoard?.book?.quotes||[]),...(S.f.nbaPropBoard?.exchange||[])];
  const quotes=exactQuoteComparison(propQuotes(player,stat,quoteSets),detail);
  const ranks=pastDefenseRanks(players(),stat,player.pos), day=S.day;
  if(stat==='PRA'){
    const controls='<label class="field">PRA line <input id="nba-pra-line" type="number" step="0.5" min="0" max="150" value="'+esc(line)+'"></label>'+
      btn('Compare PRA line','nbaPRAEvidence',JSON.stringify([id,side]),'outline');
    dialog(player.name+' · PRA Research',tools(controls)+evidenceBody({player,detail,groups,quotes,role,ranks,day,rolePanel:playerRolePanel(role)}),true);
    return;
  }
  const typeKey=type(id), key=nbaKeys[stat], pos=defenseLogs(stat,player.pos,key,false),
    kind=typeKey!=='—'&&(stat==='Points'||stat==='Threes')?defenseLogs(stat,typeKey,key,true):null;
  const posRank=pos.rank.get(opponent), typeRank=kind?.rank.get(opponent);
  const position=posRank?esc(opponent+' vs '+player.pos+' · '+posRank.rank+'/'+posRank.total+
    ' ('+pos.deltas.get(opponent).length+' team games, rank 1 allows least)'):'Position sample unavailable';
  const typeRead=typeRank?esc('Type '+typeKey+' · '+typeRank.rank+'/'+typeRank.total+' · '+
    signed(mean(kind.deltas.get(opponent)))+' per player game vs baseline · '+kind.deltas.get(opponent).length+' team games'):'';
  const matchup=box('Defensive Matchup','<p>'+position+'</p>'+(typeRead?'<p>'+typeRead+'</p>':''))+
    (stat==='Points'||stat==='Threes'?shotProfileEvidence(player,opponent,stat):'');
  const assists=stat==='Assists'?assistPanel(player,opponent,line):'';
  dialog(player.name+' · '+side+' '+line+' '+stat,evidenceBody({player,detail,groups,role,quotes,matchup,assists,ranks,day,
    rolePanel:playerRolePanel(role)}),true);
}

export function nbaAction(act,v,target){
  if(act==='leanOpen'){openLean(v);return false;}
  if(act.startsWith('maker'))return makerAction(act,v);
  if(act==='nbaPropEvidence'){showPropEvidence(JSON.parse(v));return false;}
  if(act==='nbaPRAEvidence'){
    const [id,side]=JSON.parse(v),input=document.querySelector('#nba-pra-line');
    if(input?.value&&input.checkValidity())showPropEvidence([id,'PRA',side,input.valueAsNumber]);
    else input?.reportValidity();
    return false;
  }
  if(act==='nbaRolePlayer'){
    const row=roleData().players.find(x=>x.p.id===v);
    if(row){
      const avg=mean(row.logs.map(r=>propValue(r,'PRA')).filter(Number.isFinite));
      dialog(row.p.name+' · Role Changes',playerRolePanel(row)+(avg==null?'':tools(btn('Research PRA','nbaPropEvidence',
        JSON.stringify([v,'PRA','Over',Math.floor(avg)+.5]),'outline'))),true);
    }
    return false;
  }
  if(act==='nbaRoleRotations'&&source().tg?.[v]){showRotations(v,played(source().tg[v]),source().players||{});return false;}
  if(act==='nbaRoleVerify'){const game=S.games.find(g=>String(g.id)===v);if(game)verifyStarters(game,source().players||{});return false;}
  if(S.route.id==='nba-parlays'&&act.startsWith('parlay'))return pageCode['nba-parlays'].parlayAction(act,v,parlayData(),target);
  if(S.route.id==='nba-jackpot'&&act.startsWith('nbaJackpot'))return pageCode['nba-jackpot'].nbaJackpotAction(act,v);
  if(S.route.id==='nba-sgp'&&act.startsWith('sgp'))return pageCode['nba-sgp'].sgpAction(act,v,sgpDesk());
  if(act==='nbaPropBound'){
    const [name,key]=v.split('|');
    const bounds=S.f.propBounds??={};
    (bounds[name]??={})[key]=target.value;
    return true;
  }
  if(act==='nbaPropSave'){
    const name=document.querySelector('#nba-prop-screen')?.value.trim();
    if(!name)return false;
    const screens=local('nba-prop-screens',[]).filter(s=>s.name!==name);
    const {propBounds={},position='All',pricing='Every Player',markets}=S.f;
    store('nba-prop-screens',[...screens,{name,propBounds,position,pricing,markets}].slice(-20));
    return true;
  }
  if(act==='nbaPropLoad'){
    const screen=local('nba-prop-screens',[]).find(s=>s.name===v);
    if(!screen)return false;
    const {propBounds,position,pricing,markets}=screen;
    Object.assign(S.f,{propBounds,position,pricing,markets,touchedPricing:true});
    return true;
  }
  if(act==='nbaPlayerTab'){nbaPlayer(...JSON.parse(v));return false;}
  if(act==='matchupDetail'&&S.game&&Object.hasOwn(matchupMeasures,v)){matchupDetail(S.game,v);return false;}
  if(act==='assistResearch'){
    const player=players().find(p=>p.id===v);
    if(!player)return false;
    const game=gamesFor(player.team),opponent=game?(game.a===player.team?game.h:game.a):null;
    dialog(player.name+' · Assist Research',assistPanel(player,opponent,propOdds(player,'Assists')?.line),true);
    return false;
  }
  if(act==='fbWhy'){fbWhy(v);return false;}
  if(act==='fbOut'){const list=fbScratched();store('fb-out:'+S.day,list.includes(v)?list.filter(x=>x!==v):[...list,v]);return true;}
  if(act==='allSummaries'){dialog('All Matchup Summaries',S.games.map(g=>plain(versus(g),getSummary(g,S.f.window||'Season'))).join(''),true);return true;}
  if(act==='history'){dialog('Historical Data',nightly(75),true);return true;}
  return false;
}
export function nbaPage(){
  return ({'nba-props':propTable,'nba-prop-leans':()=>pageCode['nba-prop-leans'].propLeansPage({file:S.propLeans,board:S.f.nbaLeanBoard,totals:S.nbaTotals,players:players(),games:S.games}),'nba-roles':()=>pageCode['nba-roles'].roleBoard({...roleData(),tracking:playerTracking(S.f.nbaTrackingStats,S.day),trackingThrough:S.f.nbaTrackingStats?.through}),
    'nba-jackpot':()=>pageCode['nba-jackpot'].nbaJackpotPage({rows:S.f.nbaJackpotQuotes?.length?parlayData(S.f.nbaJackpotQuotes).rows:[],
      referenceRows:parlayData().rows,
      alternates:S.f.nbaPriceBoard?.builderQuotes?.length?parlayData(S.f.nbaPriceBoard.builderQuotes).rows:[],
      logs:source().pg||{}}),
    'nba-parlays':()=>pageCode['nba-parlays'].parlayPage({...parlayData(),trendSample,compareQuotes:row=>propQuotes(row.player,row.stat,S.f.nbaPriceBoard?.comparisonQuotes||[]),
    alternates:S.f.nbaPriceBoard?.builderQuotes?.length?parlayData(S.f.nbaPriceBoard.builderQuotes).rows:[]}),
    'nba-sgp':()=>pageCode['nba-sgp'].sgpPage({desk:sgpDesk(),games:S.games,table:pricingTable(S.lab?.correlations)}),
    'nba-lab':()=>pageCode['nba-lab'].labPage(S.lab),
    'nba-fair':()=>pageCode['nba-fair'].fairPricePage(),
    'nba-spots':()=>pageCode['nba-spots'].spotsPage({games:S.games,logs:source().pg||{},history:S.nbaGames||[]}),
    league,keys,standouts,zones:zoneTargets,types:typePage,shotcharts:shotCharts,basket,court:kotc})[S.route.id]();
}
export function nbaResult(p){
  if(p.slip){
    // A bet from your slip knows the player's name, the teams and the date, not the box score's ids.
    if(p.slip.a){const row=(source().tg?.[p.slip.h]||[]).find(r=>r[1]===p.date&&r[2]===p.slip.a);if(!row)return null;
      return p.market==='Total'?row[4]+row[5]:['Spread','Moneyline'].includes(p.market)?(p.side===p.slip.h?row[4]-row[5]:row[5]-row[4]):undefined;}
    const keys=String(p.market).split('+').map(k=>nbaKeys[({Pts:'Points',Reb:'Rebounds',Ast:'Assists'})[k]??k]);
    if(keys.some(k=>k==null))return undefined;
    const id=Object.keys(source().players||{}).find(k=>nbaName(source().players[k][0])===nbaName(p.slip.player)), row=(source().pg?.[id]||[]).find(r=>r[1]===p.date);
    return row?keys.reduce((n,k)=>n+(row[k]||0),0):null;
  }
  const idx=nbaKeys[p.market];if(idx==null)return null;
  return (source().pg?.[p.id]||[]).find(r=>r[0]===p.game)?.[idx]??null;
}
