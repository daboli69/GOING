import {box,dateLabel,empty,esc,grid,round,ordinal,select,table,tile,teamBanner,teamName,tools} from './ui.mjs';
import {defenseGroups,defenseTargets,topDefenseTargets} from './nfl-defense-targets.mjs';

let memo;
const options=[['top','Top targets'],['all','All angles'],...defenseGroups.map(g=>[g.key,g.label])];

// One row an angle. Green is a lot allowed, which helps the offense.
function angles(rows){
  return table(['Target','Rank','Season','Last 3','League'],rows.map(row=>{
    const {rank}=row, n=v=>v==null?'—':round(v,row.stat==='efficiency'?2:1), t=rank?((rank.rank+rank.end)/2-1)/(rank.total-1):null;
    const shade=(v,x)=>x==null||v==null?n(v):tile(n(v),v,x), form=row.recent==null||!(row.league>0)?null:.5+(row.recent/row.league-1);
    return [`<span class="target-name"><b>${esc(row.label)}</b><small>${esc(row.title)}</small></span>`,rank?tile(ordinal(rank.rank),rank.rank,t):'—',shade(row.season,t),{...asCell(shade(row.recent,form)),title:'Last '+row.recentGames+' games'},n(row.league)];
  }),{cls:'compact tiles board-teams matchup targets',wrap:'fit'});
}
const asCell=x=>typeof x==='object'?x:{html:x};
function matchupSide(data,defense,offense,view){
  const info=data.teams.get(defense);
  let details;
  if(!info)details=empty('No completed games in the play-by-play archive for this defense.');
  else if(view==='top'){
    const top=topDefenseTargets(info.angles);
    details=top.length?angles(top):
      empty('No high-allowance angles with enough league coverage. Choose a position to see the recorded splits.');
  }else{
    details=defenseGroups.filter(g=>view==='all'||g.key===view).map(g=>`<section class="nfl-angle-group">
      <h4>${esc(g.label)}</h4>${angles(info.angles.filter(row=>row.group===g.key))}</section>`).join('');
  }
  const count=info?` · ${info.games} ${info.games===1?'game':'games'} in archive`:'';
  return `<article class="nfl-defense-side">
    ${teamBanner(defense,'Defense')}
    <p class="subtle">${esc(teamName(offense))} offense${count}</p>
    ${details}
  </article>`;
}

export function previewDefense(archive,game){
  const key=game.id.slice(0,4)+'|'+game.date;
  if(!memo||memo.archive!==archive||memo.key!==key)memo={archive,key,data:defenseTargets(archive,game)};
  return memo.data;
}
export function defenseTargetsPanel(archive,game,view='top'){
  const data=previewDefense(archive,game);
  const last=data.latest?'Play-by-play through '+dateLabel(data.latest,true)+'. ':'';
  return box('Defense Targets',tools(select('Position or angle','nflDefenseGroup',options))+
    `<p class="subtle">${esc(last)}Per game unless the row says otherwise. Green means the defense allows a lot, red very little. 1st allows the least.</p>`+
    grid(2,[matchupSide(data,game.h,game.a,view),matchupSide(data,game.a,game.h,view)],'nfl-defense-targets')+
    '<details class="details nfl-angle-method"><summary>How these angles are ranked</summary><p class="subtle">Season averages use completed games in the play-by-play archive dated before this matchup. A defense needs four games to earn a rank. Per-opportunity averages also need enough attempts or targets. The league average uses ranked defenses.</p><p class="subtle">Slot and outside WR labels are estimated from where receivers were targeted and how far those throws traveled. WRs with insufficient role data still count in All WRs. QB rushing includes scrambles and designed runs. Sacks, kneels and spikes are excluded.</p></details>',
    'These are defensive allowances by role. Check workload and the line for any individual player.', 'nfl-defense-panel');
}
