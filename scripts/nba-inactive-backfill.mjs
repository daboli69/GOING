// Reviewed NBA final scorer reports. ESPN event joins were verified by date, venue teams and final scores.
const verifiedAt='2026-12-11T17:08:04Z';
const inactives=new Map([
  ['401909453',['3995','Jrue Holiday','POR','2026-12-05','MEMPOR']],
  ['401937099',['3934719','OG Anunoby','NY','2026-12-06','WASNYK']],
  ['401937104',['4395625','RJ Barrett','TOR','2026-12-07','CHATOR']],
  ['401937105',['4871145','Josh Giddey','CHI','2026-12-07','BKNCHI']],
  ['401937080',['4065733','Ty Jerome','MEM','2026-12-08','SASMEM']]
]);

export function applyNbaInactiveBackfill({store,changed},now){
  let count=0;
  for(const leg of store.values()){
    if(leg.result||leg.provider!=='DraftKings')continue;
    const evidence=inactives.get(String(leg.game));
    if(!evidence)continue;
    const [player,name,team,date,match]=evidence;
    if(String(leg.player)!==player||leg.name!==name||leg.team!==team||leg.date!==date)continue;
    const ymd=date.replaceAll('-','');
    store.set(leg.k,{...leg,result:'void',value:null,graded:new Date(now).toISOString(),
      resultSource:'NBA official final scorer report · Inactive',
      resultSourceUrl:`https://statsdmz.nba.com/pdfs/${ymd}/${ymd}_${match}.pdf`,
      resultSourceCheckedAt:verifiedAt});
    changed.add(date);
    count++;
  }
  return count;
}
