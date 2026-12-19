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
  const upcoming=rows.filter(x=>x.g.as==null&&x.g.date>=today);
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
  const games=upcoming.map(x=>{
    const g=x.g,p=predictStack(stack,x);
    return {id:g.id,date:g.date,time:g.time,start:g.start,a:team(g,'away'),h:team(g,'home'),neutral:!!g.neutral,note:g.note||'',
      venue:g.venue,city:g.city,state:g.state,indoor:!!g.indoor,
      market:g.spread!=null||g.total!=null?{spread:g.spread,total:g.total,aml:g.aml,hml:g.hml,wpH:noVig(g.aml,g.hml)}:null,
      forecast:p?{margin:r1(p.margin),wpH:Math.round(phi(p.margin/stack.sd)*1000)/1000,total:r1(p.total),
        members:Object.fromEntries(MEMBERS.map(m=>[m,x[m]==null?null:r1(stack.scale[m].a+stack.scale[m].b*x[m])]))}:null,
      weather:weatherNote(weather[g.id],g.total)};
  });
  const names=new Map(history.flatMap(g=>[[g.homeId,[g.home,g.homeName]],[g.awayId,[g.away,g.awayName]]]));
  const ratings=[...power.r].map(([id,net])=>({id,abbr:names.get(id)?.[0],name:names.get(id)?.[1],net:r1(net),
    off:r1(offdef.o.get(id)),def:r1(offdef.d.get(id))})).sort((a,b)=>b.net-a.net).slice(0,25);
  await mkdir(college,{recursive:true});
  await save(geoFile,geo);
  await save(join(college,'fbs-ensemble.json'),{updated:new Date().toISOString(),seasons:[seasons[0],seasons.at(-1)],
    trained:stack.n,weights:stack.weights,sd:r1(stack.sd),totalSd:r1(stack.totalSd),holdout,games,ratings});
  console.log(`FBS ensemble: ${games.length} upcoming games, ${Object.keys(weather).length} with weather, stack on ${stack.n} games.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
