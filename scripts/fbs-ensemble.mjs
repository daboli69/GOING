// GOING FBS Ensemble Forecasts: replays every FBS game since 2022 (scripts/fbs-history.mjs), fits the stack on finished
// seasons, forecasts upcoming games and adds kickoff weather from Open-Meteo with the NFL weather research applied
// (not tested on college games). Writes site/data/college/fbs-ensemble.json.
//   node scripts/fbs-ensemble.mjs
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {replay,fitStack,predictStack,grade,phi,MEMBERS} from './fbs-ensemble-core.mjs';
import {kickoffForecasts,kickoffHour} from './weather.mjs';
import {weatherConditions,totalPlay,weatherText,CONDITION_LABEL} from '../site/nfl-weather.mjs';
import {logForward,gradeForward} from '../site/fbs-forward.mjs';
import {withMissing,bestEstimate,logOuts,gradeOuts,bowlRecord} from '../site/fbs-bowls.mjs';

const root=join(dirname(fileURLToPath(import.meta.url)),'..'),college=join(root,'site','data','college');
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
async function save(p,v){await writeFile(p+'.tmp',JSON.stringify(v));await rename(p+'.tmp',p);}

const STATES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',
  DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',
  KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',
  MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',
  NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',
  SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',
  WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
const getJson=async url=>{
  for(let i=0;i<3;i++){
    try{const r=await fetch(url,{signal:AbortSignal.timeout(8000)});if(r.ok)return await r.json();if(r.status<500&&r.status!==429)return null;}catch{}
    await new Promise(done=>setTimeout(done,1200*(i+1)));
  }
  return null;
};
// Venue city to coordinates (Open-Meteo geocoding), cached by "city|state".
export function pickPlace(results,state){
  const list=results||[],want=STATES[state];
  return (want?list.find(r=>r.country_code==='US'&&r.admin1===want):null)||(!state?list.find(r=>r.country_code==='PR'):null)||(want?null:list[0])||null;
}
async function geocode(games,cache,read=getJson){
  for(const g of games){
    const key=(g.city||'')+'|'+(g.state||'');
    if(!g.city||cache[key])continue;
    const u=new URL('https://geocoding-api.open-meteo.com/v1/search');
    for(const [k,v] of Object.entries({name:g.city.trim(),count:'10',language:'en',format:'json'}))u.searchParams.set(k,v);
    const place=pickPlace((await read(u))?.results,g.state?.trim());
    if(place)cache[key]={lat:place.latitude,lon:place.longitude};
  }
  return cache;
}

// The NFL weather research applied to a college forecast (labelled untested on the page).
export function weatherNote(w,marketTotal){
  if(!w)return null;
  const conditions=weatherConditions(w),play=totalPlay(w);
  return {...w,text:weatherText(w),conditions:conditions.map(c=>CONDITION_LABEL[c]),
    play:play?{side:play.side,strength:play.strength,label:play.label,points:play.points}:null,
    adjTotal:play&&marketTotal!=null?Math.round((marketTotal+play.points)*10)/10:null};
}
const noVig=(aml,hml)=>{
  if(aml==null||hml==null)return null;
  const p=x=>x<0?-x/(100-x):100/(x+100),a=p(aml),h=p(hml);
  return h/(a+h);
};
const r1=x=>x==null?null:Math.round(x*10)/10;

async function main(){
  const history=await readJson(join(college,'fbs-history.json'))||await readJson(join(root,'scripts','data','fbs-history-seed.json'));
  if(!history?.length)throw new Error('No FBS history');
  const {rows,power,offdef}=replay(history);
  const seasons=[...new Set(history.map(g=>g.season))].sort();
  const first=seasons[1]??seasons[0];   // the first season only warms the ratings up
  // Holdout: each season forecast by a stack fitted only on earlier seasons.
  const holdout=seasons.filter(s=>s>first).map(s=>{
    const st=fitStack(rows.filter(x=>x.g.season>=first&&x.g.season<s));
    const r=grade(st,rows.filter(x=>x.g.season===s));
    return {season:s,games:r.n,mae:r1(r.mae),mktMae:r1(r.mktMae),tMae:r1(r.tMae),mktTMae:r1(r.mktTMae),winPct:r.winPct,ats:r.ats,ou:r.ou};
  });
  const stack=fitStack(rows.filter(x=>x.g.season>=first));
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date());
  const known=g=>[g.homeId,g.awayId].every(id=>Number(id)>0);   // a later playoff round has no teams yet
  const upcoming=rows.filter(x=>x.g.as==null&&x.g.date>=today&&known(x.g));
  // Kickoff forecasts for outdoor games in the next 7 days.
  const geoFile=join(college,'fbs-geo.json');
  const soon=upcoming.filter(x=>Date.parse(x.g.start)<Date.now()+7*86400000);
  const geo=await geocode(soon.filter(x=>!x.g.indoor).map(x=>x.g),await readJson(geoFile)||{});
  const sites=soon.filter(x=>!x.g.indoor).map(x=>{
    const c=geo[(x.g.city||'')+'|'+(x.g.state||'')],hour=kickoffHour(x.g.date,x.g.time);
    return c&&hour?{id:x.g.id,site:{lat:c.lat,lon:c.lon,roof:'outdoors'},hour,location:c.lat+','+c.lon}:null;
  }).filter(Boolean);
  const weather=sites.length?await kickoffForecasts(sites):{};
  for(const x of soon)if(x.g.indoor)weather[x.g.id]={roof:'dome'};
  const team=(g,side)=>({abbr:g[side],name:g[side+'Name'],id:g[side+'Id']});
  // GOING FBS v2 (scripts/fbs-v2.py, research/fbs-v2) is the forecast when it has one; v1 stays beside it.
  // `forecast` stays the plain model (the early-line forward test uses it); `adjusted` counts missing players in bowls and
  // `best` leans on the line (site/fbs-bowls.mjs).
  const v2=await readJson(join(college,'fbs-v2.json')),outs=await readJson(join(college,'fbs-outs.json'));
  const games=upcoming.map(x=>{
    const g=x.g,p=predictStack(stack,x),n=v2?.games?.[g.id];
    const v1f=p?{margin:r1(p.margin),wpH:Math.round(phi(p.margin/stack.sd)*1000)/1000,total:r1(p.total)}:null;
    const forecast=n?{margin:n.margin,wpH:n.wpH,total:n.total}:v1f,read=outs?.games?.[g.id];
    const market=g.spread!=null||g.total!=null?{spread:g.spread,total:g.total,aml:g.aml,hml:g.hml,wpH:noVig(g.aml,g.hml)}:null;
    const o=n&&g.type==='POST'&&read&&Date.now()-Date.parse(read.at)<24*3600000?read:null;
    return {id:g.id,model:n?'v2':'v1',bowl:g.type==='POST',outs:o?{a:o.a,h:o.h,at:o.at}:null,adjusted:o?withMissing(forecast,o.a,o.h):null,best:n?bestEstimate(forecast,market):null,v1:v1f,first:g.firstSpread!=null||g.firstTotal!=null?{spread:g.firstSpread,total:g.firstTotal,at:g.firstAt}:null,date:g.date,time:g.time,start:g.start,a:team(g,'away'),h:team(g,'home'),neutral:!!g.neutral,note:g.note||'',
      venue:g.venue,city:g.city,state:g.state,indoor:!!g.indoor,
      market,forecast,
      weather:weatherNote(weather[g.id],g.total)};
  });
  const names=new Map(history.flatMap(g=>[[g.homeId,[g.home,g.homeName]],[g.awayId,[g.away,g.awayName]]]));
  const ratings=[...power.r].map(([id,net])=>({id,abbr:names.get(id)?.[0],name:names.get(id)?.[1],net:r1(net),
    off:r1(offdef.o.get(id)),def:r1(offdef.d.get(id))})).sort((a,b)=>b.net-a.net).slice(0,25);
  // Early-line forward test: log new games, grade finished ones (kept on the tracker branch).
  const trackerDir=join(root,'site','data','tracker'),fwdFile=join(trackerDir,'fbs-v2-forward.json');
  await mkdir(trackerDir,{recursive:true});
  const log=logForward(await readJson(fwdFile),games);
  await save(fwdFile,log);
  const outsFile=join(trackerDir,'fbs-bowl-outs.json'),outsLog=logOuts(await readJson(outsFile),games);
  await save(outsFile,outsLog);
  const research=await readJson(join(root,'research','fbs-v2','results.json')),side=await readJson(join(root,'research','fbs-v2','side_results.json'));
  const bowls=await readJson(join(root,'research','fbs-bowls','results.json'));
  await mkdir(college,{recursive:true});
  await save(geoFile,geo);
  await save(join(college,'fbs-ensemble.json'),{updated:new Date().toISOString(),seasons:[seasons[0],seasons.at(-1)],
    trained:stack.n,weights:stack.weights,sd:r1(stack.sd),totalSd:r1(stack.totalSd),holdout,games,ratings:v2?.ratings?.length?v2.ratings:ratings,
    ratingsModel:v2?.ratings?.length?'v2':'v1',v2:v2?{updated:v2.updated,through:v2.through}:null,
    research:research?{H1:research.H1,H2:research.H2,H3:research.H3,H4a:research.H4a,H4b:research.H4b,H5:research.H5,anchor:research.anchor_holdout}:null,
    bowls:bowls?{accuracy:bowls.accuracy,B2:bowls.B2,B3:bowls.B3,B5:bowls.B5,season:bowlRecord(log,history),outs:gradeOuts(outsLog,history,v2?.played)}:null,
    side:side||null,forward:gradeForward(log,history)});
  console.log(`FBS ensemble: ${games.length} upcoming games, ${Object.keys(weather).length} with weather, stack on ${stack.n} games.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
