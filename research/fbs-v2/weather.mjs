// FBS v2 raw layer 3: observed hourly weather (Open-Meteo archive) at each outdoor venue city, for the kickoff hour and
// the next two hours: rain and snow totals, mean wind, coldest temperature.
//   node research/fbs-v2/weather.mjs   -> research/fbs-v2/data/weather.json  {gameId: {rain, snow, wind, low, temp}}
import {readFile,writeFile} from 'node:fs/promises';
import {pickPlace} from '../../scripts/fbs-ensemble.mjs';

const dir=new URL('./data/',import.meta.url);
async function getJson(url){
  for(let i=0;i<5;i++){
    try{const r=await fetch(url,{signal:AbortSignal.timeout(60000)});if(r.ok)return await r.json();if(r.status!==429&&r.status<500)return null;}catch{}
    await new Promise(d=>setTimeout(d,5000*(i+1)));
  }
  return null;
}
const lines=JSON.parse(await readFile(new URL('lines.json',dir),'utf8'));
const out=JSON.parse(await readFile(new URL('weather.json',dir),'utf8').catch(()=>'{}'));
const geo=JSON.parse(await readFile(new URL('venues.json',dir),'utf8').catch(()=>'{}'));
const games=lines.filter(g=>!g.indoor&&g.city&&g.start&&g.as!=null);
const byVenue=new Map();
for(const g of games){const k=g.city.trim()+'|'+(g.state||'').trim();if(!byVenue.has(k))byVenue.set(k,[]);byVenue.get(k).push(g);}
let n=0;
for(const [key,list] of byVenue){
  if(list.every(g=>out[g.id]))continue;
  const [city,state]=key.split('|');
  if(!geo[key]){
    const u=new URL('https://geocoding-api.open-meteo.com/v1/search');
    for(const [k,v] of Object.entries({name:city,count:'10',language:'en',format:'json'}))u.searchParams.set(k,v);
    const p=pickPlace((await getJson(u))?.results,state);
    geo[key]=p?{lat:p.latitude,lon:p.longitude}:null;
  }
  const c=geo[key];if(!c)continue;
  const dates=list.map(g=>g.start.slice(0,10)).sort();
  const u=new URL('https://archive-api.open-meteo.com/v1/archive');
  for(const [k,v] of Object.entries({latitude:c.lat,longitude:c.lon,start_date:dates[0],end_date:new Date(Date.parse(dates.at(-1))+86400000).toISOString().slice(0,10),
    hourly:'temperature_2m,precipitation,snowfall,wind_speed_10m',temperature_unit:'fahrenheit',wind_speed_unit:'mph',precipitation_unit:'inch',timezone:'UTC'}))u.searchParams.set(k,v);
  const h=(await getJson(u))?.hourly;
  if(!h)continue;
  const idx=new Map(h.time.map((t,i)=>[t,i]));
  for(const g of list){
    const hour=new Date(Math.round(Date.parse(g.start)/3600000)*3600000).toISOString().slice(0,13)+':00';
    const i=idx.get(hour);if(i==null)continue;
    const w=[i,i+1,i+2],at=k=>w.map(j=>h[k][j]).filter(Number.isFinite);
    const sum=a=>Math.round(a.reduce((s,x)=>s+x,0)*100)/100;
    out[g.id]={rain:sum(at('precipitation')),snow:sum(at('snowfall')),wind:Math.round(at('wind_speed_10m').reduce((s,x)=>s+x,0)/3),
      low:Math.round(Math.min(...at('temperature_2m'))),temp:Math.round(h.temperature_2m[i])};
  }
  if(++n%20===0){console.log(n,'venues');await writeFile(new URL('weather.json',dir),JSON.stringify(out));await writeFile(new URL('venues.json',dir),JSON.stringify(geo));}
  await new Promise(d=>setTimeout(d,1500));
}
await writeFile(new URL('weather.json',dir),JSON.stringify(out));await writeFile(new URL('venues.json',dir),JSON.stringify(geo));
console.log('weather for',Object.keys(out).length,'of',games.length,'outdoor games');
