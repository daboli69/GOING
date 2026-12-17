// GOING UP Trends publisher. History: every regular-season NBA game since 2022-23 with ESPN's closing line
// (scripts/data/nba-trends-seed.json, backfilled 2026-12-17) plus games added since, kept on the tracker branch
// (tracker/nba-trends-games-update.json). Each run adds newly final games with their closing lines, mines trends for
// today's games, keeps the trends published before each tip-off, and grades them once games are final.
//   node scripts/nba-trends.mjs [--date YYYY-MM-DD]
// Writes site/data/nba-trends.json (page) and site/data/nba-trends-games.json (Trend Builder history).
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {teamRows,mineTrends,grade,pick,NBA_TRENDS_VERSION} from '../site/nba-trends-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=join(root,'site','data'), tracker=join(data,'tracker');
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const eastern=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
async function save(path,value){await writeFile(path+'.tmp',JSON.stringify(value));await rename(path+'.tmp',path);}
const ESPN='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard';
const CORE='https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events';
const PREF=['consensus','ESPN BET','DraftKings','Caesars Sportsbook','MGM','teamrankings'];
const getJson=async url=>{
  for(let i=0;i<3;i++){
    try{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});if(r.ok)return r.json();}catch{}
    await new Promise(res=>setTimeout(res,1000*(i+1)));
  }
  return null;
};
async function closingLine(id){
  const d=await getJson(`${CORE}/${id}/competitions/${id}/odds?limit=50`);
  const items=(d?.items||[]).filter(i=>!/live/i.test(i.provider?.name||''))
    .sort((a,b)=>(PREF.indexOf(a.provider.name)+99)%99-(PREF.indexOf(b.provider.name)+99)%99);
  const i=items.find(i=>i.spread!=null||i.overUnder!=null);
  return i?{sp:i.spread??null,tot:i.overUnder??null,hml:i.homeTeamOdds?.moneyLine??null,aml:i.awayTeamOdds?.moneyLine??null,src:i.provider.name}:{};
}
const season=date=>{const [y,m]=date.split('-').map(Number);return m>=8?y+1:y;};
async function slate(date){
  const sb=await getJson(ESPN+'?dates='+date.replaceAll('-',''));
  return (sb?.events||[]).filter(e=>e.season?.type===2||e.season?.slug==='regular-season').map(e=>{
    const c=e.competitions[0], home=c.competitors.find(x=>x.homeAway==='home'), away=c.competitors.find(x=>x.homeAway==='away');
    const state=e.status?.type?.state;
    return {id:e.id,season:season(date),date,tip:e.date,h:home.team.abbreviation,a:away.team.abbreviation,state,
      ...(state==='post'?{hs:Number(home.score),as:Number(away.score)}:{})};
  });
}

async function main(){
  await mkdir(tracker,{recursive:true});
  const today=arg('--date')||eastern(new Date());
  const seed=await readJson(join(root,'scripts','data','nba-trends-seed.json'))||[];
  const update=await readJson(join(tracker,'nba-trends-games-update.json'))||[];
  const games=new Map([...seed,...update].map(g=>[String(g.id),g]));
  const known=[...games.values()].map(g=>g.date).sort().at(-1)||today;
  // Newly final games since the last known date (at most 21 days back), with closing lines.
  const added=[];
  for(let t=Math.max(Date.parse(known+'T12:00Z'),Date.parse(today+'T12:00Z')-21*86400000);t<Date.parse(today+'T12:00Z');t+=86400000){
    const date=new Date(t).toISOString().slice(0,10);
    for(const g of await slate(date)){
      if(g.state!=='post'||games.get(String(g.id))?.hs!=null)continue;
      const line=await closingLine(g.id);
      const row={id:String(g.id),season:g.season,date,tip:g.tip,h:g.h,a:g.a,hs:g.hs,as:g.as,...line};
      games.set(row.id,row);added.push(row);
    }
  }
  const seedIds=new Set(seed.map(g=>String(g.id)));
  await save(join(tracker,'nba-trends-games-update.json'),[...games.values()].filter(g=>!seedIds.has(String(g.id))));
  // Today's games with their current lines.
  const tonight=[];
  for(const g of await slate(today)){
    if(g.state!=='pre')continue;
    tonight.push({id:String(g.id),season:g.season,date:today,tip:g.tip,h:g.h,a:g.a,...await closingLine(g.id)});
  }
  const history=[...games.values()].filter(g=>g.date<today);
  const rows=teamRows([...history,...tonight.filter(g=>!games.has(g.id))]);
  const past=rows.filter(r=>r.margin!=null), todayRows=rows.filter(r=>r.date===today&&r.margin==null);
  // Publish: trends for games not yet started; earlier publications for started games are kept as they were.
  const published=await readJson(join(tracker,'nba-trends-published.json'))||{};
  const entry=published[today]||{};
  for(const r of todayRows){
    const trends=mineTrends(past,r).map(t=>({ids:t.ids,market:t.market,back:t.back,w:t.w,l:t.l,p:t.p,expected:t.expected,pick:pick(t,r)}));
    entry[r.id+'|'+r.team]={id:r.id,team:r.team,opp:r.opp,home:r.home,line:r.line,total:r.total,ml:r.ml,trends};
  }
  if(Object.keys(entry).length)published[today]=entry;
  // Grade everything published once its game is final.
  const finals=new Map(past.map(r=>[r.id+'|'+r.team,r]));
  const graded=[];
  for(const [date,teams] of Object.entries(published))for(const [k,t] of Object.entries(teams)){
    const r=finals.get(k);
    if(!r)continue;
    for(const tr of t.trends){tr.result=grade(tr,r);graded.push({date,market:tr.market,result:tr.result});}
    t.final={margin:r.margin,cover:r.cover,over:r.over};
  }
  await save(join(tracker,'nba-trends-published.json'),published);
  const tally=list=>({w:list.filter(x=>x.result>0).length,l:list.filter(x=>x.result<0).length,p:list.filter(x=>x.result===0).length});
  const dates=Object.keys(published).sort();
  const yesterday=dates.filter(d=>d<today).at(-1);
  const byGame=teams=>{const out={};for(const t of Object.values(teams))(out[t.id]??=[]).push(t);return Object.values(out);};
  await save(join(data,'nba-trends.json'),{version:NBA_TRENDS_VERSION,updated:new Date().toISOString(),today,
    tonight:{date:today,games:tonight.map(g=>({...g,teams:[entry[g.id+'|'+g.a],entry[g.id+'|'+g.h]].filter(Boolean)}))},
    yesterday:yesterday?{date:yesterday,games:byGame(published[yesterday])}:null,
    record:{since:dates[0]||today,all:tally(graded),su:tally(graded.filter(x=>x.market==='su')),ats:tally(graded.filter(x=>x.market==='ats')),ou:tally(graded.filter(x=>x.market==='ou')),
      byDate:dates.filter(d=>d<today).map(d=>({date:d,...tally(graded.filter(x=>x.date===d))}))},
    history:{games:history.length,from:history[0]?.date,through:history.at(-1)?.date}});
  await save(join(data,'nba-trends-games.json'),history.map(g=>[g.id,g.season,g.date,g.h,g.a,g.hs,g.as,g.sp,g.tot,g.hml,g.aml]));
  console.log(`NBA trends: ${history.length} games through ${history.at(-1)?.date} (${added.length} added), ${tonight.length} games today, ${graded.length} published trends graded.`);
}
await main();
