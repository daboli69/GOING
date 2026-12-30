// GOING GOAL picks: each skater's and goalie's expected numbers, his chance at the posted line, the edge over the price and the
// picks that come out of it, plus the promo numbers and ensemble forecasts logged with them. The prop and promo pages (nhl.mjs)
// draw these rows and the tracker (scripts/track.mjs) records them. No page code here.
import {edgeTest,summaryError,ERROR_FALLBACK} from './edge-test.mjs';
import {div,implied,leaderShares,mean,poissonTail,total} from './math.mjs';
import {nhlFit,teamMu,splitByMoneyline,gameMembers,teamSkaters,skaterRates,skaterShots,goalieSaves,poissonAtLeast,nbAtLeast,blendKey,kalshiMid,blendChance} from './nhl-model.mjs';
import {gameOf,isFinal,makePick,nhlBestEdge,quoteFor} from './pick-core.mjs';

const canon=s=>(s||'').normalize('NFD').replace(/\p{M}|[^\p{L}\p{N}]/gu,'').toLowerCase();
export const marketHome=g=>{const a=implied(g?.odds?.am),h=implied(g?.odds?.hm);return a>0&&h>0?h/(a+h):null;};
export const nhlMarkets=['Shots on Goal','Anytime Goals','Points','Saves'];
export const getLog=(r,m)=>m==='Saves'?r[9]:m==='Shots on Goal'?r[8]:m==='Anytime Goals'?r[6]:r[6]+r[7];
const getAvg=(p,m)=>m==='Saves'?p.saves:m==='Shots on Goal'?p.sog:m==='Anytime Goals'?p.g:p.pts;
// The five prop tools and what each one picks from.
export const nhlTools=[{tool:'nhl-best',markets:nhlMarkets,pricedOnly:true,minEdge:nhlBestEdge},{tool:'nhl-shots',markets:['Shots on Goal']},
  {tool:'nhl-goals',markets:['Anytime Goals']},{tool:'nhl-points',markets:['Points']},{tool:'nhl-saves',markets:['Saves']}];
// The tracker records each tool's 100 highest-ranked rows. That number came from the page, which draws 100 rows at first, and it
// is kept here so the record stays the same sample. It no longer follows the page. On a busy night it leaves out some goal rows.
export const nhlRecordedRows=100;

// The rules over one day's slate: {day, today, ice (season), data, games, odds, lineups, goalRecord?}. The page passes its own state,
// so everything is read when it is asked for.
export function nhlSlate(s){
  const archive=()=>s.data;
  const nowData=()=>archive().teamRows||{};
  const reg=()=>Object.keys(archive().teams||{});

  const gameLogs=(id,playedOnly=true)=>(archive().logs?.[id]||[]).filter(r=>!playedOnly||r[1]<s.day);
  const currentTeam=x=>(x.teamAbbrevs||'').split(',').at(-1);
  function toPerson(x){
    const id=String(x.playerId),l=gameLogs(id),name=x.skaterFullName||x.goalieFullName,team=currentTeam(x)||l.at(-1)?.[2];
    const goal=!!x.goalieFullName,past=l.length&&(s.day<s.today||l.length>=x.gamesPlayed-2);
    return {id,name,pos:x.positionCode||'G',team,img:archive().photos?.[id]?'https://a.espncdn.com/i/headshots/nhl/players/full/'+archive().photos[id]+'.png':
        'https://assets.nhle.com/mugs/nhl/'+s.ice+(s.ice+1)+'/'+team+'/'+id+'.png',
      logs:l,gp:past?l.length:x.gamesPlayed,goal,stats:x,min:past?div(mean(l,r=>r[5]),60):div(x.timeOnIcePerGame??div(x.timeOnIce,x.gamesPlayed),60),
      g:past?mean(l,r=>r[6]):div(x.goals,x.gamesPlayed),a:past?mean(l,r=>r[7]):div(x.assists,x.gamesPlayed),
      pts:past?mean(l,r=>r[6]+r[7]):div(x.points,x.gamesPlayed),sog:past?mean(l,r=>r[8]):div(x.shots,x.gamesPlayed),
      sv:past&&goal?div(total(l,r=>r[9]),total(l,r=>r[10])):x.savePct,saves:past&&goal?mean(l.filter(r=>r[11]),r=>r[9]):div(x.saves,x.gamesStarted),
      gs:past?l.filter(r=>r[11]).length:x.gamesStarted};
  }
  let last,day,playersCache;
  function people(){
    if(last!==archive()||day!==s.day){last=archive();day=s.day;playersCache=[...(last.skaters||[]),...(last.goalies||[])].map(toPerson);}
    return playersCache||[];
  }
  const roster=(t,g=false)=>people().filter(p=>p.team===t&&p.goal===g);
  const findNamed=(t,name,goal=false)=>roster(t,goal).find(p=>canon(p.name)===canon(name))||people().find(p=>p.goal===goal&&canon(p.name)===canon(name));
  const before=t=>(archive().schedule?.[t]||[]).filter(g=>g.date<s.day&&isFinal(g)).sort((a,b)=>a.date.localeCompare(b.date));

  // Team shots per game from the box-score logs (every skater's shots), and power-play goals and chances per game.
  let clubMemo={};
  function clubGames(){
    const a=archive();if(clubMemo.a===a)return clubMemo.v;
    const shots={};
    for(const rows of Object.values(a.logs||{}))for(const r of rows)((shots[r[2]]??={})[r[0]]??={date:r[1],opp:r[3],n:0}).n+=r[8]||0;
    clubMemo={a,v:shots};return shots;
  }
  function clubRates(t){
    const shots=clubGames(),own=Object.entries(shots[t]||{}).filter(([,g])=>g.date<s.day),pp=[0,0,0,0];
    const against=own.map(([id,g])=>shots[g.opp]?.[id]?.n).filter(n=>n!=null);
    let covered=0;const games=before(t);
    for(const g of games){
      const special=archive().special?.[g.id];if(!special)continue;covered++;
      const [mg,mc,og,oc]=g.a===t?special:[special[2],special[3],special[0],special[1]];pp[0]+=mg;pp[1]+=mc;pp[2]+=og;pp[3]+=oc;
    }
    const known=games.length&&covered>=games.length*.9;
    return {sf:own.length?mean(own,([,g])=>g.n):null,sa:against.length?mean(against,n=>n):null,
      pp:known&&pp[1]?pp[0]/pp[1]:null,pk:known&&pp[3]?1-pp[2]/pp[3]:null};
  }
  function seasonTeam(t){
    const club=clubRates(t);
    const row=nowData()[t]||{},l=before(t);
    const goal=(g,own)=>g.a===t?(own?g.sa:g.sh):(own?g.sh:g.sa);
    return {t,gp:l.length||row.gamesPlayed,w:l.length?l.filter(g=>goal(g,true)>goal(g,false)).length:row.wins,l:row.losses,ot:row.otLosses,pts:row.points,
      gf:l.length?mean(l,g=>goal(g,true)):row.goalsForPerGame,ga:l.length?mean(l,g=>goal(g,false)):row.goalsAgainstPerGame,
      sf:row.shotsForPerGame??club.sf,sa:row.shotsAgainstPerGame??club.sa,pp:row.powerPlayPct??club.pp,pk:row.penaltyKillPct??club.pk};
  }
  const allShotRows=()=>Object.entries(archive().shots||{}).filter(([gid])=>(archive().opening?.[gid]?.[0]||'')<s.day);

  const official=t=>s.lineups?.[t];
  function getLine(p){const a=official(p.team);if(!a)return null;if(p.goal)return a.goalies.findIndex(n=>canon(n)===canon(p.name))===0?'Expected':null;let i=a.forwards.findIndex(line=>line.some(n=>canon(n)===canon(p.name)));if(i>=0)return 'L'+(i+1);i=a.defense.findIndex(line=>line.some(n=>canon(n)===canon(p.name)));return i>=0?'D'+(i+1):null;}

  // GOING GOAL v2 (nhl-model.mjs) prices today's and later games. Past days keep the earlier formula, because the
  // published state already includes their results.
  const modelState=()=>{const m=archive()?.model?.state;return m&&s.day>m.through?m:null;};
  let v2memo={state:null,day:null,teams:new Map()};
  function lineupIds(t){
    const a=official(t),st=modelState(),size=id=>(st.players[id]?.ewEv||0)+(st.players[id]?.ewPp||0);
    if(a){const ids=[...a.forwards.flat(),...a.defense.flat()].map(n=>findNamed(t,n)?.id).filter(Boolean);if(ids.length>=10)return ids;}
    return roster(t).filter(p=>st.players[p.id]).sort((x,y)=>size(y.id)-size(x.id)).slice(0,18).map(p=>p.id);
  }
  function teamModel(g,t){
    const st=modelState();if(!st||!g)return null;
    if(v2memo.state!==st||v2memo.day!==s.day||v2memo.lineups!==s.lineups)v2memo={state:st,day:s.day,lineups:s.lineups,teams:new Map()};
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
  const edgesProven=()=>s.goalRecord?.tests?.betting?.status==='Pass';
  // GOING GOAL's measured error for a market: how far its graded picks missed on average plus the 95% sampling margin
  // (tracker goal-record.json). A market without enough graded picks uses the wide default.
  const nhlError=m=>{const r=s.goalRecord, b=r?.byMarket?.find(x=>x.market===m);return summaryError(b||{})??summaryError(r?.legs||{})??ERROR_FALLBACK;};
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

  let teamMemo={archive:null,date:null,rows:[],by:{}};
  function propModel(p,m,g){
    const avg=getAvg(p,m),o=g.a===p.team?g.h:g.a;
    if(teamMemo.archive!==archive()||teamMemo.date!==s.day){
      const rows=reg().map(seasonTeam);teamMemo={archive:archive(),date:s.day,rows,by:Object.fromEntries(rows.map(x=>[x.t,x]))};
    }
    const stat=teamMemo.by[o]||seasonTeam(o);
    const adj=(key)=>{const b=mean(teamMemo.rows.map(x=>x[key]).filter(x=>x!=null)),v=stat[key];return v&&b?Math.max(.78,Math.min(1.25,v/b)):1;};
    const base=m==='Saves'?adj('sf'):m==='Shots on Goal'?adj('sa'):adj('ga');
    const sample=p.logs.filter(x=>m!=='Saves'||x[11]),recent=mean(sample.slice(-5),r=>getLog(r,m));
    const proj=avg==null?null:(.82*avg+.18*(recent??avg))*base;
    return {avg,proj,recent,opp:o,match:base};
  }

  // Starter: a goalie with a posted saves line comes first. Books and Kalshi list saves only once the starter is
  // known; on 2026-27 games Kalshi voided 13 of 900 saves markets (1.4%) because the listed goalie did not start.
  const listedGoalies=t=>roster(t,true).filter(p=>quoteFor('nhl',s,p,'Saves')?.line!=null);
  const goalieCandidates=(t)=>{
    const raw=roster(t,true), officialNames=official(t)?.goalies||[], listed=listedGoalies(t);
    if(listed.length===1)return listed[0];
    const p=officialNames.map(n=>findNamed(t,n,true)).find(Boolean)||[...raw].sort((a,b)=>(b.gs||0)-(a.gs||0))[0];
    return p;
  };

  function creaseSamples(gms){
    const raw=gms.flatMap(g=>[g.a,g.h].map(t=>[goalieCandidates(t),g])).filter(x=>x[0]);
    const samples=raw.map(([p,g])=>{
      const mod=propModel(p,'Saves',g), shots=seasonTeam(mod.opp).sf, l=p.logs.filter(r=>r[11]),sd=Math.sqrt(mean(l,r=>(r[9]-(mod.avg||0))**2)||0);
      const v=goalieModel(p,g);
      if(v)return {p,g,opp:mod.opp,sf:shots,proj:v,sd:Math.sqrt(v+v*v/30)};
      return {p,g,opp:mod.opp,sf:shots,proj:shots!=null&&p.sv!=null?mean([shots*p.sv,mod.proj].filter(x=>x!=null)):mod.proj,sd:Math.max(4,sd)};
    }).filter(x=>x.proj!=null);
    return {samples,share:leaderShares(samples.map(x=>({...x,id:x.p.id})),x=>x.proj,x=>x.sd)};
  }

  function openRecords(){
    return Object.entries(archive().opening||{}).filter(([id,[date]])=>date<s.day).map(([id,[date,a,h,goals]])=>({id,date,a,h,goals:[...goals].sort((x,y)=>x[2]-y[2])}));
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
  function promoSnapshot(){
    const games=s.games,{ranking}=promoRanking(games,true,null),{samples,share}=creaseSamples(games);
    const r4=x=>x==null?null:+x.toFixed(4);
    return {games:games.map(g=>String(g.id)),
      ice:Object.fromEntries(ranking.filter(r=>r.model>0).map(r=>[r.p.id,[r4(r.model),r4(r.avg)]])),
      hat:Object.fromEntries(ranking.filter(r=>r.proj>0).map(r=>[r.p.id,[r4(r.proj),r4(r.hat)]])),
      crease:Object.fromEntries(samples.map(x=>[x.p.id,[r4(x.proj),r4(share.get(x.p.id))]]))};
  }
  function ensembleRows(games=s.games){
    const st=modelState();if(!st)return [];
    return games.filter(g=>(g.date||s.day)>st.through).map(g=>{const m=gameMembers(st,g.h,g.a,g.date||s.day),market=marketHome(g);
      return {g,...m,market,shown:market??m.ensemble};});
  }

  // Every prop row for these markets, unranked. `player` and `accept` are extra tests a page can add from its filters. A goal row
  // without a price is at 0.5; a shots row without one uses `researchLine` when the reader chose it.
  function propRows({markets,pricedOnly=false,minEdge=0,side:wanted,researchLine,player=()=>true,accept=()=>true}){
    const list=[];
    for(const p of people()){
      const g=gameOf(s,p.team);
      if(!g||!player(p,g))continue;
      for(const m of markets){
        if((m==='Saves')!==p.goal)continue;
        const x=quoteFor('nhl',s,p,m),f=propModel(p,m,g);
        if(pricedOnly&&x?.line==null)continue;
        const line=x?.line==null?(m==='Anytime Goals'?.5:m==='Shots on Goal'&&researchLine?+researchLine:null):+x.line;
        const v=v2Chance(p,m,g,line,x);
        if(v){f.proj=v.mean;f.model=v.model;}else{const mean=v2Mean(p,m,g);if(mean>0)f.proj=mean;}
        const up=v?v.over:line!=null?poissonTail(f.proj,Math.floor(line)+1):null,under=v?1-v.over:line!=null?1-poissonTail(f.proj,Math.ceil(line)):null;
        const overEdge=x?.over==null||up==null?null:up-implied(x.over),underEdge=x?.under==null||under==null?null:under-implied(x.under);
        const side=wanted==='Unders'?'Under':wanted==='Overs'||m==='Anytime Goals'||(overEdge??-1)>=(underEdge??-1)?'Over':'Under';
        const edge=side==='Over'?overEdge:underEdge,prob=side==='Over'?up:under,model=v?(side==='Over'?v.model:1-v.model):null;
        // Kept for the tracker's record only; the page shows no rating until one has beaten the price. It needs the edge to clear the fee, half the spread and GOING GOAL's measured error for this market.
        const price=side==='Over'?x?.over:x?.under, test=prob==null||price==null?null:edgeTest(prob,price,{provider:x?.provider,paired:side==='Over'?x?.under:x?.over,error:nhlError(m)});
        const rating=edge==null||v&&!edgesProven()||!test?.clears?'—':edge>=.12?'Check':edge>=.06?'Play':'Lean';
        const row={p,g,m,x,line,side,edge,prob,rating,...f,model};
        if(minEdge>0&&(edge??-1)*100<minEdge||!accept(row))continue;
        list.push(row);
      }
    }
    return list;
  }
  // Games still to finish first, then the biggest edge, then the highest projection.
  const rankRows=list=>list.sort((a,b)=>Number(isFinal(a.g))-Number(isFinal(b.g))||(b.edge??-1)-(a.edge??-1)||(b.proj??0)-(a.proj??0));
  const rowPick=({p,m,g,x,line,side,avg,proj,prob,edge,rating})=>makePick('nhl',s,p,m,g,{line,side,odds:side==='Over'?x?.over:x?.under,average:avg,projection:proj,prob,edge,rating});

  // The tools the tracker records, as jobs it can run one by one (see scripts/pick-capture.mjs).
  const captures=()=>nhlTools.map(({tool,minEdge=0,...rule})=>({tool,markets:rule.markets,run:()=>{
    const rows=rankRows(propRows(rule)), small=row=>minEdge>0&&(row.edge??-1)*100<minEdge;
    const recorded=new Set(rows.filter(row=>!small(row)).slice(0,nhlRecordedRows));
    return rows.map(row=>recorded.has(row)?rowPick(row):{...rowPick(row),skip:small(row)?'edge too small':'past the recorded rows'});
  }}));
  return {archive,reg,openRecords,people,roster,findNamed,before,seasonTeam,allShotRows,official,getLine,modelState,teamModel,skaterModel,goalieModel,edgesProven,v2Chance,propModel,
    propRows,rankRows,rowPick,listedGoalies,goalieCandidates,creaseSamples,promoRanking,promoSnapshot,ensembleRows,captures};
}
// Does the archive still hold this player? Every recorded pick came from it, so a missing player means it is damaged.
export const nhlKnows=(archive,id)=>[archive.skaters,archive.goalies].some(list=>list?.some(x=>String(x.playerId)===id));

export function nhlResult(archive,p){
  const row=(archive.logs?.[p.id]||[]).find(x=>x[0]===p.game);
  return row?getLog(row,p.market)??null:null;
}
