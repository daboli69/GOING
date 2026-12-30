// GOING LONG player-prop and touchdown picks: each player's log from the play-by-play, his projection, the price he is matched
// to and the picks that come out of it. Player Props, Best Plays and TD Data (nfl.mjs) draw these rows and the tracker
// (scripts/track.mjs) records them. No page code here.
import {nflTeams} from './config.mjs';
import {edgeTest} from './edge-test.mjs';
import {implied,mean,rate,seasonLimit,total} from './math.mjs';
import {kickoff,nflInjuryContext,nflName} from './nfl-availability.mjs';
import {isPass,isRush as isCarry,isTarget} from './nfl-official.mjs';
import {nflOut,nflWorkload} from './nfl-workload.mjs';
import {gameOf,isFinal,makePick,quoteFor} from './pick-core.mjs';

const teamName=t=>nflTeams[t]?.[0]||t;
export const position=p=>p==='FB'?'RB':p;
export const tdKind=p=>p[22]||!['run','pass'].includes(p[1])||p[8]!==p[0]?'DST':p[1];
export const tdDist=p=>Math.max(0,tdKind(p)==='DST'?Number(p[23]?.match(/(\d+)[ -]yard/)?.[1]||p[2]):p[2]);
// What each yardage market counts: `value` is the stat, `usage` the chances to add to it.
export const yardage={Receiving:{value:'recY',usage:'targets'},Rushing:{value:'rushY',usage:'rush'},Passing:{value:'passY',usage:'pass'}};
export const bestMarkets=[...Object.keys(yardage),'Anytime TD','First TD'];
const statOf=m=>m==='Anytime TD'?'td':m==='First TD'?'first':yardage[m]?.value;
export function volumeProjection(logs,market){
  const {value,usage}=yardage[market],last=logs.slice(-5);
  const opportunity=total(logs,l=>l[usage]);
  return opportunity?mean(last,l=>l[usage])*total(logs,l=>l[value])/opportunity:null;
}
// TD Data lists a team's 15 leading scorers. This is the tool's own list, so the tracker records the same players.
export const tdListed=15;
// Best Plays keeps a play when the player's hit rate, pulled toward the price for a small sample, beats the price by 2.5 points.
export const bestEdge=.025;

// The rules over one week's slate: {year, week, day, today, data:{players,events,schedule}, games, odds, injuries,
// nflAvailability, nflProjections}. The page passes its own state, so everything is read when it is asked for.
export function nflSlate(s){
  const allGames=()=>s.data.schedule||[];
  const getPlayer=(id,t)=>{const p=s.data.players?.[id]||[];return {id,name:p[0]||'Unknown player',pos:position(p[1]),img:p[2],team:t};};
  const pool=(t,lim='Season')=>seasonLimit(allGames().filter(g=>+g.id.slice(0,4)===s.year&&g.week<s.week&&(g.a===t||g.h===t)&&s.data.events?.[g.id]).sort((a,b)=>a.week-b.week),lim);
  const logs=(t,lim)=>pool(t,lim).map(g=>{
    const all=s.data.events[g.id],o=g.a===t?g.h:g.a;
    return {g,o,all,off:all.filter(p=>p[0]===t),def:all.filter(p=>p[0]===o),first:all.find(p=>p[8])};
  });
  const gameInjuries=(g,t)=>nflInjuryContext(s.nflAvailability,s.injuries,g,t,g.a===t?g.h:g.a,teamName).report;
  function footballPlayers(t){
    const set={};
    for(const q of logs(t)){
      const game={};
      const rec=(id)=>id?(game[id]??={id,targets:0,mid:0,rec:0,recY:0,yac:0,air:0,rush:0,rushY:0,pass:0,passY:0,comp:0,td:0,first:0,rz:0,rzFirst:0,rzRush:0,rzTgt:0,l20:0,l40:0,long:0,depth:[0,0,0,0],lanes:{},passZones:{}}):null;
      let beforeFirst=true;
      for(const p of q.all){
        if(p[0]===t&&(isPass(p)||isTarget(p))){
          const passer=isPass(p)?rec(p[10]):null;if(passer){passer.pass++;passer.comp+=p[15];passer.passY+=p[15]?p[2]:0;passer.passZones[p[18]||'middle']=(passer.passZones[p[18]||'middle']||0)+1;}
          const r=isTarget(p)?rec(p[11]):null;if(r){r.targets++;r.rec+=p[15];if(p[18]==='middle')r.mid++;r.recY+=p[15]?p[2]:0;r.yac+=p[14]||0;r.air+=p[13]||0;
            const dep=p[13]??0;r.depth[dep>=20?0:dep>=10?1:dep>=0?2:3]++;
            if(p[3]!=null&&p[3]<=20){r.rz++;r.rzTgt++;if(beforeFirst)r.rzFirst++;}
            if(p[15]&&p[2]>=20)r.l20++;if(p[15]&&p[2]>=40)r.l40++;
          }
        }
        if(p[0]===t&&p[1]==='qb_kneel'&&isCarry(p)){const r=rec(p[12]);r.rush++;r.rushY+=p[2];}
        if(p[0]===t&&p[1]==='run'&&isCarry(p)){
          const r=rec(p[12]);if(r){r.rush++;r.rushY+=p[2];r.lanes[p[19]||'middle']=(r.lanes[p[19]||'middle']||0)+1;
            if(p[3]!=null&&p[3]<=20){r.rz++;r.rzRush++;if(beforeFirst)r.rzFirst++;}
            if(p[2]>=20)r.l20++;if(p[2]>=40)r.l40++;
          }
        }
        if(p[8]===t){
          const r=rec(p[9]);if(r){r.td++;if(beforeFirst)r.first++;r.long=Math.max(r.long,tdDist(p));}
        }
        if(p[8])beforeFirst=false;
      }
      for(const [id,r] of Object.entries(game))(set[id]??=[]).push({...r,game:q.g.id,date:q.g.date,opponent:q.o});
    }
    return Object.entries(set).map(([id,l])=>({...getPlayer(id,t),logs:l,gp:l.length}));
  }
  const scorers=t=>footballPlayers(t).filter(p=>total(p.logs,g=>g.td)>0).sort((a,b)=>total(b.logs,g=>g.td)-total(a.logs,g=>g.td)||a.name.localeCompare(b.name));
  const firstScorers=t=>footballPlayers(t).filter(p=>total(p.logs,x=>x.rzFirst||x.first)).sort((a,b)=>total(b.logs,x=>x.rzFirst)-total(a.logs,x=>x.rzFirst));

  // Player Props: a team's players in one yardage market, most yards first. A player ruled out has no pick.
  function propRows(t,m,now=Date.now()){
    const {value,usage}=yardage[m], players=footballPlayers(t),game=gameOf(s,t);
    const context=game?nflWorkload(game,t,players,pool(t).map(g=>g.id),gameInjuries(game,t),s.nflProjections,now):null;
    return players.filter(p=>total(p.logs,g=>g[usage])>0&&(m!=='Passing'||p.pos==='QB')).sort((a,b)=>total(b.logs,g=>g[value])-total(a.logs,g=>g[value])).map(p=>{
      const o=quoteFor('nfl',s,p,m),recent=mean(p.logs.slice(-5),x=>x[value]),volume=volumeProjection(p.logs,m);
      const baseline=recent==null?null:volume==null?recent:(recent+volume)/2;
      const estimate=context?.projection(p,m,baseline);
      const pick=makePick('nfl',s,p,m,undefined,{line:o?.line,odds:o?.over,side:'Over',average:mean(p.logs,x=>x[value]),projection:estimate?.value});
      return {p,o,estimate,status:context?.status(p)?.status,pick:estimate?.out?null:pick,...(estimate?.out?{left:{...pick,skip:'ruled out'}}:{})};
    });
  }
  // TD Data: a team's listed scorers, or its first-touchdown candidates.
  const tdRows=(t,first=false)=>tdAll(t,first).slice(0,tdListed);
  function tdAll(t,first=false){
    const m=first?'First TD':'Anytime TD';
    return (first?firstScorers(t):scorers(t)).map(p=>{
      const o=quoteFor('nfl',s,p,m);
      return {p,pick:makePick('nfl',s,p,m,undefined,{line:o?.line,odds:o?.over,side:'Over'})};
    });
  }
  // Best Plays: priced players in one market whose own hit rate beats the price, best edge first.
  const bestRows=(m,games=s.games,now=Date.now())=>bestAll(m,games,now).filter(r=>!r.pick.skip).sort((a,b)=>b.edge-a.edge);
  function bestAll(m,games,now){
    const stat=statOf(m), rows=[];
    for(const g of games){
      if(!(Date.parse(kickoff(g.date,g.time))>now)||isFinal(g))continue;
      for(const t of [g.a,g.h]){
        const unavailable=new Set(gameInjuries(g,t).filter(r=>nflOut(r.status)).map(r=>nflName(r.name)));
        for(const p of footballPlayers(t)){
          const o=quoteFor('nfl',s,p,m);if(!o||o.line==null)continue;
          const leave=skip=>rows.push({p,o,g,pick:makePick('nfl',s,p,m,g,{line:o.line,odds:o.over,side:'Over',skip})});
          if(unavailable.has(nflName(p.name))){leave('ruled out');continue;}
          const marketChance=implied(o.over);
          if(marketChance==null||!p.logs.length){leave('no Over price');continue;}
          const raw=rate(p.logs,x=>x[stat]>o.line),weight=p.logs.length/(p.logs.length+6),over=marketChance+(raw-marketChance)*weight;
          // The rating is kept for the tracker's record and not shown. Rated only past the fee, half the spread and the model's error. These hit rates have no graded record yet,
          // so the error is the wide default until they do.
          const edge=over-marketChance, test=edgeTest(over,o.over,{provider:o.provider,paired:o.under});
          const rating=!test?.clears?'Check':'Lean';
          if(edge<bestEdge){leave('edge too small');continue;}
          rows.push({p,o,g,over,edge,raw,pick:makePick('nfl',s,p,m,g,{line:o.line,odds:o.over,side:'Over',prob:over,edge,rating})});
        }
      }
    }
    return rows;
  }

  // The tools the tracker records, as jobs it can run one by one (see scripts/pick-capture.mjs). `games` are the ones still to start.
  const captures=(games,now)=>[
    ...bestMarkets.map(view=>({tool:'nfl-best',view,markets:[view],run:()=>{
      const all=bestAll(view,s.games,now);
      return [...all.filter(r=>!r.pick.skip).sort((a,b)=>b.edge-a.edge),...all.filter(r=>r.pick.skip)].map(r=>r.pick);
    }})),
    ...games.flatMap(g=>[
      ...Object.keys(yardage).map(view=>({tool:'nfl-props',view,games:[g.id],markets:[view],
        run:()=>[g.a,g.h].flatMap(t=>propRows(t,view,now)).map(r=>r.pick||r.left)})),
      {tool:'nfl-td',games:[g.id],markets:['Anytime TD'],
        run:()=>[g.a,g.h].flatMap(t=>tdAll(t).map((r,i)=>i<tdListed?r.pick:{...r.pick,skip:'past the listed scorers'}))}])];
  return {allGames,getPlayer,pool,logs,gameInjuries,footballPlayers,propRows,tdRows,bestRows,captures};
}

// Does the archive still hold this player? Every recorded pick came from it, so a missing player means it is damaged.
export const nflKnows=(archive,id)=>!!archive.players?.[id];

// The final number for a pick: null when it is not known yet, undefined when GOING cannot grade the bet.
export function nflResult(archive,p){
  const allGames=archive.schedule||[];
  if(p.slip){
    const {player,a,h}=p.slip, plain=nflName(player), id=a?null:Object.keys(archive.players||{}).find(k=>nflName(archive.players[k][0])===plain);
    const game=allGames.find(x=>x.date===p.date&&(a?x.a===a&&x.h===h:(archive.events?.[x.id]||[]).some(r=>r.slice(9,13).includes(id))));
    const market=p.market==='2+ TDs'?'Anytime TD':p.market;
    if(!['Total','Moneyline','Spread','Anytime TD','First TD','Receiving','Rushing','Passing','Receptions','Rush Attempts','Pass Attempts','Completions','Passing TDs'].includes(market))return undefined;
    return game?nflResult(archive,{...p,slip:null,market,id,game:game.id}):null;
  }
  const g=allGames.find(x=>x.id===p.game);
  if(!g||!isFinal(g))return null;
  if(p.market==='Total')return g.sa+g.sh;
  if(p.market==='Moneyline'||p.market==='Spread')return p.side===g.a?g.sa-g.sh:g.sh-g.sa;
  if(!archive.events?.[g.id])return null;
  const rows=archive.events[g.id],m=p.market,id=p.id;
  // No play credited to him all game: the play-by-play cannot tell a zero from a player who sat out, so it is not a loss.
  if(!rows.some(r=>r.slice(9,13).includes(id)))return null;
  if(m==='Anytime TD'||m==='First TD')return (m==='First TD'?rows.filter(r=>r[8]).slice(0,1):rows.filter(r=>r[8])).filter(r=>r[9]===id).length;
  if(m==='Receiving')return total(rows,r=>r[11]===id&&isTarget(r)&&r[15]?r[2]:0);
  if(m==='Rushing')return total(rows,r=>r[12]===id&&isCarry(r)?r[2]:0);
  if(m==='Passing')return total(rows,r=>r[10]===id&&isPass(r)&&r[15]?r[2]:0);
  const count={Receptions:r=>r[11]===id&&isTarget(r)&&r[15],Targets:r=>r[11]===id&&isTarget(r),'Rush Attempts':r=>r[12]===id&&isCarry(r),
    'Pass Attempts':r=>r[10]===id&&isPass(r),Completions:r=>r[10]===id&&isPass(r)&&r[15],'Passing TDs':r=>r[10]===id&&isPass(r)&&r[15]&&r[8]}[m];
  if(count)return rows.filter(count).length;
  return null;
}
