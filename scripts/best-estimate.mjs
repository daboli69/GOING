// Pinnacle's main line for each upcoming NBA and NFL game -> home win chance with the margin removed, expected margin and total.
// Writes site/data/best-estimate.json for the forecast pages. Only these derived numbers are published, and only for games that
// have not started or started in the last 18 hours: the provider allows showing prices on a site, not price history or bulk odds.
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {imp} from '../site/quote-core.mjs';
import {gameOf,keyMissing,proplineReader,readBoard,teamOf} from './propline.mjs';
import {maxAge} from '../site/best-estimate.mjs';
import {kickoff} from '../site/nfl-availability.mjs';

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url));
export const RULES={days:8,keepHours:18,maxAgeMin:60,margin:[.98,1.12]};

// The full-game main market, both sides on one number, in home (or Over) then away (or Under) order.
function main(sport,event,book,key,now){
  for(const m of book.markets||[]){
    if(m.key!==key||m.period||m.team||m.suspended_at||m.line_type&&m.line_type!=='main'||m.outcomes?.length!==2)continue;
    if(!(now-Date.parse(m.last_update)<=RULES.maxAgeMin*60000))continue;
    const find=side=>m.outcomes.find(o=>key==='totals'?o.name===side:teamOf(sport,o.name)===side);
    const a=find(key==='totals'?'Over':teamOf(sport,event.home_team)), b=find(key==='totals'?'Under':teamOf(sport,event.away_team));
    const pa=imp(a?.price), pb=imp(b?.price);
    if(!a||!b||pa==null||pb==null||pa+pb<RULES.margin[0]||pa+pb>RULES.margin[1])continue;
    if(key!=='h2h'&&(!Number.isFinite(a.point)||a.point!==(key==='totals'?b.point:0-b.point)))continue;
    return {p:pa/(pa+pb),point:a.point,checked:m.last_update};
  }
  return null;
}
export function estimates(sport,events,now=Date.now()){
  return events.flatMap(event=>{
    const game=gameOf(sport,event), tip=Date.parse(game?.iso), book=event.bookmakers?.find(b=>b.key==='pinnacle');
    if(!game||!book||event.live||event.is_outright||tip<=now||tip-now>RULES.days*864e5)return [];
    const win=main(sport,event,book,'h2h',now);if(!win)return [];
    const spread=main(sport,event,book,'spreads',now), total=main(sport,event,book,'totals',now);
    return [{a:game.a,h:game.h,iso:game.iso,p:+win.p.toFixed(4),margin:spread?0-spread.point:null,total:total?.point??null,checked:win.checked}];
  }).sort((x,y)=>x.iso.localeCompare(y.iso));
}
// Pinnacle takes a game down when it starts, and now and then before. The last price stays: until it is too old, or 18 hours past the start.
export function carry(rows,before,now=Date.now()){
  // The same teams can meet again within the window, so a game is the same only if it starts within a day.
  const have=r=>rows.some(x=>x.a===r.a&&x.h===r.h&&Math.abs(Date.parse(x.iso)-Date.parse(r.iso))<864e5);
  return [...(before||[]).filter(r=>{const tip=Date.parse(r.iso);
    return !have(r)&&(tip<=now?now-tip<RULES.keepHours*3600000:now-Date.parse(r.checked)<=maxAge);}),...rows].sort((x,y)=>x.iso.localeCompare(y.iso));
}
// The provider's NFL start times can be off by minutes (4:05 for a 4:25 game), so the schedule's time is used when it has the game.
export function onSchedule(rows,schedule){
  const at=new Map((schedule||[]).filter(g=>g.sa==null).map(g=>[g.a+'@'+g.h,kickoff(g.date,g.time)]));
  return rows.map(r=>{const iso=at.get(r.a+'@'+r.h);return iso&&Math.abs(Date.parse(iso)-Date.parse(r.iso))<864e5?{...r,iso:new Date(iso).toISOString()}:r;});
}
async function build(){
  const key=process.env.PROPLINE_API_KEY, file=join(data,'best-estimate.json'), now=Date.now();
  if(!key){console.log('Best estimate: '+keyMissing+'.');return;}
  const before=await readFile(file,'utf8').then(JSON.parse).catch(()=>fetch('https://goingplaybook.com/data/best-estimate.json',{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null));
  const read=proplineReader(key,{reserve:100,behind:true,timeout:90000}), out={updated:new Date(now).toISOString()};
  let good=0;out.read={...before?.read};
  // The sport read longest ago goes first, so a day short on requests does not always leave out the same one.
  for(const sport of ['nba','nfl'].sort((x,y)=>String(out.read[x]??'').localeCompare(String(out.read[y]??''))))try{out[sport]=carry(estimates(sport,await readBoard(read,sport,'h2h,spreads,totals','pinnacle'),now),before?.[sport],now);out.read[sport]=out.updated;good++;}
    catch(e){console.log('::warning::Best estimate, '+sport+': '+e.message);out[sport]=carry([],before?.[sport],now);}
  if(out.nfl)out.nfl=onSchedule(out.nfl,await readFile(join(data,'nfl-schedule.json'),'utf8').then(JSON.parse).catch(()=>null));
  if(!good)throw new Error('neither sport could be read');
  await mkdir(data,{recursive:true});
  await writeFile(file+'.tmp',JSON.stringify(out));await rename(file+'.tmp',file);
  console.log(`Best estimate: ${out.nba.length} NBA and ${out.nfl.length} NFL games.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))build().catch(e=>{console.error(e.message);process.exit(1);});
