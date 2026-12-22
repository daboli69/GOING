import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {current as S,dateAdd,dateKey} from '../site/ui.mjs';
import {christmasLadder,routes} from '../site/config.mjs';
import {ladderLegBookAllowed,ladderNbaAlternateQuotes,ladderNbaMainLegs,ladderSuggestionProps,propEvidence,screenedLadderProps} from '../site/christmas-ladder-alts.mjs';
import {legKey} from '../site/parlay-core.mjs';
import {trackerFiles} from '../site/tracker-layout.mjs';
import {readData} from './read-data.mjs';
import {ladderStart,ladderEnd} from '../site/christmas-ladder-core.mjs';
import {parlayData} from '../site/nba.mjs';
import {nflSuggestedData} from '../site/nfl.mjs';
import {nhlLadderProps} from '../site/nhl.mjs';
import {builderLegs,defaults as nbaDefaults,evaluate as evaluateNba,nbaLegEstimate} from '../site/nba-parlay-engine.mjs';
import {defaults as nflDefaults,evaluate as evaluateNfl,markets as nflMarkets,nflBuilderLegs} from '../site/nfl-parlay-engine.mjs';

async function nbaProps(read,day,year,evidence,now,pool,christmas,qualityPool,qualityEvidence){
  const [archive,shots,games,main,alts,exchange,injuries,fanatics]=await Promise.all([
    read(`nba-${year}.json`),read(`nba-shots-${year}.json`),read(`live/slate-nba-${day}.json`),
    read(`live/nba-main-lines-${day}.json`),read(`live/nba-dk-alternate-lines-${day}.json`),
    read(`live/nba-alternate-lines-${day}.json`),read('live/injuries-nba.json'),read('market-watch/ladder-fanatics-nba.json')
  ]);
  if(!archive||!shots||!games?.length||!injuries)return [];
  Object.assign(S,{route:routes.find(r=>r.id==='nba-parlays'),day,data:{...archive,shots},games,odds:main||[],injuries,f:{}});
  const rows=parlayData().rows;
  const cfg={...nbaDefaults,skipTickets:false};
  const suggestions=evaluateNba(rows,cfg,{now}).eligible;
  const mainLegs=ladderNbaMainLegs(suggestions,fanatics,day,now);
  const prices=ladderNbaAlternateQuotes(fanatics,games,[alts,exchange],day,now)
    .map(({id,...quote})=>quote);
  const alternateRows=parlayData(prices).rows;
  const builder=builderLegs(rows,alternateRows,cfg,{
    minPrice:christmasLadder.shortestPrice,maxPrice:10000,now,providers:['DraftKings','Kalshi','Fanatics']
  }).eligible.map(leg=>({...leg,alternate:true,builder:true}));
  const key=leg=>legKey(leg)+'|'+leg.provider;
  const chosen=new Set(builder.map(key));
  const other=evaluateNba(alternateRows,{...cfg,side:'Over',hit:Math.max(cfg.hit,70)},{now}).eligible
    .filter(l=>!chosen.has(key(l))).map(l=>({...l,alternate:true}));
  const allBuilders=builderLegs(rows,parlayData([...(alts??[]),...(exchange??[])]).rows,cfg,{
    minPrice:-500,maxPrice:-150,now
  }).eligible.map(leg=>({...leg,alternate:true,builder:true}));
  const candidates=[...suggestions,...mainLegs,...allBuilders,...builder,...other];
  if(christmas)pool.push(...ladderSuggestionProps(candidates,'nba',nbaLegEstimate));
  qualityPool.push(...ladderSuggestionProps(candidates,'nba',nbaLegEstimate,new Map(),qualityEvidence));
  if(!christmas)return [];
  return [...screenedLadderProps([...mainLegs,...builder],'nba',evidence,now,nbaLegEstimate),
    ...screenedLadderProps(other,'nba',evidence,now)];
}

async function nflProps(read,day,year,evidence,now,pool,christmas,qualityPool,qualityEvidence){
  const schedule=await read('nfl-schedule.json');
  const games=schedule?.filter(g=>g.date===day&&g.sa==null);
  if(!games?.length)return [];
  const [archive,extra,weather,availability,projections,qbHistory,teammateHistory,odds,models,alts]=await Promise.all([
    read(`nfl-${year}.json`),read(`nfl-extra-${year}.json`),read('live/weather-nfl.json'),
    read('live/nfl-availability.json'),read('live/nfl-projections.json'),read(`nfl-qb-history-v2-${year-1}.json`),
    read(`nfl-teammate-history-${year-1}.json`),read('live/odds-nfl.json'),read('models/nfl.json'),read('live/nfl-alternate-lines.json')
  ]);
  if(!archive||!odds?.length)return [];
  Object.assign(S,{route:routes.find(r=>r.id==='nfl-parlays'),day,year,week:games[0].week,games,data:{...archive,schedule},
    extra,weather,injuries:availability?.teams||{},nflAvailability:availability,nflProjections:projections,
    nflQbHistory:qbHistory,nflTeammateHistory:teammateHistory,nflAsOf:now,odds,models,nflAlternates:alts,f:{}});
  const data=nflSuggestedData(),cfg={...nflDefaults,skipTickets:false};
  const main=evaluateNfl(data.rows,{...cfg,stats:nflMarkets},{now}).eligible;
  const allBuilders=nflBuilderLegs(data.alternates,cfg,{minPrice:-500,maxPrice:10000,now}).eligible;
  const fixtures=new Map(games.map(({id,espn,a,h,date,time})=>[id,{espn,a,h,date,time}]));
  if(christmas)pool.push(...ladderSuggestionProps([...main,...allBuilders],'nfl',leg=>leg.chance,fixtures));
  qualityPool.push(...ladderSuggestionProps([...main,...allBuilders],'nfl',leg=>leg.chance,fixtures,qualityEvidence));
  if(!christmas)return [];
  return screenedLadderProps([...main,...allBuilders],'nfl',evidence,now,leg=>leg.chance)
    .map(leg=>({...leg,fixture:fixtures.get(leg.id)}));
}

async function trackerHistory(dir,read,sport,day,now){
  const prefix=sport==='nba'?'parlay-legs':'nfl-parlay-legs';
  const index=await read('tracker/'+prefix+'-index.json');
  const files=trackerFiles(index,prefix)||[];
  const history=[],qualityHistory=[],settlements={};
  const minDay=dateAdd(day,-120);
  for(const file of files){
    const christmasMonth=file.month>=day.slice(0,4)+'-11';
    if(!christmasMonth&&file.month<minDay.slice(0,7))continue;
    for(const row of await readData(join(dir,'tracker',file.file)).catch(()=>null)??[]){
      if(!row.result||!(Date.parse(row.graded)<=now))continue;
      if(christmasMonth&&sport==='nfl'&&row.date>=ladderStart&&row.date<=ladderEnd&&row.k)
        settlements[row.k]={result:row.result,value:row.value,graded:row.graded,resultSource:row.resultSource};
      if(row.date>=day||!['Selected','Eligible'].includes(row.decision))continue;
      const {line,side,tip,capturedAt,observedAt,date,game,stat,result,provider,alternate,form,chance,flags,decision,price,cut}=row;
      const resultRow={line,side,tip,capturedAt,observedAt,date,game,stat,result,provider,alternate,form,chance,flags,decision,price,cut,
        context:sport==='nfl'?{status:row.context?.status,inactivesPosted:row.context?.inactivesPosted,quarterback:row.context?.quarterback}:null};
      if(christmasMonth)history.push(resultRow);
      if(date>=minDay&&Date.parse(tip)<=Date.parse(row.graded)&&
        !flags?.includes('Player injury report unavailable'))qualityHistory.push(resultRow);
    }
  }
  if(sport==='nfl'&&Object.keys(settlements).length)
    await writeFile(join(dir,'tracker','christmas-ladder-nfl-results.json'),JSON.stringify(settlements));
  return {christmas:propEvidence(history,sport),quality:propEvidence(qualityHistory,sport,{includeSlates:true})};
}

async function nhlProps(read,day,year,now){
  const [archive,games,odds,lineups,model]=await Promise.all([read(`nhl-${year}${year+1}.json`),
    read(`live/slate-nhl-${day}.json`),read(`live/odds-nhl-${day}.json`),read(`live/nhl-lineups-${day}.json`),read('nhl-model.json')]);
  if(!archive||!games?.length||!odds?.length)return [];
  Object.assign(S,{route:{sport:'nhl'},today:dateKey(new Date(now)),day,ice:year,data:{...archive,model},games,odds,lineups});
  return nhlLadderProps(now);
}

export async function publishChristmasAlternates(dir,read,now=Date.now()){
  const day=dateKey(new Date(now));
  const christmas=day>=ladderStart&&day<=ladderEnd;
  const [nbaHistory,nflHistory,manifest,schedule]=await Promise.all([
    trackerHistory(dir,read,'nba',day,now),trackerHistory(dir,read,'nfl',day,now),
    read('live/manifest.json'),read('nfl-schedule.json')
  ]);
  const age=now-Date.parse(manifest?.updated);
  const fresh=age>=0&&age<=45*60000, missing=manifest?.missing||[];
  const saved={...S}, year=d=>Number(d.slice(0,4)), month=d=>d.slice(5,7);
  const nbaYear=d=>year(d)+Number(month(d)>='10'), nflYear=d=>year(d)-Number(month(d)<'09');
  const nbaEvidence=nbaHistory.christmas,nflEvidence=nflHistory.christmas;
  const legs=[], pool=[], ladderPool=[];
  try{
    const nbaReady=d=>fresh&&!missing.includes('injuries nba')&&!missing.includes('slate nba '+d);
    const nflReady=fresh&&!missing.includes('injuries nfl');
    const nba=await nbaProps(read,day,nbaYear(day),nbaEvidence,now,pool,christmas,nbaReady(day)?ladderPool:[],nbaHistory.quality);
    const nfl=await nflProps(read,day,nflYear(day),nflEvidence,now,pool,christmas,nflReady?ladderPool:[],nflHistory.quality);
    if(nbaReady(day))legs.push(...nba);
    if(nflReady)legs.push(...nfl);
    const tomorrow=dateAdd(day,1);
    if(nbaReady(tomorrow))await nbaProps(read,tomorrow,nbaYear(tomorrow),{},now,pool,false,ladderPool,nbaHistory.quality);
    if(fresh)for(const date of [day,tomorrow]){
      if(!missing.includes('slate nhl '+date))ladderPool.push(...await nhlProps(read,date,nbaYear(date)-1,now));
    }
    const nflDays=new Set((schedule??[]).filter(g=>g.date>day&&g.date<=dateAdd(day,7)&&g.sa==null).map(g=>g.date));
    if(nflReady)for(const date of nflDays)await nflProps(read,date,nflYear(date),{},now,pool,false,ladderPool,nflHistory.quality);
  }finally{Object.assign(S,saved);}
  await mkdir(join(dir,'tracker'),{recursive:true});
  await writeFile(join(dir,'tracker','going-ladders-props.json'),JSON.stringify({date:day,updated:manifest?.updated??null,pool:ladderPool}));
  if(christmas)await writeFile(join(dir,'tracker','christmas-ladder-alternates.json'),JSON.stringify({date:day,
    legs:legs.filter(leg=>ladderLegBookAllowed(leg.sport,leg)),pool,
    evidence:{nba:Object.keys(nbaEvidence).length,nfl:Object.keys(nflEvidence).length}}));
}
