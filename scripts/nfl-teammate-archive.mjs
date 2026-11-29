// Compact prior-season splits. Keep official offensive snaps beside box-score-style play counts.
export function nflTeammateArchive(schedule,events,players,snapCounts){
  const out={};
  for(const {id,a,h} of schedule){
    const plays=events[id];
    if(!plays?.length)continue;
    for(const team of [a,h]){
      const snaps=(snapCounts[id]?.[team]||[]).filter(r=>r[2]>0);
      if(snaps.length<11)continue;
      const stats={};
      const add=(id,key,value=1)=>{
        if(!id||!['QB','RB','FB','WR','TE'].includes(players[id]?.[1]))return;
        const row=stats[id]??={};
        row[key]=(row[key]||0)+value;
      };
      const first=plays.find(p=>p[8]);
      for(const p of plays){
        if(p[0]===team&&p[1]==='pass'&&!p[28]){
          add(p[10],'pass');
          if(p[15]){add(p[10],'passY',p[2]);add(p[10],'comp');add(p[11],'recY',p[2]);add(p[11],'rec');}
        }
        if(p[0]===team&&p[1]==='run'){add(p[12],'rush');add(p[12],'rushY',p[2]);}
        if(p[8]===team){add(p[9],'td');if(p===first)add(p[9],'first');}
      }
      (out[team]??={})[id]={snaps,stats};
    }
  }
  return out;
}
