// Keep the original shot indices used by team stats, player types and assist research.
const shotColumns=new Set([0,1,2,5,6,7,8,11]);

// The pages count shots, they never read them in order, and sorted shots download far smaller. The team that shot first stays first.
const shotOrder=(a,b)=>a[0]-b[0]||String(a[8]).localeCompare(String(b[8]))||a[6]-b[6]||a[7]-b[7]||(a[11]??2)-(b[11]??2)||a[5]-b[5];
const sorted=rows=>[...rows].sort((a,b)=>(b[1]===rows[0][1])-(a[1]===rows[0][1])||shotOrder(a,b));

export function compactNbaParlays({teams,players,pg,tg,assists,dates,first,roster},shots){
  const gameDates={...dates};
  for(const [id,game] of Object.entries(first||{}))gameDates[id] ||= game.date;
  return {teams,players,pg,tg,assists,dates:gameDates,...(roster?{roster}:{}),
    shots:Object.fromEntries(Object.entries(shots).map(([id,rows])=>[id,
      sorted(rows).map(row=>row.map((value,i)=>shotColumns.has(i)?value:null))]))};
}
