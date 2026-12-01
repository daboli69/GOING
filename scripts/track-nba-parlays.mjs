// Shares the public dashboard inputs and the existing Pages tracker branch.
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {current as S,dateKey,dateAdd} from '../site/ui.mjs';
import {loadNbaFinals} from './nba-finals.mjs';
import {gradeNbaPropSettlement,loadNbaPropSettlements} from './nba-prop-settlement.mjs';
import {parlayData} from '../site/nba.mjs';
import {captureLegs,reconcileNbaParlayLeg,observeLeg} from '../site/nba-parlay-tracking.mjs';
import {confirmedBacklog} from './health.mjs';
import {defaults} from '../site/nba-parlay-engine.mjs';
import {readNbaTracker,saveNbaTracker} from './nba-tracker-storage.mjs';
import {approvedNbaPrices,joinNbaBookQuotes,nbaBooks} from '../site/nba-sportsbooks.mjs';

const data=fileURLToPath(new URL('../site/data/',import.meta.url)), out=join(data,'tracker');
const now=Date.parse(process.env.TRACK_NOW||'')||Date.now(), today=dateKey(new Date(now));
const read=name=>readFile(join(data,name),'utf8').then(JSON.parse).catch(()=>null);
await mkdir(out,{recursive:true});
const state=await readNbaTracker(out);
const {store,changed,previous}=state;

const archives=new Map(), coverage={};
for(const date of [today,dateAdd(today,1)]){
  const year=+date.slice(0,4)+(date.slice(5,7)>='10');
  if(!archives.has(year))archives.set(year,Promise.all([read(`nba-${year}.json`),read(`nba-shots-${year}.json`)]));
  const [[archive,shots],games,main,alternates,milestones,injuries,bookSnapshot]=await Promise.all([archives.get(year),read(`live/slate-nba-${date}.json`),
    read(`live/nba-main-lines-${date}.json`),read(`live/nba-alternate-lines-${date}.json`),read(`live/nba-dk-alternate-lines-${date}.json`),
    read('live/injuries-nba.json'),read(`live/nba-sportsbooks-${date}.json`)]);
  const approved=Object.fromEntries(nbaBooks.map(book=>[book,approvedNbaPrices(bookSnapshot,book,date,games||[],now)]));
  const dk=approved.DraftKings, fanatics=approved.Fanatics;
  const dkMain=joinNbaBookQuotes(main||[],dk.main), dkAlts=joinNbaBookQuotes(milestones||[],dk.alternates);
  coverage[date]={games:games?.length??null,prices:(main||alternates)?(main?.length||0)+(alternates?.length||0)+(milestones?.length||0):null,
    legs:0,archive:!!archive};
  if(!archive||!games?.length||!(dkMain.length||fanatics.main.length||alternates?.length))continue;
  Object.assign(S,{route:{sport:'nba'},day:date,data:{...archive,shots:shots||{}},games,odds:dkMain,injuries:injuries||{}});
  const playerMarket=r=>[r.game.id,r.player.id,r.stat].join('|');
  const legs=Object.entries({DraftKings:{main:dkMain,alternates:dkAlts},Fanatics:fanatics}).flatMap(([book,board])=>{
    if(!board.main.length)return [];
    const official=parlayData(board.main).rows;
    const lines=new Map(official.map(r=>[playerMarket(r),r.quote.line]));
    const easier=board.alternates.length?parlayData(board.alternates).rows.filter(r=>r.quote.provider===book&&
      r.quote.milestone===r.quote.line+.5&&r.quote.line<lines.get(playerMarket(r))):[];
    return [...captureLegs(official,official,now),...captureLegs(easier,[],now)];
  });
  if(alternates?.length)legs.push(...captureLegs(parlayData(alternates).rows,[],now));
  coverage[date].legs=legs.length;
  for(const leg of legs){observeLeg(store,leg);changed.add(leg.date);}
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
for(const [game,legs] of games){
  const box=finals.get(game);
  if(now-Date.parse(legs[0].tip)<weekMs)checks[game]={...checks[game],checkedAt:now,confirmed:!!box||!!checks[game]?.confirmed};
  for(const leg of legs){
    const updated=reconcileNbaParlayLeg(leg,box,now);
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
const gradingBacklog=confirmedBacklog([...store.values()],leg=>!leg.result&&checks[leg.game]?.confirmed,now);

await saveNbaTracker(out,state,{updated:new Date(now).toISOString(),coverage,filters:defaults,finalChecks:checks,gradingBacklog});
console.log(`NBA parlay tracker: ${store.size} distinct legs, ${games.length} final box scores checked, ${marketGrades} legs graded from finalized Kalshi contracts.`);
if(failed.size)console.log(`NBA prop settlements: lookup incomplete for ${failed.size} games. Pending legs will retry on the next refresh.`);
