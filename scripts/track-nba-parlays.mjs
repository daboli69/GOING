// Shares the public dashboard inputs and the existing Pages tracker branch.
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {current as S,dateKey,dateAdd} from '../site/ui.mjs';
import {loadNbaFinals} from './nba-finals.mjs';
import {gradeNbaPropSettlement,loadNbaPropSettlements} from './nba-prop-settlement.mjs';
import {parlayData} from '../site/nba.mjs';
import {captureLegs,reconcileNbaParlayLeg,observeLeg} from '../site/nba-parlay-tracking.mjs';
import {confirmedBacklog} from './health.mjs';
import {defaults,nbaLegEstimate,nbaTicketRank} from '../site/nba-parlay-engine.mjs';
import {appendRevision,menuRevision} from '../site/decision-archive.mjs';
import {readLegTracker,saveLegTracker} from './leg-tracker-storage.mjs';
import {applyNbaInactiveBackfill,correctNbaInactiveProvenance,absentSource,voidAbsentPlayer} from './nba-inactive-backfill.mjs';
import {seasonFor} from '../site/season.mjs';

const data=fileURLToPath(new URL('../site/data/',import.meta.url)), out=join(data,'tracker');
const now=Date.parse(process.env.TRACK_NOW||'')||Date.now(), today=dateKey(new Date(now));
const read=name=>readFile(join(data,name),'utf8').then(JSON.parse).catch(()=>null);
await mkdir(out,{recursive:true});
const state=await readLegTracker(out);
const {store,changed,previous}=state;

const archives=new Map(), coverage={};
for(const date of [today,dateAdd(today,1)]){
  const year=seasonFor('nba',date);
  if(!archives.has(year))archives.set(year,Promise.all([read(`nba-${year}.json`),read(`nba-shots-${year}.json`)]));
  const [[archive,shots],games,main,alternates,milestones,injuries]=await Promise.all([archives.get(year),read(`live/slate-nba-${date}.json`),
    read(`live/nba-main-lines-${date}.json`),read(`live/nba-alternate-lines-${date}.json`),read(`live/nba-dk-alternate-lines-${date}.json`),
    read('live/injuries-nba.json')]);
  coverage[date]={games:games?.length??null,prices:(main||alternates)?(main?.length||0)+(alternates?.length||0)+(milestones?.length||0):null,
    legs:0,archive:!!archive};
  if(!archive||!games?.length||!(main?.length||alternates?.length))continue;
  Object.assign(S,{route:{sport:'nba'},day:date,data:{...archive,shots:shots||{}},games,odds:main||[],injuries:injuries||{},
    f:{...S.f,nbaPriceBoard:{comparisonQuotes:alternates||[]}}});
  const official=parlayData().rows;
  const playerMarket=r=>[r.game.id,r.player.id,r.stat].join('|');
  const lines=new Map(official.filter(r=>r.quote.provider==='DraftKings').map(r=>[playerMarket(r),r.quote.line]));
  const easier=milestones?.length?parlayData(milestones).rows.filter(r=>r.quote.provider==='DraftKings'&&
    r.quote.milestone===r.quote.line+.5&&r.quote.line<lines.get(playerMarket(r))):[];
  const mainLegs=captureLegs(official,official,now);
  const legs=[...mainLegs,...captureLegs(alternates?.length?parlayData(alternates).rows:[],[],now),
    ...captureLegs(easier,[],now)];
  await recordDecisions(date,mainLegs.filter(leg=>leg.provider==='DraftKings'&&!leg.alternate));
  coverage[date].legs=legs.length;
  for(const leg of legs){observeLeg(store,leg);changed.add(leg.date);}
}

// Pregame decision archive: the default Suggested Parlays menu for each slate, appended when it changes.
async function recordDecisions(date,menu){
  if(!menu.length)return;
  const file=join(out,`nba-decisions-${date}.json`);
  const log=await readFile(file,'utf8').then(JSON.parse).catch(()=>null);
  const policy={id:'nba-suggested-parlays-default',rank:'window-then-estimate',estimate:'market-logit-minus-0.05',
    settings:{legs:defaults.legs,side:defaults.side,hit:defaults.hit,sample:defaults.sample,spread:defaults.spread,perGame:defaults.perGame}};
  const next=appendRevision(log,menuRevision(menu,{now,policy,score:leg=>({estimate:nbaLegEstimate(leg),rank:nbaTicketRank(leg)})}));
  if(next===log)return;
  await writeFile(file+'.tmp',JSON.stringify(next));await rename(file+'.tmp',file);
}

const hourMs=3600000, weekMs=7*24*hourMs;
const checks={}, candidates=new Map();
for(const leg of store.values()){
  const tip=Date.parse(leg.tip), age=now-tip;
  if(!Number.isFinite(age)||age<2*hourMs)continue;
  if(age<weekMs&&previous?.finalChecks?.[leg.game])checks[leg.game]=previous.finalChecks[leg.game];
  if(age>=weekMs&&(leg.result||Number(leg.game.slice(-3))%24!==Math.floor(now/hourMs)%24))continue;
  const group=candidates.get(leg.game)||[];
  group.push(leg);
  candidates.set(leg.game,group);
}
// Give recent games a fresh box score at least hourly as capacity permits. Serve never-checked games first.
const dueAt=([game,legs])=>{
  const check=checks[game];
  if(check?.confirmed&&!check.settlementChecked&&legs.some(leg=>!leg.result&&leg.provider==='Kalshi'))return 0;
  return check?.checkedAt??0;
};
const games=[...candidates].filter(game=>now-dueAt(game)>=hourMs).sort((a,b)=>dueAt(a)-dueAt(b)).slice(0,32);
const finals=await loadNbaFinals(games.map(([game])=>game),{refresh:true});
const unresolved=[];
let absent=0;
for(const [game,legs] of games){
  const box=finals.get(game);
  if(now-Date.parse(legs[0].tip)<weekMs)checks[game]={...checks[game],checkedAt:now,confirmed:!!box||!!checks[game]?.confirmed};
  for(const leg of legs){
    const updated=voidAbsentPlayer(reconcileNbaParlayLeg(leg,box,now),box,now);
    if(updated.resultSource===absentSource&&leg.resultSource!==absentSource)absent++;
    if(updated!==leg){store.set(leg.k,updated);changed.add(leg.date);}
    if(box&&!updated.result&&updated.provider==='Kalshi')unresolved.push(updated);
  }
}
const {settlements,failed}=await loadNbaPropSettlements(unresolved,finals);
let marketGrades=0;
for(const leg of unresolved){
  if(checks[leg.game])checks[leg.game].settlementChecked=!failed.has(leg.game);
  const updated=gradeNbaPropSettlement(leg,settlements,now);
  if(updated===leg)continue;
  store.set(leg.k,updated);
  changed.add(leg.date);
  marketGrades++;
}
const inactiveGrades=applyNbaInactiveBackfill(state,now);
const provenanceFixes=correctNbaInactiveProvenance(state,now);
const gradingBacklog=confirmedBacklog([...store.values()].filter(leg=>!leg.result),leg=>checks[leg.game]?.confirmed,now,30);

await saveLegTracker(out,state,{updated:new Date(now).toISOString(),coverage,filters:defaults,finalChecks:checks,gradingBacklog});
console.log(`NBA parlay tracker: ${store.size} distinct legs, ${games.length} final box scores checked, ${marketGrades} legs graded from finalized Kalshi contracts.`);
if(provenanceFixes)console.log(`NBA parlay tracker: ${provenanceFixes} inactive-void check times corrected (see each leg's corrections).`);
if(inactiveGrades)console.log(`NBA parlay tracker: ${inactiveGrades} DraftKings legs voided from verified NBA inactive reports.`);
if(absent)console.log(`NBA parlay tracker: ${absent} DraftKings legs voided because the player is not in the complete final box score.`);
if(failed.size)console.log(`NBA prop settlements: lookup incomplete for ${failed.size} games. Pending legs will retry on the next refresh.`);
