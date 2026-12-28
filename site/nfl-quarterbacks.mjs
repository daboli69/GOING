import {mean,total} from './math.mjs';
import {nflName} from './nfl-availability.mjs';
import {isPass,isRush} from './nfl-official.mjs';
import {nflOut} from './nfl-workload.mjs';
import {dateKey} from './ui.mjs';

const roles=['WR','TE','RB'];
const role=pos=>pos==='FB'?'RB':pos;
const unavailable=status=>nflOut(status)||/doubtful/i.test(status||'');
const receivingMarkets=new Set(['Receiving','Receptions']);
export const qbReceiving=stat=>receivingMarkets.has(stat);

// One record per QB/team/game. Only the QB's own throws count toward the receiver split.
export function quarterbackHistory(schedule,events,players){
  const history={};
  for(const game of schedule){
    const passers=new Map(),teamAttempts=new Map(),participation=new Map(),runs=new Map(),qbActions=new Map(),first=new Map();
    const use=(team,id)=>{
      if(players[id]?.[1]!=='QB')return;
      const key=team+'|'+id;
      qbActions.set(key,(qbActions.get(key)||0)+1);
      if(!first.has(team))first.set(team,id);
    };
    for(const p of events[game.id]||[]){
      const [team,type,yards]=p;
      if(team!==game.a&&team!==game.h)continue;
      if(type==='qb_kneel'&&isRush(p)&&players[p[12]]?.[1]==='QB'){
        const key=team+'|'+p[12], line=runs.get(key)||[0,0];
        line[0]++;line[1]+=yards;
        runs.set(key,line);
      }
      if(type==='run'&&isRush(p)){
        if(!participation.has(team))participation.set(team,new Set());
        participation.get(team).add(p[12]);
        if(players[p[12]]?.[1]==='QB'){
          const key=team+'|'+p[12], line=runs.get(key)||[0,0];
          line[0]++;line[1]+=yards;
          runs.set(key,line);
          use(team,p[12]);
        }
      }
      if(!p[10]||!(isPass(p)||type==='pass'&&p[28]))continue;
      use(team,p[10]);
      if(p[28])continue;
      teamAttempts.set(team,(teamAttempts.get(team)||0)+1);
      const key=team+'|'+p[10];
      if(!passers.has(key))passers.set(key,{qb:p[10],team,attempts:0,targets:0,buckets:[0,0,0],lines:{}});
      const row=passers.get(key);
      row.attempts++;
      if(!p[11])continue;
      const receiver=p[11], bucket=roles.indexOf(role(players[receiver]?.[1]));
      if(!participation.has(team))participation.set(team,new Set());
      participation.get(team).add(receiver);
      row.targets++;
      if(bucket>=0)row.buckets[bucket]++;
      const line=row.lines[receiver]??=[0,0,0];
      line[0]++;
      if(p[15]){line[1]++;line[2]+=yards;}
    }
    const teamActions=new Map();
    for(const [key,n] of qbActions){
      const team=key.split('|')[0];
      teamActions.set(team,(teamActions.get(team)||0)+n);
    }
    for(const [key,n] of qbActions){
      const [team,qb]=key.split('|'), home=team===game.h;
      const {attempts=0,targets=0,buckets=[0,0,0],lines={}}=passers.get(key)||{};
      // Find the opening QB in play-by-play. Archived schedule QB labels can disagree with actual participation.
      const started=first.get(team)===qb;
      const rush=started&&n>=18&&n/teamActions.get(team)>=.7?runs.get(key)||[0,0]:null;
      const receiving=attempts>=15&&attempts/teamAttempts.get(team)>=.7;
      if(!rush&&!receiving)continue;
      (history[qb]??=[]).push({id:game.id,date:game.date,team,opp:home?game.a:game.h,home,name:players[qb][0],
        attempts,targets,buckets,lines,touches:[...(participation.get(team)||[])],receiving,rush});
    }
  }
  return history;
}

export function expectedQuarterback({game,team,teamGames,players,report,projections,roster,now}){
  const past=teamGames.slice(-5), opponent=team===game.a?game.h:game.a;
  const injuries=new Map(report.filter(r=>!(Date.parse(r.date)>now)).map(r=>[nflName(r.name),r]));
  const qbs=new Map(players.filter(p=>p.pos==='QB').map(p=>[nflName(p.name),p]));
  for(const [id,[name,pos]] of Object.entries(roster)){
    if(pos==='QB'&&!qbs.has(nflName(name)))qbs.set(nflName(name),{id,name,logs:[]});
  }
  const start=Date.parse(game.iso);
  const active=p=>!unavailable(injuries.get(nflName(p.name))?.status);
  const recent=players.filter(p=>p.pos==='QB').map(p=>({...p,attempts:past.map(id=>p.logs.find(x=>x.game===id)?.pass??0)}));
  const last=[...recent].sort((a,b)=>(b.attempts.at(-1)||0)-(a.attempts.at(-1)||0)).find(p=>p.attempts.at(-1)>=15);
  const out=recent.filter(p=>!active(p)&&p.attempts.some(n=>n>=15));
  const prefix=[game.date,team,opponent].join('|')+'|';
  const fairTime=Number.isFinite(start)&&now<start&&start<=now+8*86400000;
  const projected=Object.entries(fairTime&&projections?.season===Number(game.id.slice(0,4))&&projections?.week===game.week?
    projections.players||{}:{}).flatMap(([key,row])=>{
    if(!key.startsWith(prefix)||row.position!=='QB'||!(row.updated<=now&&now-row.updated<=48*3600000)||!(row.stats?.pass_att>=15))return [];
    const name=key.slice(prefix.length), qb=qbs.get(name), injury=injuries.get(name);
    if(unavailable(injury?.status))return [];
    return [{id:qb?.id,name:qb?.name||row.name||injury?.name,attempts:row.stats.pass_att,updated:row.updated}];
  }).sort((a,b)=>b.attempts-a.attempts);
  const first=projected[0], ambiguous=first&&projected[1]?.attempts>=first.attempts*.8;
  const scheduled=team===game.a?game.aqb:game.hqb;
  const recentDate=now-4*86400000;
  const announced=[...injuries.values()].filter(r=>r.pos==='QB'&&!unavailable(r.status)&&
    Date.parse(r.date)>=recentDate&&Date.parse(r.date)<=now&&start-now<=3*86400000&&
    /\b(?:will start|named (?:the )?starter|(?:set|slated|expected|stage) (?:for .{1,32} )?to start)\b/i.test(r.detail||''));
  const pick=announced.length===1?{...qbs.get(nflName(announced[0].name)),name:announced[0].name,source:'ESPN starter report'}:
    first&&!ambiguous?{...first,source:'RotoWire via Sleeper'}:
    !ambiguous&&scheduled?.[1]&&active({name:scheduled[1]})&&last?.id===scheduled[0]?{id:scheduled[0],name:scheduled[1],source:'nflverse and recent starts'}:
    !ambiguous&&last&&active(last)?{id:last.id,name:last.name,source:'most recent start'}:null;
  const uncertain=!pick||!pick.name||/questionable/i.test(injuries.get(nflName(pick.name))?.status||'');
  const changed=!!(out.length||pick&&last&&nflName(pick.name)!==nflName(last.name)||ambiguous);
  const date=dateKey(new Date(now)), before=date<game.date?date:game.date;
  return {team,opp:opponent,game:game.id,before,name:pick?.name??null,id:pick?.id??null,source:pick?.source??null,
    changed,uncertain,out:out.map(p=>p.name)};
}

export function receiverWithQuarterback(qb,player,history,prior,snapsIn,workloadGames=null){
  const eligible=g=>g.date<qb.before&&g.receiving!==false;
  const series=(history[qb.id]||[]).filter(eligible);
  const past=(prior?.[qb.id]||[]).filter(g=>eligible(g)&&+g.id.slice(0,4)===+qb.game.slice(0,4)-1);
  const games=[...past,...series].filter(g=>g.team===qb.team&&(!workloadGames||workloadGames.has(g.id))).flatMap(g=>{
    const line=g.lines[player.id], snap=snapsIn(g.id,qb.team).find(s=>nflName(s[0])===nflName(player.name));
    if(!line&&!g.touches.includes(player.id)&&!(snap?.[2]>0))return [];
    const [targets,catches,yards]=line||[0,0,0];
    return [{game:g.id,date:g.date,opponent:g.opp,home:g.home,targets,catches,yards,attempts:g.attempts,teamTargets:g.targets}];
  }).sort((a,b)=>a.date.localeCompare(b.date));
  const styles=series.length>=2?series:[...past,...series];
  const allTargets=total(styles,g=>g.targets), byRole=roles.map((pos,i)=>({pos,targets:total(styles,g=>g.buckets[i])}));
  const current=games.filter(g=>g.game.startsWith(qb.game.slice(0,4)+'_'));
  const form=current.length>=2?current:games.slice(-5);
  const formTargets=total(form,g=>g.teamTargets);
  return {...qb,games,form,currentGames:current.length,styleGames:styles.length,styleTargets:allTargets,byRole,
    targetShare:formTargets?total(form,g=>g.targets)/formTargets:null};
}

export function quarterbackProjection(context,stat,baseline){
  if(!context?.changed||context.uncertain||!qbReceiving(stat)||!context.form.length)return baseline;
  const key=stat==='Receiving'?'yards':'catches';
  const split=mean(context.form.slice(-8),g=>g[key]);
  const n=Math.min(context.form.length,8);
  // Small observed splits pull the existing baseline toward this pairing without treating it as a calibrated forecast.
  return baseline==null?split:(baseline*3+split*n)/(3+n);
}

export function starterRushing(qb,teamGames,history,prior){
  if(!qb?.id||qb.uncertain)return null;
  const games=[...(prior?.[qb.id]||[]),...(history[qb.id]||[])].filter(g=>g.date<qb.before&&g.team===qb.team&&Array.isArray(g.rush))
    .sort((a,b)=>a.date.localeCompare(b.date)).slice(-8);
  const lastTeamGames=teamGames.slice(-3);
  const returning=qb.changed||lastTeamGames.length>=3&&!games.some(g=>lastTeamGames.includes(g.id));
  if(!returning&&!games.length)return null;
  return {games,returning,attempts:mean(games,g=>g.rush[0]),yards:mean(games,g=>g.rush[1])};
}
