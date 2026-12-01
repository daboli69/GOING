import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {current as S,dateAdd,dateKey} from '../site/ui.mjs';
import {christmasLadder,routes} from '../site/config.mjs';
import {propEvidence,screenedLadderProps} from '../site/christmas-ladder-alts.mjs';
import {trackerFiles} from '../site/tracker-layout.mjs';
import {ladderStart,ladderEnd} from '../site/christmas-ladder-core.mjs';
import {parlayData} from '../site/nba.mjs';
import {nflParlayData} from '../site/nfl.mjs';
import {builderLegs,defaults as nbaDefaults,evaluate as evaluateNba} from '../site/nba-parlay-engine.mjs';
import {defaults as nflDefaults,evaluate as evaluateNfl} from '../site/nfl-parlay-engine.mjs';
import {approvedNbaPrices,joinNbaBookQuotes} from '../site/nba-sportsbooks.mjs';

async function nbaProps(read,day,year,evidence,now){
  const [archive,shots,games,main,alts,exchange,injuries,bookSnapshot]=await Promise.all([
    read(`nba-${year+1}.json`),read(`nba-shots-${year+1}.json`),read(`live/slate-nba-${day}.json`),
    read(`live/nba-main-lines-${day}.json`),read(`live/nba-dk-alternate-lines-${day}.json`),
    read(`live/nba-alternate-lines-${day}.json`),read('live/injuries-nba.json'),read(`live/nba-sportsbooks-${day}.json`)
  ]);
  if(!archive||!shots||!games?.length||!injuries)return [];
  Object.assign(S,{route:routes.find(r=>r.id==='nba-parlays'),day,data:{...archive,shots},games,injuries,f:{}});
  const cfg={...nbaDefaults,skipTickets:false};
  const dk=approvedNbaPrices(bookSnapshot,'DraftKings',day,games,now);
  const fanatics=approvedNbaPrices(bookSnapshot,'Fanatics',day,games,now);
  const boards=[
    {main:joinNbaBookQuotes(main||[],dk.main),alternates:[...joinNbaBookQuotes(alts||[],dk.alternates),...(exchange||[])]},
    fanatics
  ];
  return boards.flatMap(board=>{
    if(!board.main.length)return [];
    S.odds=board.main;
    const rows=parlayData().rows;
    const mainLegs=evaluateNba(rows,cfg,{now}).eligible;
    const alternateLegs=builderLegs(rows,parlayData(board.alternates).rows,cfg,
      {minPrice:christmasLadder.shortestPrice,maxPrice:-100,now}).eligible.map(leg=>({...leg,alternate:true}));
    return screenedLadderProps([...mainLegs,...alternateLegs],'nba',evidence,now);
  });
}

async function nflProps(read,day,year,evidence,now){
  if(!Object.keys(evidence).length)return [];
  const schedule=await read('nfl-schedule.json');
  const games=schedule?.filter(g=>g.date===day&&g.sa==null);
  if(!games?.length)return [];
  const [archive,extra,weather,availability,projections,qbHistory,teammateHistory,odds,models]=await Promise.all([
    read(`nfl-${year}.json`),read(`nfl-extra-${year}.json`),read('live/weather-nfl.json'),
    read('live/nfl-availability.json'),read('live/nfl-projections.json'),read(`nfl-qb-history-v2-${year-1}.json`),
    read(`nfl-teammate-history-${year-1}.json`),read('live/odds-nfl.json'),read('models/nfl.json')
  ]);
  if(!archive||!extra||!availability||!qbHistory||!teammateHistory||!odds?.length)return [];
  Object.assign(S,{route:routes.find(r=>r.id==='nfl-parlays'),day,year,week:games[0].week,games,data:{...archive,schedule},
    extra,weather,injuries:availability.teams||{},nflAvailability:availability,nflProjections:projections,
    nflQbHistory:qbHistory,nflTeammateHistory:teammateHistory,nflAsOf:now,odds,models,f:{}});
  const {eligible}=evaluateNfl(nflParlayData().rows,{...nflDefaults,skipTickets:false},{now});
  return screenedLadderProps(eligible,'nfl',evidence,now);
}

async function trackerHistory(dir,read,sport,day,now){
  const prefix=sport==='nba'?'parlay-legs':'nfl-parlay-legs';
  const index=await read('tracker/'+prefix+'-index.json');
  const files=trackerFiles(index,prefix)||[];
  const history=[], settlements={};
  for(const file of files){
    if(file.month<day.slice(0,4)+'-11')continue;
    for(const row of await read('tracker/'+file.path+'.json')??[]){
      if(!row.result||!(Date.parse(row.graded)<=now))continue;
      if(sport==='nfl'&&row.date>=ladderStart&&row.date<=ladderEnd&&row.k)
        settlements[row.k]={result:row.result,value:row.value};
      if(row.date>=day||!['Selected','Eligible'].includes(row.decision))continue;
      const {line,side,tip,capturedAt,observedAt,date,game,stat,result,provider,alternate,form,chance,flags,decision,price,cut}=row;
      history.push({line,side,tip,capturedAt,observedAt,date,game,stat,result,provider,alternate,form,chance,flags,decision,price,cut,
        context:sport==='nfl'?{status:row.context?.status,inactivesPosted:row.context?.inactivesPosted,quarterback:row.context?.quarterback}:null});
    }
  }
  if(sport==='nfl'&&Object.keys(settlements).length)
    await writeFile(join(dir,'tracker','christmas-ladder-nfl-results.json'),JSON.stringify(settlements));
  return propEvidence(history,sport);
}

export async function publishChristmasAlternates(dir,read,now=Date.now()){
  const day=dateKey(new Date(now));
  if(day<ladderStart||day>dateAdd(ladderEnd,7))return;
  const [nbaEvidence,nflEvidence,manifest]=await Promise.all([
    day<=ladderEnd?trackerHistory(dir,read,'nba',day,now):{},
    trackerHistory(dir,read,'nfl',day,now),read('live/manifest.json')
  ]);
  if(day>ladderEnd)return;
  const age=now-Date.parse(manifest?.updated);
  const fresh=age>=0&&age<=45*60000, missing=manifest?.missing||[];
  const saved={...S}, year=Number(day.slice(0,4));
  const legs=[];
  try{
    if(fresh&&!missing.includes('injuries nba')&&!missing.includes('slate nba '+day)&&Object.keys(nbaEvidence).length)
      legs.push(...await nbaProps(read,day,year,nbaEvidence,now));
    if(fresh&&!missing.includes('injuries nfl'))
      legs.push(...await nflProps(read,day,year,nflEvidence,now));
  }finally{Object.assign(S,saved);}
  await writeFile(join(dir,'tracker','christmas-ladder-alternates.json'),JSON.stringify({date:day,legs,
    evidence:{nba:Object.keys(nbaEvidence).length,nfl:Object.keys(nflEvidence).length}}));
}
