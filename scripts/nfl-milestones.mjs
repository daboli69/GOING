// GOING LONG Incentives & Milestones: what each player still needs for a contract bonus, a record or a round number, and the chance he
// gets there this week. Totals come from nflverse weekly stats; the chance is Kalshi's price at exactly the number he needs.
//   node scripts/nfl-milestones.mjs [--csv week.csv] [--live folder or URL of data/live] [--now ISO]
import {readFile,writeFile,rename,mkdir,stat} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {kickoff,nflName} from '../site/nfl-availability.mjs';
import {parseCsv} from '../site/nfl-trends-core.mjs';
import {BONUSES,RECORDS,TEAM_BONUSES,THROUGH} from '../site/nfl-milestones-list.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=process.env.GOING_DATA||join(root,'site','data');
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const n=x=>Number(x)||0;
// A game's line in each stat. Tackles count solo and assisted, the way the league's own totals do.
export const STATS={passY:r=>n(r.passing_yards),passTD:r=>n(r.passing_tds),rushY:r=>n(r.rushing_yards),rushTD:r=>n(r.rushing_tds),rec:r=>n(r.receptions),recY:r=>n(r.receiving_yards),
  recTD:r=>n(r.receiving_tds),scrimY:r=>n(r.rushing_yards)+n(r.receiving_yards),td:r=>n(r.rushing_tds)+n(r.receiving_tds),sack:r=>n(r.def_sacks),int:r=>n(r.def_interceptions),
  tkl:r=>n(r.def_tackles_solo)+n(r.def_tackles_with_assist)+n(r.def_tackle_assists)};
export const SEASON={passY:[3000,4000,4500,5000],passTD:[20,30,40,50],rushY:[1000,1500,2000],recY:[1000,1500],rec:[100],scrimY:[1500,2000],td:[10,15,20,25],sack:[10,15,20],int:[5,10],tkl:[100,150]};
// Career marks: every `step` from `from` up.
export const CAREER={passY:[10000,5000],passTD:[50,50],rushY:[5000,1000],recY:[5000,1000],rec:[300,100],rushTD:[50,10],recTD:[50,10],sack:[50,10]};
const market={passY:'Passing',rushY:'Rushing',recY:'Receiving',rec:'Receptions'};
const logit=p=>Math.log(p/(1-p)), cost=a=>{const x=Number(a);return !Number.isFinite(x)||!x?null:x>0?100/(x+100):-x/(100-x);};
// Kalshi's chance of `need` or more: the middle of both sides at each posted line, read between the two nearest lines.
export function chanceAt(lines,need){
  const at=need-.5, p=[...new Map(lines.map(q=>[Number(q.line),q])).values()].map(q=>{const o=cost(q.over),u=cost(q.under);return {line:Number(q.line),p:o==null||u==null?null:o/(o+u)};})
    .filter(x=>x.p>0&&x.p<1&&Number.isFinite(x.line)).sort((a,b)=>a.line-b.line);
  const hit=p.find(x=>x.line===at);if(hit)return hit.p;
  const lo=p.filter(x=>x.line<at).at(-1), hi=p.find(x=>x.line>at);
  if(!lo||!hi||hi.line-lo.line>30)return null;
  const w=(at-lo.line)/(hi.line-lo.line);
  return 1/(1+Math.exp(-(logit(lo.p)*(1-w)+logit(hi.p)*w)));
}
// The bet that gets him there: books post yards every 10 (passing every 25), so the need is rounded up to the next one.
export function betFor(stat,need){
  if(['td','rushTD','recTD'].includes(stat))return need===1&&stat==='td'?{market:'Anytime TD',line:.5}:need===1?{market:'Anytime TD',line:.5,loose:true}:stat==='td'&&need===2?{market:'2+ TDs',line:1.5}:null;
  if(stat==='passTD')return {market:'Passing TDs',line:need-.5};
  if(stat==='rec')return {market:'Receptions',line:need-.5};
  const step=stat==='passY'?25:stat==='rushY'||stat==='recY'?10:0;
  return step?{market:{passY:'Passing yards',rushY:'Rushing yards',recY:'Receiving yards'}[stat],line:Math.ceil(need/step)*step-.5}:null;
}
export function build({rows,career,schedule,quotes=[],injuries={},teamNames={},now=Date.now()}){
  const reg=rows.filter(r=>r.season_type==='REG'), P=new Map();
  for(const r of reg){
    let p=P.get(r.player_id);if(!p)P.set(r.player_id,p={id:r.player_id,name:r.player_display_name,games:[],last:0});
    const week=n(r.week);if(week>=p.last){p.last=week;p.team=r.team;p.pos=r.position;}
    p.games.push({week,...Object.fromEntries(Object.entries(STATS).map(([k,f])=>[k,f(r)]))});
  }
  const through=Math.max(0,...reg.map(r=>n(r.week))), season=[...schedule].filter(g=>n(g.week)<=18&&g.id.startsWith(schedule.at(-1).id.slice(0,4)));
  const over=g=>g.sa!=null&&g.sh!=null, left=t=>season.filter(g=>(g.a===t||g.h===t)&&!over(g)).sort((a,b)=>a.date.localeCompare(b.date));
  const byLine=new Map();
  for(const q of quotes){const k=[q.date,nflName(q.player),q.market].join('|');(byLine.get(k)??byLine.set(k,[]).get(k)).push(q);}
  const hurt=new Map(Object.entries(injuries).flatMap(([t,l])=>(l||[]).map(x=>[teamNames[t]+'|'+nflName(x.name),x.status])));
  const byName=new Map();for(const p of P.values()){const k=nflName(p.name);(byName.get(k)??byName.set(k,[]).get(k)).push(p);}
  const find=(name,team)=>{const l=byName.get(nflName(name))??[];return l.find(p=>p.team===team)??(l.length===1?l[0]:null);};
  const sum=(p,s)=>p.games.reduce((a,g)=>a+g[s],0), made=new Map(), missing=[], wrong=[];
  const add=(p,kind,stat,have,target,more={})=>{
    const games=left(p.team), next=games[0], need=+(target-have).toFixed(1);
    if(need>0&&!next)return;
    const status=hurt.get(p.team+'|'+nflName(p.name))??null, avg=sum(p,stat)/p.games.length;
    const lines=next&&market[stat]?byLine.get([next.date,nflName(p.name),market[stat]].join('|')):null;
    const td=need===1&&['td','rushTD','recTD'].includes(stat)&&next?byLine.get([next.date,nflName(p.name),'Anytime TD'].join('|')):null;
    // An anytime TD price covers rushing and receiving scores, so it only stands for one of them when the player scores one way.
    const oneWay=stat==='td'||sum(p,stat)>=.9*sum(p,'td'), chance=need<=0?null:lines?chanceAt(lines,need):td&&oneWay?chanceAt(td,1):null;
    const did=p.games.filter(g=>g[stat]>=need).length, bet=need>0?betFor(stat,need):null;
    const key=p.id;if(!made.has(key))made.set(key,{id:p.id,name:p.name,team:p.team,pos:p.pos,status,game:next?{id:next.id,a:next.a,h:next.h,date:next.date,iso:kickoff(next.date,next.time),week:next.week}:null,left:games.length,needs:[]});
    made.get(key).needs.push({kind,stat,have,target,need:Math.max(0,need),avg:+avg.toFixed(1),did,gp:p.games.length,...(chance!=null?{chance:+chance.toFixed(3)}:{}),...(bet&&!(bet.loose&&!oneWay)?{bet:{market:bet.market,line:bet.line}}:{}),...more});
  };
  for(const [list,kind] of [[BONUSES,'bonus'],[RECORDS,'record']])for(const [name,team,stat,base,target,x,opt] of list){
    const p=find(name,team);if(!p){missing.push(name);continue;}
    const upTo=p.games.filter(g=>g.week<=THROUGH).reduce((a,g)=>a+g[stat],0);if(kind==='bonus'&&upTo!==base)wrong.push(`${name} ${stat}: listed ${base}, stats say ${upTo}`);
    add(p,kind,stat,+(base+p.games.filter(g=>g.week>THROUGH).reduce((a,g)=>a+g[stat],0)).toFixed(1),target,kind==='bonus'?{pays:x,...opt}:{label:x});
  }
  for(const p of P.values()){
    const games=left(p.team).length;if(!games)continue;
    // In reach: he has done it in a game this season, or his usual output over the games left gets close.
    const near=(stat,need)=>need>0&&need<=1.35*games*sum(p,stat)/p.games.length&&(p.games.some(g=>g[stat]>=need)||need<=1.1*games*sum(p,stat)/p.games.length);
    for(const [stat,marks] of Object.entries(SEASON)){const have=sum(p,stat);for(const m of marks)if(near(stat,+(m-have).toFixed(1)))add(p,'season',stat,have,m);}
    const c=career.players[p.id]??{};
    for(const [stat,[from,step]] of Object.entries(CAREER)){
      const have=+((c[stat]??0)+sum(p,stat)).toFixed(1), m=Math.max(from,(Math.floor(have/step)+1)*step);
      if(near(stat,+(m-have).toFixed(1)))add(p,'career',stat,have,m);
    }
  }
  // The same number listed twice (a 1,500-yard bonus is also a 1,500-yard season) shows once, as the bonus or the record.
  for(const x of made.values())x.needs=x.needs.filter((v,i,l)=>!l.some((w,j)=>j<i&&w.stat===v.stat&&w.target===v.target&&w.kind!=='career'&&v.kind!=='career'));
  const players=[...made.values()].sort((a,b)=>(a.game?.iso??'9').localeCompare(b.game?.iso??'9')||a.name.localeCompare(b.name));
  return {updated:new Date(now).toISOString(),season:+schedule.at(-1).id.slice(0,4),through,players,teams:TEAM_BONUSES.map(([name,team,pays])=>({name,team,pays})),missing,wrong};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=(p,otherwise)=>readFile(p,'utf8').then(JSON.parse).catch(e=>{if(otherwise!==undefined)return otherwise;throw e;});
  const live=async f=>/^http/.test(arg('--live')??'')?fetch(arg('--live')+f).then(r=>r.ok?r.json():null):read(join(arg('--live')??join(data,'live'),f),null);
  const schedule=await read(join(data,'nfl-schedule.json')), year=schedule.at(-1).id.slice(0,4), out=join(data,'nfl-milestones.json');
  const now=arg('--now')?Date.parse(arg('--now')):Date.now(), saved=join(root,'.cache',`nfl-week-${year}.csv`), kept=join(root,'.cache','nfl-milestones-week.csv');
  // nflverse posts a game's stats overnight, so a copy up to three hours old is fine.
  let text=arg('--csv')?await readFile(arg('--csv'),'utf8'):null;
  for(const f of [kept,saved])if(!text){const s=await stat(f).catch(()=>null);if(s&&now-s.mtimeMs<3*36e5)text=await readFile(f,'utf8');}
  if(!text){
    const r=await fetch(`https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_${year}.csv`,{signal:AbortSignal.timeout(60000)});
    if(!r.ok)throw new Error('weekly stats HTTP '+r.status);
    text=await r.text();await mkdir(join(root,'.cache'),{recursive:true});await writeFile(kept,text);
  }
  const {nflTeams}=await import('../site/config.mjs');
  const result=build({rows:parseCsv(text),career:await read(join(root,'scripts','data',`nfl-career-${year-1}.json`)),schedule,quotes:[...await live('odds-nfl.json')??[],...await live('nfl-alternate-lines.json')??[]],
    injuries:await live('injuries-nfl.json')??{},teamNames:Object.fromEntries(Object.entries(nflTeams).map(([k,v])=>[v[0],k])),now});
  for(const x of result.wrong)console.log('::warning::Milestones: '+x);
  if(result.missing.length)console.log('::warning::Milestones: not found in the stats: '+result.missing.join(', '));
  delete result.missing;delete result.wrong;
  await writeFile(out+'.tmp',JSON.stringify(result));await rename(out+'.tmp',out);
  const all=result.players.flatMap(p=>p.needs);
  console.log(`Milestones through Week ${result.through}: ${result.players.length} players, ${all.length} marks, ${all.filter(x=>x.chance!=null).length} with a Kalshi chance`);
}
