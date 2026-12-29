// Who the sportsbooks expect to play in the coming bowls: how many books list each team's regulars in player props
// (site/fbs-bowls.mjs, research/fbs-bowls). One request, at most once an hour, only when a bowl is within five days.
// Keeps counts and names only, no prices. Writes site/data/college/fbs-outs.json.
//   node scripts/fbs-outs.mjs
import {readFile,writeFile,rename} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {proplineReader,readBoard,legOf} from './propline.mjs';
import {playerKey,readTeam} from '../site/fbs-bowls.mjs';

const college=join(dirname(fileURLToPath(import.meta.url)),'..','site','data','college');
const readJson=f=>readFile(join(college,f),'utf8').then(JSON.parse).catch(()=>null);
const MARKETS=['player_pass_yds','player_rush_yds','player_reception_yds','player_anytime_td'];
const espn=id=>/^espn[^:]*:(\d+)$/.exec(String(id??''))?.[1]??null;

// Books listing each player in one event, by ESPN id and by name. A price not seen for six hours does not count.
export function listedPlayers(event,now=Date.now()){
  const books=new Map(),passers=new Map(),add=(map,key,book)=>map.set(key,(map.get(key)||new Set()).add(book));
  for(const b of event.bookmakers||[])for(const m of b.markets||[]){
    if(!MARKETS.includes(m.key))continue;
    for(const o of m.outcomes||[]){
      const seen=Date.parse(o.last_seen_at??m.last_update??'');
      if(Number.isFinite(seen)&&now-seen>6*3600000)continue;
      const name=legOf(o)?.player;if(!name)continue;
      const id=espn(o.player_id);
      add(books,playerKey(name),b.key);if(id)add(books,'id:'+id,b.key);
      if(m.key==='player_pass_yds'){
        const p=passers.get(playerKey(name))||{id,name:name.replace(/\s*\(.*?\)/g,''),team:espn(o.player_team_id),books:new Set()};
        p.books.add(b.key);p.id??=id;passers.set(playerKey(name),p);
      }
    }
  }
  return {listed:Object.fromEntries([...books].map(([k,v])=>[k,v.size])),passers:Object.fromEntries([...passers].map(([k,p])=>[k,{...p,books:p.books.size}]))};
}
// Reads every coming bowl. A game that has started, or whose props are thinner than before, keeps its last good reading.
export function readOuts(events,games,players,prior={},now=Date.now()){
  const out={};
  for(const [id,g] of Object.entries(prior))if(now-Date.parse(g.start)<3*86400000)out[id]=g;
  for(const g of games){
    if(Date.parse(g.start)<=now)continue;
    const e=events.find(e=>{const h=espn(e.home_team_id),a=espn(e.away_team_id);
      return (h===g.homeId&&a===g.awayId||h===g.awayId&&a===g.homeId)&&Math.abs(Date.parse(e.commence_time)-Date.parse(g.start))<36*3600000;});
    if(!e)continue;
    const {listed,passers}=listedPlayers(e,now),old=out[g.id];
    const side=(k,id)=>{const t=readTeam(players?.[id],listed,passers);return t?.read||!old?.[k]?.read?t:old[k];};
    out[g.id]={start:g.start,at:new Date(now).toISOString(),a:side('a',g.awayId),h:side('h',g.homeId)};
  }
  return out;
}
async function main(){
  const [prior,v2,history]=await Promise.all(['fbs-outs.json','fbs-v2.json','fbs-history.json'].map(readJson)),now=Date.now();
  const games=(history||[]).filter(g=>g.type==='POST'&&g.as==null&&Date.parse(g.start)>now&&Date.parse(g.start)<now+5*86400000&&v2?.players?.[g.homeId]);
  if(!games.length){console.log('FBS outs: no bowl in the next five days.');return;}
  if(now-Date.parse(prior?.updated)<55*60000){console.log('FBS outs: read less than an hour ago.');return;}
  const read=proplineReader(process.env.PROPLINE_API_KEY,{reserve:50,behind:true});
  const events=await readBoard(read,'fbs',MARKETS);
  const out={updated:new Date(now).toISOString(),games:readOuts(events,games,v2.players,prior?.games,now)};
  const f=join(college,'fbs-outs.json');await writeFile(f+'.tmp',JSON.stringify(out));await rename(f+'.tmp',f);
  const all=Object.values(out.games).flatMap(g=>[g.a,g.h]);
  console.log(`FBS outs: ${Object.keys(out.games).length} games, ${all.filter(t=>t?.read).length} teams read, ${all.reduce((n,t)=>n+(t?.out?.length||0),0)} regulars few books list.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
