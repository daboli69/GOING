import {parseNflFinal} from '../site/nfl-finals.mjs';
export {gradeTdBoard,nflBoxGrade,parseNflFinal} from '../site/nfl-finals.mjs';

const root='https://site.web.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=';

export async function loadNflFinals(schedule,ids){
  const games=schedule.filter(g=>ids.has(g.id)&&/^\d+$/.test(g.espn||''));
  const boxes=new Map();
  for(let i=0;i<games.length;i+=5)await Promise.all(games.slice(i,i+5).map(async g=>{
    try{
      const r=await fetch(root+g.espn,{signal:AbortSignal.timeout(6500)});
      const result=r.ok?parseNflFinal(await r.json(),g):null;
      if(result)boxes.set(g.id,result);
    }catch{}
  }));
  return boxes;
}
