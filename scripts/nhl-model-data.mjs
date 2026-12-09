// GOING GOAL v2 state: replays NHL daily player reports (skater summary, skater time on ice, goalie summary)
// from the seed (built from the same reports with the same code) through yesterday, and writes site/data/nhl-model.json.
// Days more than two days old are cached in .cache/nhl-model, so a normal run fetches only the last few days.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {nhlModelVersion,updateState} from '../site/nhl-model.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const cache=join(root,'.cache','nhl-model'),out=join(root,'site','data','nhl-model.json');
const stats='https://api.nhle.com/stats/rest/en/';
const etDate=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(d);
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
export const seasonOf=d=>{const y=+d.slice(0,4);return +d.slice(5,7)>=7?y*10000+y+1:(y-1)*10000+y;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));

let next=0;
async function json(url){
  for(let i=0;i<6;i++){
    const slot=Math.max(Date.now(),next);next=slot+150;await wait(slot-Date.now());
    try{
      const r=await fetch(url,{signal:AbortSignal.timeout(30000)});
      if(r.ok)return await r.json();
      await wait(r.status===429?10000*(i+1):2000*(i+1));
    }catch{await wait(3000*(i+1));}
  }
  throw Error('NHL stats request failed: '+url.split('?')[0]);
}
async function report(kind,date){
  const rows=[];
  for(let start=0;;start+=100){
    const q=new URLSearchParams({isAggregate:'false',isGame:'true',start,limit:100,
      sort:JSON.stringify([{property:'playerId',direction:'ASC'},{property:'gameId',direction:'ASC'}]),cayenneExp:`gameDate="${date}" and gameTypeId=2`});
    const j=await json(`${stats}${kind}?${q}`);
    rows.push(...(j.data||[]));
    if(!j.data?.length||rows.length>=j.total)return rows;
  }
}
async function day(date,today){
  const file=join(cache,`day-${date}.json`);
  const cached=await readFile(file,'utf8').then(JSON.parse).catch(()=>null);
  if(cached)return cached;
  const [sum,toi,goal]=await Promise.all([report('skater/summary',date),report('skater/timeonice',date),report('goalie/summary',date)]);
  const row={date,sum,toi,goal};
  if(date<addDays(today,-2))await writeFile(file,JSON.stringify(row));
  return row;
}

export async function buildNhlModel({now=Date.now(),concurrency=4}={}){
  await mkdir(cache,{recursive:true});
  const state=JSON.parse(await readFile(new URL('./data/nhl-model-seed.json',import.meta.url),'utf8'));
  const today=etDate(new Date(now)),dates=[];
  for(let d=addDays(state.through,1);d<today;d=addDays(d,1)){const m=+d.slice(5,7);if(m<7||m>=9)dates.push(d);}
  const rows=new Array(dates.length);let i=0;
  // A day that cannot be fetched stops the replay there: the state is published through the last day before it,
  // so a gap never enters the state, and the next run picks up from the cache.
  await Promise.all(Array.from({length:concurrency},async()=>{while(i<dates.length){const k=i++;rows[k]=await day(dates[k],today).catch(e=>({failed:e.message}));}}));
  let games=0,through=addDays(today,-1),failed=null;
  for(const [k,row] of rows.entries()){
    if(row.failed){failed=row.failed;through=addDays(dates[k],-1);break;}
    if(row.sum.length){updateState(state,row,seasonOf(row.date));games+=new Set(row.sum.map(r=>r.gameId)).size;}
  }
  state.through=through;state.season=seasonOf(today);
  await mkdir(join(root,'site','data'),{recursive:true});
  await writeFile(out,JSON.stringify({version:nhlModelVersion,updated:new Date(now).toISOString(),state}));
  return {days:dates.length,games,players:Object.keys(state.players).length,through,failed};
}

if(import.meta.url===`file://${process.argv[1]}`){
  const r=await buildNhlModel();
  console.log(`GOING GOAL model state: ${r.games} games replayed over ${r.days} days since the seed; ${r.players} skaters; through ${r.through}.`);
  if(r.failed){console.log(`::warning::GOING GOAL model state stops at ${r.through}: ${r.failed}`);}
}
