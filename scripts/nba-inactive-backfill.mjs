// Reviewed NBA final scorer reports. Each entry is one player the official report lists as Inactive. ESPN event joins
// were verified by date, home and away teams and final score before an entry was added. Add entries only from the
// official report; a player missing from the ESPN box score is not enough on its own.
// [ESPN game, ESPN player id, name, team, slate date (ET), report code AWAYHOME, checked at]
// "checked at" is when the official report was downloaded for review (the saved file's time), never an estimate.
const reports=[
  ['401909453','3995','Jrue Holiday','POR','2026-12-05','MEMPOR','2026-12-11T17:08:04Z'],
  ['401937099','3934719','OG Anunoby','NY','2026-12-06','WASNYK','2026-12-11T17:08:04Z'],
  ['401937104','4395625','RJ Barrett','TOR','2026-12-07','CHATOR','2026-12-11T17:08:04Z'],
  ['401937105','4871145','Josh Giddey','CHI','2026-12-07','BKNCHI','2026-12-11T17:08:04Z'],
  ['401937080','4065733','Ty Jerome','MEM','2026-12-08','SASMEM','2026-12-11T17:08:04Z'],
  // Final 131-119 MIN at PHX; report lists "Shannon Jr (Injury/Illness - Left Wrist Contusion)".
  ['401910095','4432847','Terrence Shannon Jr.','MIN','2026-12-12','MINPHX','2026-12-14T14:34:02Z'],
  // Final 115-105 BOS at BKN; report lists "Celtics - George (Rest), Pritchard, Queta (Rest)".
  ['401910098','4251','Paul George','BOS','2026-12-13','BOSBKN','2026-12-14T14:33:55Z'],
  ['401910098','4066354','Payton Pritchard','BOS','2026-12-13','BOSBKN','2026-12-14T14:33:55Z'],
  ['401910098','4397424','Neemias Queta','BOS','2026-12-13','BOSBKN','2026-12-14T14:33:55Z'],
  // Final 111-106 (OT) SA over LAC; report lists "Spurs - ... Harper (Injury/Illness - Right Ankle Soreness)".
  ['401910102','5037871','Dylan Harper','SA','2026-12-13','LACSAS','2026-12-14T14:33:55Z'],
  // Final 122-110 NO at SAC; report lists "Kings - ... Murray (Injury/Illness - Left Ankle Injury Management)".
  ['401910103','4594327','Keegan Murray','SAC','2026-12-13','NOPSAC','2026-12-14T14:33:55Z']
];
const inactives=new Map(reports.map(r=>[r[0]+'|'+r[1],r]));

// Corrects the stored check time on legs this list already voided, without changing the result. Each change is
// appended to the leg's corrections, so the original value stays visible. Used once for the 96 legs voided on
// 2026-12-14, whose check time had been entered as an estimate (15:05:00Z) later than their grade (14:39Z).
export function correctNbaInactiveProvenance({store,changed},now){
  let count=0;
  for(const leg of store.values()){
    if(leg.result!=='void'||leg.resultSource!=='NBA official final scorer report · Inactive')continue;
    const evidence=inactives.get(String(leg.game)+'|'+String(leg.player));
    if(!evidence||leg.name!==evidence[2]||leg.date!==evidence[4])continue;
    const checkedAt=evidence[6];
    if(leg.resultSourceCheckedAt===checkedAt)continue;
    const correction={field:'resultSourceCheckedAt',from:leg.resultSourceCheckedAt??null,to:checkedAt,
      at:new Date(now).toISOString(),reason:'Check time replaced with the official report download time'};
    store.set(leg.k,{...leg,resultSourceCheckedAt:checkedAt,corrections:[...(leg.corrections||[]),correction]});
    changed.add(leg.date);
    count++;
  }
  return count;
}

// The rule that replaced typing players into this list: a day after tip-off, a DraftKings leg on someone missing from the complete
// box score is void. ESPN lists everyone who dressed, so he was inactive. Kalshi legs wait for their contract instead.
export const absentSource='Not in the final box score';
export function voidAbsentPlayer(leg,box,now){
  if(leg.result||leg.provider!=='DraftKings'||!(now-Date.parse(leg.tip)>24*3600000)||!(box?.players?.size>=16))return leg;
  if(leg.team!==box.a&&leg.team!==box.h||box.players.has(String(leg.player)))return leg;
  return {...leg,result:'void',value:null,graded:new Date(now).toISOString(),resultSource:absentSource};
}

export function applyNbaInactiveBackfill({store,changed},now){
  let count=0;
  for(const leg of store.values()){
    if(leg.result||leg.provider!=='DraftKings')continue;
    const evidence=inactives.get(String(leg.game)+'|'+String(leg.player));
    if(!evidence)continue;
    const [,,name,team,date,match,checkedAt]=evidence;
    if(leg.name!==name||leg.team!==team||leg.date!==date)continue;
    const ymd=date.replaceAll('-','');
    store.set(leg.k,{...leg,result:'void',value:null,graded:new Date(now).toISOString(),
      resultSource:'NBA official final scorer report · Inactive',
      resultSourceUrl:`https://statsdmz.nba.com/pdfs/${ymd}/${ymd}_${match}.pdf`,
      resultSourceCheckedAt:checkedAt});
    changed.add(date);
    count++;
  }
  return count;
}
