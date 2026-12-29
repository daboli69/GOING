// GOING LONG: who absorbs an injured player's work, and how each offense spreads its targets by position.
// Pure functions over the season's player logs ({game,targets,rush,pass,...} per game), so they are easy to test.
import {mean} from './math.mjs';

// The opportunity that matters for each position: targets for receivers, carries for backs, dropbacks for quarterbacks.
export const opportunity=pos=>pos==='QB'?'pass':pos==='RB'?'rush':'targets';
const label={targets:'target share',rush:'carry share',pass:'pass attempts'};
const played=(log,key)=>log&&(log.targets+log.rush+log.pass)>0;

// Shares of the team's targets, carries or attempts in games the absent player played and in games he missed.
// clarity: 'clear' when one teammate took at least half of his share, 'spread' when it scattered, 'projected' when
// there are fewer than two games without him (the position depth chart is the only guide then).
export function whoGetsWork(absent,players,teamGames,{minGames=2}={}){
  const key=opportunity(absent.pos);
  const logOf=(p,id)=>p.logs.find(l=>l.game===id);
  const teamTotal=id=>players.reduce((a,p)=>a+(logOf(p,id)?.[key]||0),0);
  const first=teamGames.findIndex(id=>played(logOf(absent,id)));
  const withGames=teamGames.filter(id=>played(logOf(absent,id))&&teamTotal(id)>0);
  const withoutGames=teamGames.filter((id,i)=>!played(logOf(absent,id))&&(first<0||i>first)&&teamTotal(id)>0);
  const share=(p,ids)=>{
    const list=ids.filter(id=>played(logOf(p,id)));
    return list.length?mean(list.map(id=>(logOf(p,id)?.[key]||0)/teamTotal(id))):null;
  };
  const absentShare=share(absent,withGames)??0;
  const mates=players.filter(p=>p.id!==absent.id&&p.logs.some(l=>(l[key]||0)>0));
  let gainers;
  if(withoutGames.length>=minGames){
    gainers=mates.map(p=>{
      const a=share(p,withGames)??0,b=share(p,withoutGames);
      return b==null?null:{id:p.id,name:p.name,pos:p.pos,with:a,without:b,delta:b-a,games:withoutGames.filter(id=>played(logOf(p,id))).length};
    }).filter(g=>g&&g.delta>.02).sort((x,y)=>y.delta-x.delta).slice(0,4);
  }else{
    // No real sample: the next player at the same position by share is the expected replacement.
    gainers=mates.filter(p=>p.pos===absent.pos).map(p=>({id:p.id,name:p.name,pos:p.pos,with:share(p,withGames)??0,without:null,delta:null,games:0}))
      .sort((x,y)=>y.with-x.with).slice(0,absent.pos==='QB'||absent.pos==='RB'?1:3);
  }
  const top=gainers[0];
  const known=withGames.length>=3;   // a share from one or two games says more about those games than about him
  const clarity=withoutGames.length<minGames?'projected':top&&absentShare>0&&top.delta>=absentShare*.5?'clear':'spread';
  return {absent:{id:absent.id,name:absent.name,pos:absent.pos,share:known?absentShare:null},key,unit:label[key],
    withN:withGames.length,withoutN:withoutGames.length,gainers,clarity,note:positionNote(absent.pos,clarity,top)};
}
// How predictable the hand-off usually is at each position.
export function positionNote(pos,clarity,top){
  if(clarity==='clear')return top.name+' took most of the work in games without him.';
  if(clarity==='spread')return 'The work spread across several players in games without him.';
  if(pos==='QB')return top?'One backup: '+top.name+' takes the dropbacks.':'One backup takes the dropbacks.';
  if(pos==='RB')return top?top.name+' is next by carries; backfield work usually goes mostly to the RB2.':'Backfield work usually goes mostly to the RB2.';
  if(pos==='TE')return 'No games without him yet. TE targets often split between the TE2 and the slot.';
  return 'No games without him yet. WR1 targets usually spread across the other receivers, the TE and backs.';
}

// Share of each team's targets that go to WRs, TEs and RBs this season, with the league average.
export function targetMix(byTeam){
  const mix={};
  for(const [t,players] of byTeam){
    const sum={WR:0,TE:0,RB:0};
    for(const p of players){const pos=p.pos==='FB'?'RB':p.pos;if(sum[pos]!=null)sum[pos]+=p.logs.reduce((a,l)=>a+(l.targets||0),0);}
    const all=sum.WR+sum.TE+sum.RB;
    if(all)mix[t]={WR:sum.WR/all,TE:sum.TE/all,RB:sum.RB/all};
  }
  const teams=Object.values(mix);
  const league=teams.length?{WR:mean(teams,x=>x.WR),TE:mean(teams,x=>x.TE),RB:mean(teams,x=>x.RB)}:null;
  return {mix,league};
}
