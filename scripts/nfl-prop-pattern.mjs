// NFL Prop Pattern board data: site/data/nfl-prop-pattern.json from the live Kalshi prop board (site/data/live/nfl-alternate-lines.json).
//   node scripts/nfl-prop-pattern.mjs
// The pattern was found by looking at graded legs, so the rule is frozen from TEST.since and every play is logged at the first
// price it qualified at (site/data/tracker/nfl-prop-pattern-log.json, kept on the tracker branch), graded from the final box
// score and judged after Kalshi's fee. The verdict is fixed in advance: TEST.decision graded plays.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patternPicks,PATTERN} from '../site/prop-pattern-core.mjs';
import {nflBoxGrade,loadNflFinals} from './nfl-finals.mjs';
import {kickoff} from '../site/nfl-availability.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'site','data');
const read=n=>readFile(join(data,n),'utf8').then(JSON.parse).catch(()=>null);
const save=async(n,v)=>{const f=join(data,n);await mkdir(dirname(f),{recursive:true});await writeFile(f+'.tmp',JSON.stringify(v));await rename(f+'.tmp',f);};

export const TEST={since:'2026-12-22',decision:300};
const pickKey=p=>[p.date,p.game,p.player,p.key].join('|');

// One entry per player, market and game: the first price that qualified before kickoff. Later prices never replace it.
export function logPicks(log,picks,schedule,now){
  const seen=new Set(log.map(p=>p.k)),out=[...log];
  for(const p of picks){
    const k=pickKey(p),g=schedule.find(g=>g.date===p.date&&g.a+'@'+g.h===p.game);
    if(seen.has(k)||!g)continue;
    const start=kickoff(g.date,g.time);
    if(!(Date.parse(start)>now))continue;
    seen.add(k);
    out.push({k,date:p.date,start,gid:g.id,game:p.game,team:p.team??null,player:p.player,market:p.key,side:p.side,line:p.line,price:p.price,
      fair:p.fair,chance:p.chance,paid:p.paid,loggedAt:new Date(now).toISOString(),result:null});
  }
  return out;
}
export function gradePicks(log,boxes,now){
  return log.map(p=>{
    if(p.result)return p;
    const box=boxes.get(p.gid),[a,h]=p.game.split('@');
    for(const team of p.team?[p.team]:[a,h]){
      const g=nflBoxGrade(box,{...p,team},now);
      if(g)return {...p,value:g.value,result:g.result,gradedAt:g.graded};
    }
    return now-Date.parse(p.start)>6*86400_000?{...p,result:'void',gradedAt:new Date(now).toISOString()}:p;
  });
}
// Hits minus what was paid, fees in, with each game counted once.
export function patternRecord(log){
  const done=log.filter(p=>['won','lost'].includes(p.result)),n=done.length,games=new Map();
  let net=0,paid=0,won=0;
  for(const p of done){
    const y=Number(p.result==='won'),d=y-p.paid,g=games.get(p.gid)??[0,0];
    won+=y;paid+=p.paid;net+=d;g[0]+=d;g[1]++;games.set(p.gid,g);
  }
  const G=games.size,edge=n?net/n:null;
  const se=G>1?Math.sqrt(G/(G-1)*[...games.values()].reduce((s,[x,m])=>s+(x-edge*m)**2,0))/n:null;
  const low=se==null?null:edge-1.96*se,high=se==null?null:edge+1.96*se;
  return {since:TEST.since,decision:TEST.decision,logged:log.length,pending:log.filter(p=>!p.result).length,n,games:G,won,
    hit:n?won/n:null,paid:n?paid/n:null,edge,low,high,
    verdict:n<TEST.decision?'open':low>0?'beats the price':'does not beat the price'};
}

export async function build(now=new Date(),{finals=loadNflFinals}={}){
  const rows=await read('live/nfl-alternate-lines.json');
  if(!Array.isArray(rows))return null;
  const nowMs=now.getTime(),schedule=await read('nfl-schedule.json')||[];
  const open=new Map(schedule.map(g=>[g.a+'@'+g.h+'|'+g.date,g.sa==null&&Date.parse(kickoff(g.date,g.time))>nowMs]));
  const picks=patternPicks(rows).filter(p=>open.get(p.game+'|'+p.date)??true);
  const name='tracker/nfl-prop-pattern-log.json';
  let log=logPicks(await read(name)||[],picks,schedule,nowMs);
  const due=new Set(log.filter(p=>!p.result&&nowMs-Date.parse(p.start)>3*3600_000).map(p=>p.gid));
  if(due.size)log=gradePicks(log,await finals(schedule,due),nowMs);
  const captured=rows.map(r=>r.capturedAt).filter(Boolean).sort().at(-1)||null;
  return {log,name,board:{updated:now.toISOString(),capturedAt:captured,tier:'B',slope:PATTERN.slope,offsets:PATTERN.offsets,evidence:PATTERN.evidence,record:patternRecord(log),picks}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=await build();
  if(!out){console.log('NFL prop pattern: no prop board.');process.exit(0);}
  await save(out.name,out.log);await save('nfl-prop-pattern.json',out.board);
  console.log(`NFL prop pattern: ${out.board.picks.length} plays from the board captured ${out.board.capturedAt}; ${out.log.length} logged, ${out.board.record.n} graded.`);
}
