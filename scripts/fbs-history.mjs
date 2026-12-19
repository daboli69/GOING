// FBS game history with closing lines, from ESPN's public APIs (no key): the season scoreboards (scores, neutral site,
// indoor venue, conference game, venue city) and each event's odds (spread, total, moneylines). Used by GOING FBS
// Trends (scripts/fbs-trends.mjs) and the Ensemble Forecasts (scripts/fbs-ensemble.mjs).
//   node scripts/fbs-history.mjs --seed           build scripts/data/fbs-history-seed.json (2022 to now)
//   node scripts/fbs-history.mjs                  each deploy: seed + this season's updates, to site/data/college
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const SITE='https://site.api.espn.com/apis/site/v2/sports/football/college-football';
const CORE='https://sports.core.api.espn.com/v2/sports/football/leagues/college-football';
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
async function save(p,v){await writeFile(p+'.tmp',JSON.stringify(v));await rename(p+'.tmp',p);}
async function getJson(url,tries=3){
  for(let i=0;i<tries;i++){
    try{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});if(r.ok)return await r.json();if(r.status===404)return null;}catch{}
    await new Promise(d=>setTimeout(d,800*(i+1)));
  }
  return null;
}
const eastern=iso=>{
  const d=new Date(iso), p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
  return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};
};

// One scoreboard event to a game record.
export function gameOf(e,season,type,week){
  const c=e.competitions?.[0];if(!c)return null;
  const side=k=>c.competitors.find(x=>x.homeAway===k);
  const h=side('home'),a=side('away');if(!h||!a)return null;
  const done=c.status?.type?.completed===true, {date,time}=eastern(e.date);
  const v=c.venue||{};
  return {id:String(e.id),season,type,week,date,time,start:e.date,
    away:a.team.abbreviation,home:h.team.abbreviation,awayId:String(a.team.id),homeId:String(h.team.id),awayName:a.team.displayName,homeName:h.team.displayName,
    as:done?Number(a.score):null,hs:done?Number(h.score):null,neutral:c.neutralSite?1:0,conference:c.conferenceCompetition?1:0,
    indoor:v.indoor?1:0,venue:v.fullName||'',city:v.address?.city||'',state:v.address?.state||'',
    note:c.notes?.[0]?.headline||'',spread:null,total:null,aml:null,hml:null,provider:null};
}
// The event's odds: home spread (negative when the home team is favored, as ESPN gives it), total, moneylines.
const PROVIDERS=['consensus','ESPN BET','DraftKings','Caesars Sportsbook','William Hill','numberfire','teamrankings'];
export function oddsOf(items){
  const list=(items||[]).filter(x=>x&&!/live/i.test(x.provider?.name||''));
  list.sort((x,y)=>{const i=n=>{const k=PROVIDERS.findIndex(p=>(n||'').toLowerCase().includes(p.toLowerCase()));return k<0?99:k;};return i(x.provider?.name)-i(y.provider?.name);});
  const o=list.find(x=>Number.isFinite(x.spread)||Number.isFinite(x.overUnder));
  if(!o)return null;
  const ml=s=>{const v=Number(s?.moneyLine??s?.current?.moneyLine?.american);return Number.isFinite(v)?v:null;};
  return {spread:Number.isFinite(o.spread)?o.spread:null,total:Number.isFinite(o.overUnder)?o.overUnder:null,
    aml:ml(o.awayTeamOdds),hml:ml(o.homeTeamOdds),provider:o.provider?.name||null};
}
export async function seasonGames(year){
  const out=[];
  const pull=async(type,week)=>{
    const j=await getJson(`${SITE}/scoreboard?dates=${year}&seasontype=${type}${week?'&week='+week:''}&groups=80&limit=400`);
    // Keep only events of the asked season and type: without a week, ESPN can answer with the whole calendar year.
    for(const e of j?.events||[]){
      if(e.season&&(e.season.year!==year||e.season.type!==type))continue;
      const g=gameOf(e,year,type===3?'POST':'REG',week);if(g)out.push(g);
    }
  };
  for(let w=1;w<=16;w++)await pull(2,w);
  await pull(3,1);
  return [...new Map(out.map(g=>[g.id,g])).values()];
}
export async function addOdds(games,{concurrency=8,only=g=>g.spread==null&&g.total==null}={}){
  const todo=games.filter(only);let i=0,done=0;
  async function worker(){
    while(i<todo.length){
      const g=todo[i++];
      const j=await getJson(`${CORE}/events/${g.id}/competitions/${g.id}/odds?limit=50`);
      const o=oddsOf(j?.items);
      if(o)Object.assign(g,o);
      if(++done%250===0)console.log(`  odds ${done}/${todo.length}`);
    }
  }
  await Promise.all(Array.from({length:concurrency},worker));
  return games;
}

async function main(){
  const seed=join(root,'scripts','data','fbs-history-seed.json');
  if(process.argv.includes('--seed')){
    const now=new Date().getUTCFullYear(), all=[];
    for(let y=2022;y<=now;y++){
      const g=await seasonGames(y);console.log(`${y}: ${g.length} games`);
      await addOdds(g,{only:x=>x.as!=null});all.push(...g);
    }
    await save(seed,all.filter(g=>g.as!=null));
    console.log('seed:',all.filter(g=>g.as!=null).length,'finished games,',all.filter(g=>g.spread!=null).length,'with a spread');
    return;
  }
  // Each deploy: the seed, plus this season's games from ESPN (scores and slate). Odds already found are kept from the
  // last published history (cached with the college feeds); ESPN still serves closing odds if that cache is lost.
  const base=await readJson(seed)||[];
  const year=Math.max(...base.map(g=>g.season),new Date().getUTCFullYear()-(new Date().getUTCMonth()<6?1:0));
  const histFile=join(root,'site','data','college','fbs-history.json');
  const kept=new Map(((await readJson(histFile))||[]).map(g=>[g.id,g]));
  const fresh=await seasonGames(year);
  const soon=Date.now()+8*86400000;
  const keep=['spread','total','aml','hml','provider','firstSpread','firstTotal','firstAt'];
  for(const g of fresh){
    const old=kept.get(g.id)||base.find(x=>x.id===g.id);
    if(old)for(const k of keep)if(old[k]!=null)g[k]=old[k];
  }
  // Odds: games not yet played in the next 8 days are refreshed every run (the current line; the last refresh before
  // kickoff is kept as the close), and finished games without odds get ESPN's closing line. The first line GOING saw is
  // kept in firstSpread/firstTotal for the early-line forward test.
  const open=g=>g.as==null&&Date.parse(g.start)>Date.now()&&Date.parse(g.start)<soon;
  await addOdds(fresh,{only:g=>open(g)||(g.spread==null&&g.total==null&&g.as!=null)});
  const at=new Date().toISOString();
  for(const g of fresh)if(open(g)&&g.firstAt==null&&(g.spread!=null||g.total!=null))Object.assign(g,{firstSpread:g.spread,firstTotal:g.total,firstAt:at});
  const merged=[...new Map([...base,...fresh].map(g=>[g.id,g])).values()].sort((a,b)=>a.start.localeCompare(b.start));
  await mkdir(join(root,'site','data','college'),{recursive:true});
  await save(histFile,merged);
  console.log(`FBS history: ${merged.length} games (${merged.filter(g=>g.as!=null).length} final), ${merged.filter(g=>g.spread!=null).length} with a spread`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
