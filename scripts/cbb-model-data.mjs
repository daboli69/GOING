// GOING CBB Ensemble Forecasts: builds site/data/cbb-model.json.
// 1. Barttorvik's season schedule file (super_sked.csv; robots.txt allows it) is fetched at most once every four
//    hours and cached in .cache/college. Finished seasons are kept for good.
// 2. The season is replayed with scripts/cbb-ensemble-core.mjs and the fitted model in scripts/data/cbb-model.json.
// 3. ESPN's scoreboard supplies game ids, start times and the current sportsbook line for today and the next two days.
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseSked,replaySeason,predict} from './cbb-ensemble-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const cache=join(root,'.cache','college'),out=join(root,'site','data','cbb-model.json');
const etDate=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(d);
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
export const torvikSeason=d=>+d.slice(0,4)+(+d.slice(5,7)>=7?1:0);
const UA={'user-agent':'Mozilla/5.0 (compatible; sports-research-script)'};

async function torvik(season,{now,maxAge}){
  const file=join(cache,`torvik-sked-${season}.csv`);
  const age=await stat(file).then(s=>now-s.mtimeMs).catch(()=>Infinity);
  if(age<maxAge)return {text:await readFile(file,'utf8'),fetched:new Date(now-age).toISOString()};
  try{
    const r=await fetch(`https://barttorvik.com/${season}_super_sked.csv`,{headers:UA,signal:AbortSignal.timeout(60000)});
    const text=await r.text();
    if(!r.ok||!/^[^<]*,\d+\/\d+\/\d+,/.test(text.slice(0,400)))throw Error(`Barttorvik ${season} schedule: HTTP ${r.status}`);
    await writeFile(file,text);return {text,fetched:new Date(now).toISOString()};
  }catch(e){
    if(age<Infinity)return {text:await readFile(file,'utf8'),fetched:new Date(now-age).toISOString(),stale:e.message};
    throw e;
  }
}

// Season-start ratings: the shipped seed covers its season; a later season replays the one before it from that seed.
async function seedFor(season,model,opts){
  if(season===model.seed.season)return model.seed;
  if(season<model.seed.season)throw Error(`No seed before ${model.seed.season}`);
  const prev=await seedFor(season-1,model,opts);
  const {text}=await torvik(season-1,{...opts,maxAge:season-1<torvikSeason(etDate(new Date(opts.now)))?Infinity:opts.maxAge});
  const R=replaySeason(parseSked(text),prev);
  const last_final={};for(const [k,r] of Object.entries(R.ratings))if(r.gp>=10)last_final[k]=[r.o,r.d,r.t];
  const elo={...prev.elo};for(const [k,r] of Object.entries(R.ratings))elo[k]=r.elo;
  return {season,P:prev.P,last_final,elo};
}

export async function espnDay(date){
  const u=`https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates=${date.replaceAll('-','')}&groups=50&limit=400`;
  for(let i=0;i<3;i++){
    try{const r=await fetch(u,{signal:AbortSignal.timeout(20000)});if(r.ok)return (await r.json()).events||[];}catch{}
    await new Promise(r=>setTimeout(r,2000*(i+1)));
  }
  return null;
}
const american=x=>{if(x==null||x==='')return null;const v=Number(String(x).replace(/^[ou]/,''));return Number.isFinite(v)?v:null;};
export function espnGame(e,date){
  const c=e.competitions[0],side=s=>c.competitors.find(x=>x.homeAway===s);
  const team=t=>({espn:t.team.id,name:t.team.location||t.team.displayName,abbr:t.team.abbreviation,score:t.score==null?null:+t.score});
  const o=c.odds?.[0];
  const market=o&&(o.spread!=null||o.overUnder!=null)?{provider:o.provider?.name||null,spread:o.spread??null,total:o.overUnder??null,
    mlH:american(o.moneyline?.home?.close?.odds),mlA:american(o.moneyline?.away?.close?.odds),
    spreadOddsH:american(o.pointSpread?.home?.close?.odds),spreadOddsA:american(o.pointSpread?.away?.close?.odds),
    overOdds:american(o.total?.over?.close?.odds),underOdds:american(o.total?.under?.close?.odds),
    openSpread:american(o.pointSpread?.home?.open?.line),openTotal:american(o.total?.over?.open?.line)}:null;
  return {id:e.id,date,start:e.date,status:c.status?.type?.name,neutral:!!c.neutralSite,a:team(side('away')),h:team(side('home')),market};
}

export async function buildCbbModel({now=Date.now(),maxAge=4*3600e3}={}){
  await mkdir(cache,{recursive:true});
  const model=JSON.parse(await readFile(new URL('./data/cbb-model.json',import.meta.url),'utf8'));
  const names=JSON.parse(await readFile(new URL('./data/cbb-espn-names.json',import.meta.url),'utf8'));
  const today=etDate(new Date(now)),season=torvikSeason(today),opts={now,maxAge};
  const seed=await seedFor(season,model,opts);
  const sk=await torvik(season,opts);
  const games=parseSked(sk.text),R=replaySeason(games,seed);
  const key=(d,a,b)=>d+'|'+a+'|'+b,rows=new Map();
  for(const f of R.rows){rows.set(key(f.date,f.t1,f.t2),f);rows.set(key(f.date,f.t2,f.t1),f);}
  const days=[today,addDays(today,1),addDays(today,2)];
  const espn=(await Promise.all(days.map(async d=>((await espnDay(d))||[]).map(e=>espnGame(e,d))))).flat();
  const list=[];let unmatched=0;
  for(const e of espn){
    const a=names[e.a.espn],h=names[e.h.espn];
    let f=null;
    if(a&&h)for(const d of [e.date,addDays(e.date,-1),addDays(e.date,1)]){f=rows.get(key(d,a,h));if(f)break;}
    if(!f){unmatched++;list.push({...e,forecast:null});continue;}
    const p=predict(model,f);
    if(!p){list.push({...e,forecast:null});continue;}
    const flip=f.t2!==h;// Torvik's team 2 is ESPN's home team except on some neutral floors
    const r4=x=>Math.round(x*1e4)/1e4,r2=x=>Math.round(x*100)/100;
    list.push({...e,torvik:{a,h},forecast:{
      margin:r2(flip?-p.margin:p.margin),total:r2(p.total),wpH:r4(flip?1-p.wp2:p.wp2),early:p.early,
      members:{torvik:r2((flip?-1:1)*p.members.margin.torvik),adj:r2((flip?-1:1)*p.members.margin.adj),elo:r2((flip?-1:1)*p.members.margin.elo),gbm:r2((flip?-1:1)*p.members.margin.gbm)},
      totals:{torvik:r2(p.members.total.torvik),adj:r2(p.members.total.adj),gbm:r2(p.members.total.gbm)}}});
  }
  const done=games.filter(g=>g.done&&g.p1!=null);
  const through=done.reduce((m,g)=>g.date>m?g.date:m,'');
  const recent=done.filter(g=>g.date>=addDays(today,-21)).map(g=>({date:g.date,t1:g.t1,t2:g.t2,p1:g.p1,p2:g.p2}));
  // Ratings are shown against the Division I average. Barttorvik marks games with a non-Division I team as type 99;
  // the fit includes those opponents too, which only shifts the scale, not the forecasts.
  const isD1=new Set(games.filter(g=>g.type!==99).flatMap(g=>[g.t1,g.t2]));
  const d1=Object.entries(R.ratings).filter(([k])=>isD1.has(k)).map(([,r])=>r);
  const mo=d1.reduce((s,r)=>s+r.o,0)/d1.length,md=d1.reduce((s,r)=>s+r.d,0)/d1.length,avg=R.mu+mo-md;
  const ratings=Object.entries(R.ratings).filter(([k,r])=>r.gp>=3&&isD1.has(k)).map(([team,r])=>({team,off:+(avg+r.o-mo).toFixed(1),def:+(avg-(r.d-md)).toFixed(1),tempo:+(R.tmu+r.t).toFixed(1),net:+(r.o-mo+r.d-md).toFixed(1),gp:r.gp}))
    .sort((x,y)=>y.net-x.net);
  const feed={version:model.version,updated:new Date(now).toISOString(),season,torvik:{fetched:sk.fetched,through,stale:sk.stale||null},sd:model.sd,
    games:list.sort((x,y)=>x.start.localeCompare(y.start)),recent,ratings};
  await mkdir(join(root,'site','data'),{recursive:true});
  await writeFile(out,JSON.stringify(feed));
  return {games:list.length,forecasts:list.filter(g=>g.forecast).length,unmatched,through,stale:sk.stale};
}

if(import.meta.url===`file://${process.argv[1]}`){
  const r=await buildCbbModel();
  console.log(`GOING CBB ensemble: ${r.forecasts} of ${r.games} games forecast (${r.unmatched} without a team match); Barttorvik results through ${r.through}.`);
  if(r.stale)console.log(`::warning::Barttorvik schedule is the cached copy: ${r.stale}`);
}
