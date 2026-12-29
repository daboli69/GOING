// Season data for the Book Lag alerts, NBA and NFL: one short record per tracked player line, whether or not a book was pricing it when
// the site was built. The quote book only has lines a book offered at that moment, so most new plays had no season data to show.
// Written to site/data/alert-checks.json; scripts/book-lag-alerts.mjs reads the published copy.
//   node scripts/alert-checks.mjs
import {readFile,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {normName} from '../site/quote-core.mjs';
import {RULES,dataCheck,indexRows} from '../site/data-check.mjs';
import {trackerFiles} from '../site/tracker-layout.mjs';
import {seasonFor} from '../site/season.mjs';
import {isPass} from '../site/nfl-official.mjs';
import {playerGame} from '../site/nfl-parlay-tracking.mjs';

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url));
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
const dayET=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
const NFL={Receiving:'Receiving yards',Rushing:'Rushing yards',Passing:'Passing yards',Receptions:'Receptions','Anytime TD':'Anytime TD'};
// An NFL season is 17 games, so half as many are enough, and the tracker keeps the last 8 instead of the last 10.
export const nflRules={...RULES,minGames:8};
// The alerts say how much a defense "allows", so they use its rank per game. For yards the tracker's own rank is opponent-adjusted
// efficiency per play, which often disagrees; a yards line saved without the per-game rank gets none.
const perPlay=new Set(['Receiving','Rushing','Passing']);
const allowed=r=>{const d=r.context?.defense;return d?.perGame??(perPlay.has(r.stat)?null:d?.rank);};
export const nflRow=r=>!NFL[r.stat]?null:{...r,stat:NFL[r.stat],form:{...r.form,last10:r.form?.last8},
  context:{position:r.context?.role,posRank:allowed(r),absences:r.context?.absences}};

const usable=(sport,rows,today)=>(rows||[]).filter(r=>sport==='nfl'?r.date>=today:r.date===today).map(r=>sport==='nfl'?nflRow(r):r).filter(Boolean);
// What tonight's opponent allows to the player's position in each stat. It does not depend on the line, so it also covers new lines.
export function matchups(sport,rows,today){
  const out={}, at={};
  for(const r of usable(sport,rows,today)){
    const key=normName(r.name)+'|'+r.stat, rank=r.context?.posRank;
    if(!rank?.rank||at[key]>String(r.capturedAt))continue;
    at[key]=String(r.capturedAt);out[key]={opp:r.opp||null,position:r.context.position||null,rank:rank.rank,of:rank.total};
  }
  return out;
}
// For a game on another day: each player's team and position, and what every team allows to each position, as last recorded. The alerts use
// them for the next day's NBA lines, which books post the night before.
export function lookahead(rows){
  const ranks={}, who={}, at={}, newest=(key,r)=>!(at[key]>String(r.capturedAt))&&!!(at[key]=String(r.capturedAt));
  for(const r of rows||[]){
    const {position,posRank}=r.context||{};if(!position)continue;
    if(r.team&&newest('p|'+r.name,r))who[normName(r.name)]=[r.team,position];
    const key=[r.opp,position,r.stat].join('|');
    if(r.opp&&posRank?.rank&&newest(key,r))ranks[key]=[posRank.rank,posRank.total];
  }
  return {ranks,who};
}
export function checks(sport,rows,today){
  const nfl=sport==='nfl', wanted=usable(sport,rows,today), out={};
  for(const [key,row] of indexRows(wanted)){
    const c=dataCheck(row,nfl?{rules:nflRules}:{});
    if(c.verdict==='No data')continue;
    out[key]={season:[c.season.hits,c.season.n],recent:c.last10==null?null:+c.last10.toFixed(3),recentN:nfl?8:10,
      opp:c.opp,position:c.position,rank:c.defense?.rank??null,of:c.defense?.total??null};
  }
  return out;
}
// Season games for the added NBA bet types: each player's points + rebounds + assists, newest first, and whether he had 10 or more of
// two (or three) of them. A double-double with steals or blocks is not seen, so the record can be a little low.
export function gameValues(archive,least=10){
  const out={};
  for(const [id,rows] of Object.entries(archive?.pg||{})){
    const name=normName(archive.players?.[id]?.[0]??''), games=[...rows].filter(r=>r[5]>0).sort((a,b)=>b[1].localeCompare(a[1]));
    if(!name||games.length<least)continue;
    const tens=games.map(r=>[r[6],r[8],r[9]].filter(v=>v>=10).length);
    out[name+'|Pts+Reb+Ast']=games.map(r=>r[6]+r[8]+r[9]);
    if(tens.some(n=>n>=2))out[name+'|Double-double']=tens.map(n=>n>=2?1:0);
    if(tens.some(n=>n>=3))out[name+'|Triple-double']=tens.map(n=>n>=3?1:0);
  }
  return out;
}
// Every value a player posted this season, newest game first, for the players in `wanted`. A line the tracker did not follow (a longshot,
// an alternate) gets its season record from these. Two players with one name are left out.
const oneEach=players=>{const m=new Map();for(const [id,p] of Object.entries(players||{})){const n=normName(p?.[0]??'');m.set(n,m.has(n)?null:id);}return m;};
export function nbaSeason(archive,wanted){
  const ids=oneEach(archive?.players), out={};
  for(const name of wanted){
    const games=[...archive?.pg?.[ids.get(name)]||[]].filter(r=>r[5]>0).sort((a,b)=>b[1].localeCompare(a[1]));
    if(games.length)for(const [stat,i] of [['Points',6],['Threes',7],['Assists',8],['Rebounds',9]])out[name+'|'+stat]=games.map(r=>r[i]);
  }
  return out;
}
export function nflSeason(archive,wanted,season){
  const ids=oneEach(archive?.players), out={}, games=Object.keys(archive?.events||{}).filter(g=>g.startsWith(season+'_')).sort().reverse().map(g=>archive.events[g]);
  for(const name of wanted){
    const id=ids.get(name);if(!id)continue;
    const played=games.map(events=>({...playerGame(events,id),tds:events.filter(p=>p[10]===id&&isPass(p)&&p[8]&&p[8]===p[0]).length})).filter(g=>g.touched);
    if(!played.length)continue;
    for(const [from,to] of Object.entries(NFL))out[name+'|'+to]=played.map(g=>g.values[from]);
    if(played.some(g=>g.values['Pass Attempts']))out[name+'|Passing TDs']=played.map(g=>g.tds);
  }
  return out;
}
async function main(){
  const now=Date.now(), today=dayET(now), days=[-6,-5,-4,-3,-2,-1,0,1,2,3].map(i=>dayET(now+i*864e5)), out={updated:new Date(now).toISOString(),day:today};
  for(const [sport,prefix] of [['nba','parlay-legs'],['nfl','nfl-parlay-legs']]){
    const index=await readJson(join(data,'tracker',prefix+'-index.json')), rows=[];
    for(const f of (index?.parts&&trackerFiles(index,prefix)||[]).filter(f=>days.slice(prefix==='parlay-legs'?0:6).some(d=>f.key.startsWith(d))))
      rows.push(...await readJson(join(data,'tracker',f.stem+'.json'))||[]);
    if(sport==='nba')out.nbaNext=lookahead(rows);
    out[sport]=checks(sport,rows,today);out[sport+'Matchups']=matchups(sport,rows,today);
  }
  const names=sport=>new Set(Object.keys({...out[sport],...out[sport+'Matchups']}).map(k=>k.split('|')[0])), year=seasonFor('nfl',today);
  const nba=await readJson(join(data,`nba-${seasonFor('nba',today)}.json`));
  out.nbaGames=gameValues(nba);out.nbaSeason=nbaSeason(nba,new Set([...names('nba'),...Object.keys(out.nbaNext.who)]));
  out.nflSeason=nflSeason(await readJson(join(data,`nfl-${year}.json`)),names('nfl'),year);
  const file=join(data,'alert-checks.json');
  await writeFile(file+'.tmp',JSON.stringify(out));await rename(file+'.tmp',file);
  console.log(`Alert checks: ${Object.keys(out.nba).length} NBA and ${Object.keys(out.nfl).length} NFL lines with season data, ${Object.keys(out.nbaMatchups).length} and ${Object.keys(out.nflMatchups).length} matchups.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
