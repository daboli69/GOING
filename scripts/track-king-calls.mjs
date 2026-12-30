// King of the Court calls: saves each player's color before the first tip of the night and grades it once every game is in the season archive.
// The page and this file use the same code (courtTonight, callsTonight), so the record is of what visitors saw. Writes site/data/tracker/nba-king-calls.json.
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {current as S,dateKey} from '../site/ui.mjs';
import {routes} from '../site/config.mjs';
import {courtTonight,kingInput} from '../site/nba.mjs';
import {callsTonight} from '../site/nba-king-trends.mjs';
import {seasonFor} from '../site/season.mjs';

const data=process.env.KING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url)), store=join(data,'tracker','nba-king-calls.json');
const now=Date.parse(process.env.TRACK_NOW||'')||Date.now(), today=dateKey(new Date(now)), year=seasonFor('nba',today);
const read=name=>readFile(join(data,name),'utf8').then(JSON.parse).catch(()=>null);
const [archive,games,odds,injuries,quotes,totals,leans,file,review]=await Promise.all([read(`nba-${year}.json`),read(`live/slate-nba-${today}.json`),read(`live/odds-nba-${today}.json`),
  read('live/injuries-nba.json'),read(`live/nba-alternate-lines-${today}.json`),read('tracker/nba-totals.json'),read('tracker/nba-leans.json'),read('tracker/nba-king-calls.json'),read('tracker/nba-night-review.json')]);
const nights=file?.nights??[], started=g=>!(Date.parse(g.iso)>now), off=g=>/postponed|canceled/i.test(`${g.status} ${g.detail??''}`), slate=(games??[]).filter(g=>!off(g));
let saved=false, graded=0;
// Without the injury report the page shows no chances, so nothing is saved. After the first tip the last save counts.
if(archive&&slate.length>1&&!slate.some(started)&&Object.keys(injuries??{}).length){
  Object.assign(S,{route:routes.find(r=>r.sport==='nba'&&r.id==='court'),day:today,hoops:year,data:archive,games:slate,odds:odds??[],injuries,courtQuotes:Array.isArray(quotes)?{day:today,rows:quotes}:null,nbaTotals:totals,nbaLeans:leans,f:{}});
  const night=courtTonight(), input=kingInput(night), found=callsTonight(input,night.rows), plain=callsTonight({...input,leans:null,totals:null},night.rows);
  const players=night.rows.map(r=>({id:String(r.id),name:r.name,team:r.team,...found.get(r.id)})).filter(p=>p.call!=='avoid').sort((a,b)=>b.chance-a.chance).map(p=>({...p,chance:+p.chance.toFixed(4),plain:+plain.get(p.id).chance.toFixed(4)}));
  if(players.length){
    const row={date:today,games:slate.length,ids:slate.map(g=>String(g.id)),field:night.rows.length,at:new Date(now).toISOString(),lines:night.lined,leans:!!leans?.days?.[today],players}, at=nights.findIndex(n=>n.date===today);
    if(at<0)nights.push(row);else if(!nights[at].kings)nights[at]=row;
    saved=true;
  }
}
for(const n of nights){
  if(n.kings||n.date>=today)continue;
  const seen=new Set(), rows=[];
  for(const [id,logs] of Object.entries(archive?.pg??{}))for(const l of logs)if(l[1]===n.date&&n.ids.includes(String(l[0]))&&l[5]>0){seen.add(String(l[0]));rows.push({id,name:archive.players?.[id]?.[0]??id,pra:l[6]+l[8]+l[9]});}
  if(seen.size<n.ids.length){
    // The archive runs about a day late. The night review has the same box scores, read again hours after the games.
    const r=review?.nights?.find(x=>x.date===n.date);if(!r?.checked||r.done<n.ids.length||!r.best?.length)continue;
    rows.splice(0,Infinity,...r.best);
  }
  n.pra=Math.max(...rows.map(r=>r.pra));n.kings=rows.filter(r=>r.pra===n.pra).map(({id,name})=>({id,name}));graded++;
}
nights.sort((a,b)=>a.date.localeCompare(b.date));
await mkdir(join(data,'tracker'),{recursive:true});
await writeFile(store+'.tmp',JSON.stringify({updated:new Date(now).toISOString(),since:'2026-12-29',nights}));await rename(store+'.tmp',store);
console.log(`King calls: ${saved?`saved ${nights.at(-1).players.length} of ${nights.at(-1).field} players for ${today}`:'nothing to save'}, ${graded} nights graded, ${nights.filter(n=>n.kings).length} in the record.`);
