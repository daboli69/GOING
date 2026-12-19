// GOING LONG Trends publisher. Reads every NFL game since 1999 from nflverse (free, public, updated through each
// game day), mines situational trends for the coming week and grades the trends it published for past weeks.
//   node scripts/nfl-trends.mjs [--csv path/to/games.csv] [--date YYYY-MM-DD]
// Writes site/data/nfl-trends.json (the weekly trends) and site/data/nfl-trends-games.json (the game history the
// Trend Builder counts in the browser).
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {buildIndex,compactGames,fieldContext,gameTrends,parseCsv,played,slateWeeks,COLS,TRENDS_VERSION} from '../site/nfl-trends-core.mjs';

export const SOURCE='https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';
const root=fileURLToPath(new URL('../',import.meta.url));
const cache=join(root,'.cache'),out=join(root,'site','data');
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const eastern=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
async function save(path,value){await writeFile(path+'.tmp',JSON.stringify(value));await rename(path+'.tmp',path);}

async function source(){
  const local=arg('--csv');
  if(local)return readFile(local,'utf8');
  const copy=join(cache,'nfl-trends-games.csv');
  try{
    const r=await fetch(SOURCE,{signal:AbortSignal.timeout(45000)});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const text=await r.text();
    if(!text.startsWith('game_id,'))throw new Error('Unexpected games.csv header');
    await writeFile(copy,text);
    return text;
  }catch(e){
    console.warn('nflverse games.csv: '+e.message+'; using the last saved copy.');
    return readFile(copy,'utf8').catch(()=>readFile(join(cache,'nfl-schedule.csv'),'utf8'));
  }
}

const weekKey=g=>g.season+':'+g.type+':'+g.week;
const label=g=>g.type==='REG'?'Week '+g.week:({WC:'Wild Card',DIV:'Divisional',CON:'Conference Championships',SB:'Super Bowl'})[g.type]||g.type;
// A graded week drops the sample games each trend lists, to keep the season file small.
const slim=game=>({...game,trends:game.trends.map(({games,...t})=>t)});

export async function publish({csv,now=eastern(new Date()),previous=null,log=console.log}={}){
  const parsed=parseCsv(csv);
  const compact=compactGames(parsed);
  if(compact.length<5000)throw new Error('games.csv has only '+compact.length+' games');
  return publishCompact(compact,{now,previous,log,source:SOURCE,field:fieldContext(parsed)});
}
// Any league's games in the compact columns (COLS): mine the coming week, grade finished weeks, and build the files the
// Trends page reads. GOING FBS uses it with ESPN's history (scripts/fbs-trends.mjs).
export async function publishCompact(compact,{now=eastern(new Date()),previous=null,log=console.log,source=SOURCE,field=null,labelOf=label}={}){
  const index=buildIndex(compact);
  const games=index.games.map((g,gi)=>({...g,gi}));
  const {upcoming,recent}=slateWeeks(index,now);
  const current=upcoming[0]??recent[0];
  const season=current?.season??Math.max(...compact.map(g=>g[0]));
  // Every finished week of this season and last season, graded with only the games played before each one.
  const finished=new Map();
  for(const g of games){
    if(g.season<season-1||!played(g)||g.spread==null)continue;
    if(upcoming.some(x=>x.gi===g.gi))continue;
    const k=weekKey(g);if(!finished.has(k))finished.set(k,[]);finished.get(k).push(g);
  }
  const prior=previous?.version===TRENDS_VERSION?new Map((previous.weeks||[]).map(w=>[w.key,w])):new Map();
  const weeks=[];
  let mined=0;
  for(const [key,list] of finished){
    const old=prior.get(key);
    // Reuse a graded week when its games and scores have not changed.
    const sig=list.map(g=>g.away+g.home+g.as+'-'+g.hs).join(',');
    if(old?.sig===sig){weeks.push(old);continue;}
    const t0=Date.now();
    const graded=gameTrends(index,list).map(slim);
    mined++;
    weeks.push({key,season:list[0].season,label:labelOf(list[0]),start:list[0].date,sig,games:graded});
    log(`Graded ${list[0].season} ${labelOf(list[0])}: ${graded.length} games in ${Date.now()-t0} ms`);
  }
  const t0=Date.now();
  const slate=upcoming.length?{key:weekKey(upcoming[0]),season:upcoming[0].season,label:labelOf(upcoming[0]),start:upcoming[0].date,
    games:gameTrends(index,upcoming)}:null;
  if(slate)log(`Mined ${slate.label}: ${slate.games.length} games in ${Date.now()-t0} ms`);
  const lastKey=recent[0]?weekKey(recent[0]):null;
  // The last finished week keeps its sample games, mined again so the page can show them.
  const last=lastKey?{key:lastKey,season:recent[0].season,label:labelOf(recent[0]),start:recent[0].date,games:gameTrends(index,recent)}:null;
  const updated=new Date().toISOString();
  const latest=games.filter(played).at(-1);
  return {
    trends:{version:TRENDS_VERSION,updated,source,through:latest?.date??null,first:compact[0][0],
      gamesCounted:index.n/2,season,slate,last,weeks,mined,field},
    games:{version:TRENDS_VERSION,updated,cols:COLS,games:compact}
  };
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  await mkdir(cache,{recursive:true});await mkdir(out,{recursive:true});
  const csv=await source();
  const previous=await readJson(join(out,'nfl-trends.json'));
  const {trends,games}=await publish({csv,now:arg('--date')||eastern(new Date()),previous});
  await save(join(out,'nfl-trends-games.json'),games);
  await save(join(out,'nfl-trends.json'),trends);
  console.log(`NFL trends: ${trends.slate?.games.length??0} upcoming games, ${trends.weeks.length} graded weeks (${trends.mined} mined).`);
}
