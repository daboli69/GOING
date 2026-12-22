// Pure helpers for the NHL season archive (scripts/refresh.mjs).

const counts=['gamesPlayed','goals','assists','points','plusMinus','penaltyMinutes','ppGoals','shGoals','gameWinningGoals','otGoals','shots',
  'gamesStarted','wins','losses','otLosses','shotsAgainst','saves','goalsAgainst','shutouts','timeOnIce'];
// Club stats list a traded player once per club. One row per player: counting stats add up, rates are recomputed, and the
// team is the one he played for last.
export function mergeTraded(rows,logs={}){
  const byId=new Map();
  for(const r of rows){const id=String(r.playerId);if(!byId.has(id))byId.set(id,[]);byId.get(id).push(r);}
  return [...byId].map(([id,list])=>{
    if(list.length===1)return list[0];
    const recent=(logs[id]||[]).reduce((a,b)=>!a||b[1]>a[1]?b:a,null)?.[2];
    const base=list.find(r=>r.teamAbbrevs===recent)||list.at(-1),out={...base};
    for(const k of counts)if(list.some(r=>r[k]!=null))out[k]=list.reduce((s,r)=>s+(r[k]||0),0);
    const weighted=(key,by)=>{const w=list.reduce((s,r)=>s+(r[by]||0),0);return w?list.reduce((s,r)=>s+(r[key]||0)*(r[by]||0),0)/w:base[key];};
    if('timeOnIcePerGame' in base)out.timeOnIcePerGame=weighted('timeOnIcePerGame','gamesPlayed');
    if('faceoffWinPct' in base)out.faceoffWinPct=weighted('faceoffWinPct','gamesPlayed');
    if('shootingPct' in base)out.shootingPct=out.shots?out.goals/out.shots:0;
    if('savePct' in base){
      out.savePct=out.shotsAgainst?out.saves/out.shotsAgainst:base.savePct;
      out.goalsAgainstAverage=out.timeOnIce?out.goalsAgainst*3600/out.timeOnIce:base.goalsAgainstAverage;
    }
    return out;
  });
}

// [away power-play goals, away chances, home goals, home chances] from the league's game summary ("1/3").
export function specialTeams(rail){
  const row=rail?.teamGameStats?.find(x=>x.category==='powerPlay');
  const read=v=>{const m=/^(\d+)\/(\d+)$/.exec(String(v??''));return m?[+m[1],+m[2]]:null;};
  const a=read(row?.awayValue),h=read(row?.homeValue);
  return a&&h?[...a,...h]:null;
}
