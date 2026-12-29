// A label for every pick on the Book Lag pages, by the rule the Discord alerts use (grade in book-lag-alerts.mjs). A pick that went to
// Discord keeps the label its alert had. The others are labelled here, from what was known before the game: once a game has started its
// picks keep the last label saved before it (tracker file book-lag-labels.json). These do not count in the record of each label.
//   node scripts/book-lag-labels.mjs     (after book-lag.mjs, alert-record.mjs and alert-checks.mjs)
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {ESPN,sportPath,compactInjuries} from '../site/feeds.mjs';
import {injuryLevels,normName} from '../site/quote-core.mjs';
import {isMore} from '../site/book-lag-names.mjs';
import {checksOf,grade,said} from './book-lag-alerts.mjs';
import {dayET} from './propline.mjs';

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url)), keepDays=4;
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
const save=async(p,x)=>{await writeFile(p+'.tmp',JSON.stringify(x));await rename(p+'.tmp',p);};
const keyOf=(sport,f)=>[sport,f.tip,normName(f.name),f.stat,f.side,Number(f.line),Number(f.american)].join('|');

// `saved` is {key: label}; returns the next one and writes f.label on every pick. `hurt(sport)` says whether a player is questionable.
export function labelPicks(picks,{checks,saved={},hurt=()=>false,now}){
  const next=Object.fromEntries(Object.entries(saved).filter(([k])=>now-Date.parse(k.split('|')[1])<keepDays*864e5));
  for(const {sport,pick:f} of picks){
    const key=keyOf(sport,f);
    // A pick flagged just before tip may miss its last build: with no saved label it can still get one while its game is being played.
    if(!f.label&&checks[sport]&&(Date.parse(f.tip)>now||!next[key]&&now-Date.parse(f.tip)<2*36e5)){
      const q={sport:sport.toUpperCase(),player:f.name,market:f.stat,side:f.side,line:f.line,american:f.american,tip:f.tip,...(isMore(f.stat)?{more:true}:{}),flags:hurt(sport,f)?['questionable']:[]};
      next[key]=grade(q,said(q,checks[sport]));
    }else if(f.label)next[key]=f.label;
    f.label??=next[key]??'none';
  }
  return next;
}
async function main(){
  const now=Date.now(), files=['book-lag','alert-record','alert-checks'].map(f=>join(data,f+'.json')), [lag,sent,published]=await Promise.all(files.map(readJson));
  const store=join(data,'tracker','book-lag-labels.json'), saved=await readJson(store)??{}, current=published?.day===dayET(now), levels={};
  await Promise.all(['nba','nfl'].map(async s=>{
    const report=await fetch(`${ESPN}/${sportPath[s]}/injuries`,{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    if(report)levels[s]=injuryLevels(compactInjuries(report));else console.log('::warning::Book Lag labels: no '+s.toUpperCase()+' injury report.');
  }));
  const picks=[...(lag?.today||[]).map(pick=>({sport:'nba',pick})),...['nba','nfl'].flatMap(sport=>(sent?.today?.[sport]||[]).map(pick=>({sport,pick})))];
  const next=labelPicks(picks,{checks:current?{nba:checksOf(published,'nba'),nfl:checksOf(published,'nfl')}:{},saved,now,hurt:(s,f)=>levels[s]?.(f.name,[])==='questionable'});
  await mkdir(join(data,'tracker'),{recursive:true});await save(store,next);
  if(lag)await save(files[0],lag);
  if(sent)await save(files[1],sent);
  const n={};for(const {pick} of picks)n[pick.label]=(n[pick.label]||0)+1;
  console.log('Book Lag labels: '+(Object.entries(n).map(([k,v])=>v+' '+k).join(', ')||'no picks')+'.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
