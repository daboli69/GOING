import {createHash} from 'node:crypto';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {current as S,dateKey} from '../site/ui.mjs';
import {ESPN} from '../site/feeds.mjs';
import {parlayData} from '../site/nba.mjs';
import {defaults,evaluate} from '../site/nba-parlay-engine.mjs';
import {gradeNbaParlayLeg} from '../site/nba-parlay-tracking.mjs';
import {newestQuote} from '../site/quote-freshness.mjs';
import {currentStint} from '../site/nba-role-data.mjs';
import {parseNbaFinal} from './nba-finals.mjs';
import {gradeNbaInactive,loadNbaInactives} from './nba-inactives.mjs';
import {readInParallel} from './market-data.mjs';
import {expectedRotation,historyForTeams,pregameReports,propHistory} from './nba-rotation-observations.mjs';
import {jointRotation,rotationVersion} from './nba-joint-rotation.mjs';
import {legacyEvidence,reproduceRanking,shadowEvidence} from './nba-rotation-validation.mjs';

const root=fileURLToPath(new URL('../.cache/nba-rotation-shadow/',import.meta.url));
const directory=()=>resolve(process.env.NBA_ROTATION_SHADOW_DIR||
  (process.env.LOCALAPPDATA?join(process.env.LOCALAPPDATA,'GOING','research','nba-rotation-shadow'):root));
const origin='https://goingplaybook.com/data/';
const espn=ESPN+'/basketball/nba/';
const hour=3600000;
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const jsonFile=file=>readFile(file,'utf8').then(JSON.parse);
async function json(url){
  const result=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(8500)});
  if(!result.ok)throw new Error('HTTP '+result.status+' for '+url);
  return result.json();
}

async function readFinal(id,{cache=true}={}){
  if(!/^\d+$/.test(id))return null;
  const file=join(directory(),'history',id+'.json');
  if(cache){
    const prior=await jsonFile(file).catch(()=>null);
    if(prior?.summary&&prior.observedAt&&parseNbaFinal(prior.summary,id)?.players?.size)return prior;
  }
  try{
    const summary=await json(espn+'summary?event='+id);
    const record={observedAt:new Date().toISOString(),summary};
    if(cache&&parseNbaFinal(summary,id)?.players?.size)await writeFile(file,JSON.stringify(record));
    return record;
  }catch{return null;}
}

export async function capture(){
  const day=dateKey(), year=Number(day.slice(0,4))+Number(day.slice(5,7)>='10');
  await mkdir(join(directory(),'history'),{recursive:true});
  const paths={archive:'nba-parlay-'+year+'.json',slate:'live/slate-nba-'+day+'.json',odds:'live/nba-main-lines-'+day+'.json'};
  const [archive,games,quotes,manifest]=await Promise.all([...Object.values(paths).map(path=>json(origin+path)),json(origin+'live/manifest.json')]);
  if(!archive.pg||!archive.tg||!Array.isArray(games)||!Array.isArray(quotes))throw new Error('Missing a required GOING input.');
  const start=Date.now();
  const nearTip=(game,now)=>['FUT','PRE'].includes(game.status)&&Date.parse(game.iso)-now>=15*60000&&Date.parse(game.iso)-now<=6*hour;
  if(!games.some(g=>nearTip(g,start))||!newestQuote(quotes,start))throw new Error('No upcoming games with pregame prices in the six-hour capture window.');
  const getReport=async()=>pregameReports(await json(espn+'injuries'),Date.now());
  const first=await getReport();
  if(!first)throw new Error('No timestamped pregame ESPN injury report.');
  const sourceFor=(code,report)=>report.teams[archive.teams[code]?.[0]];
  const collectTeams=new Set(games.filter(g=>nearTip(g,start)).flatMap(g=>[g.a,g.h]).filter(code=>sourceFor(code,first)?.length));
  const history=await historyForTeams(collectTeams,archive.tg,day,start,readFinal);
  const report=await getReport();
  if(!report)throw new Error('The pregame report could not be refreshed after loading player history.');
  const now=Date.now(), observedAt=new Date(now).toISOString();
  const upcoming=games.filter(g=>nearTip(g,now));
  const validQuotes=quotes.filter(q=>q.provider==='DraftKings'&&q.date===day&&Date.parse(q.capturedAt)<=now);
  const injuries=Object.fromEntries(Object.entries(report.teams).map(([team,rows])=>[team,
    rows.filter(row=>Date.parse(row.date)<=Date.parse(report.timestamp))]));
  Object.assign(S,{route:{sport:'nba'},f:{},day,data:archive,games:upcoming,odds:validQuotes,injuries});
  const {rows,roster}=parlayData();
  const pool=evaluate(rows,defaults,{now}).eligible;
  if(!pool.length)throw new Error('No eligible current DraftKings legs to freeze at this time.');
  const rotations={};
  for(const team of new Set(pool.map(l=>l.team))){
    rotations[team]=expectedRotation(roster.filter(p=>p.team===team),team,day,archive.tg[team]||[],sourceFor(team,report),report.timestamp);
  }
  const since=new Map(roster.map(p=>[String(p.id),currentStint(p.logs,p.team,day)[0]?.[1]]));
  const predictions=pool.map(l=>{
    const rotation=rotations[l.team].filter(r=>r.id!==String(l.player));
    const prediction=jointRotation(l,rotation,propHistory(l,rotation,history.get(l.team)||[],since.get(String(l.player))),{asOf:observedAt});
    return {date:l.date,game:l.game,tip:l.tip,player:l.player,team:l.team,opp:l.opp,name:l.name,stat:l.stat,side:l.side,line:l.line,
      provider:l.provider,price:l.price,capturedAt:l.capturedAt,observedAt,score:l.score,form:l.form.season,
      single:l.context.lineup??null,stintSince:since.get(String(l.player)),probability:prediction};
  });
  // A slow capture may never introduce a prediction once its event is underway.
  const locked=predictions.filter(l=>Date.now()<Date.parse(l.tip));
  if(!locked.length)throw new Error('Games began before the pregame snapshot could be frozen.');
  const file=join(directory(),day+'-'+observedAt.slice(11).replace(/[:.]/g,'-')+'.json');
  const coverage=Object.fromEntries([...history].map(([team,rows])=>[team,rows.map(row=>[row.id,row.observedAt,row.source])]));
  const snapshot={version:rotationVersion,date:day,observedAt,sources:{...paths,origin,report:espn+'injuries',
    manifestAt:manifest.updated,archiveAt:manifest.archive_updated??null,archiveHash:sha(archive),quotesHash:sha(quotes),
    statusAt:report.timestamp,reportHash:sha(report)},report,rotations,coverage,history:Object.fromEntries(history),predictions:locked};
  await writeFile(file,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx'});
  return {file,hash:sha(snapshot),observedAt,reportAt:report.timestamp,games:new Set(locked.map(l=>l.game)).size,
    legs:locked.length,multi:locked.filter(l=>l.probability.out.length>=2).length,
    adjusted:locked.filter(l=>l.probability.method!=='current').length,
    changed:locked.filter(l=>Math.abs(l.probability.joint-l.probability.current)>1e-9).length,
    priorFinals:new Set([...history.values()].flat().map(r=>r.id)).size,
    rotationFinals:new Set([...history.values()].flat().filter(r=>r.source.startsWith('verified')).map(r=>r.id)).size};
}

export async function report(){
  const files=(await readdir(directory()).catch(()=>[])).filter(f=>/^\d{4}-\d\d-\d\d-.*Z\.json$/.test(f)).sort();
  const rows=new Map(), dates=new Set(), now=Date.now();
  for(const file of files){
    const snapshot=await jsonFile(join(directory(),file));
    if(snapshot.version!==rotationVersion)continue;
    const byGame=Map.groupBy(snapshot.predictions,l=>l.game);
    for(const [game,legs] of byGame){
      if(rows.has(game))continue;
      rows.set(game,legs);
      dates.add(snapshot.date);
    }
  }
  const finals=new Map();
  await readInParallel([...rows].filter(([,legs])=>Date.parse(legs[0].tip)+2*hour<=now),async ([id])=>{
    const found=await readFinal(id,{cache:false});
    const box=parseNbaFinal(found?.summary,id);
    if(box)finals.set(id,box);
  });
  const graded=[...rows.values()].flat().map(l=>gradeNbaParlayLeg(l,finals.get(l.game),now));
  const inactive=await loadNbaInactives(graded,finals);
  const settled=graded.map(l=>gradeNbaInactive(l,finals.get(l.game),inactive,now));
  return shadowEvidence(settled,[...dates].sort());
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [command,archive,observedAt]=process.argv.slice(2);
  if(!['capture','report','legacy','audit'].includes(command)||command==='legacy'&&!archive||command==='audit'&&(!archive||!observedAt))
    throw new Error('Use capture, report, legacy <archived leg array>, or audit <archived leg array> <observedAt>.');
  const output=command==='capture'?await capture():command==='report'?await report():
    command==='legacy'?legacyEvidence(await jsonFile(archive)):reproduceRanking(await jsonFile(archive),observedAt);
  console.log(JSON.stringify(output,null,2));
}
