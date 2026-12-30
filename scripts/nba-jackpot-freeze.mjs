// Fanatics NBA Jackpot forward test (research/jackpot-v2/PREREG.md, part F). Each deploy, before the pick record is
// saved: open the published Jackpot page in headless Chrome, read the five entries it shows (and the book-only entries
// built from the same legs at the same minute), and keep the last capture before the slate's first tip. The page drops games
// that have started, so the first tip comes from the day's schedule, not from the entries. Nights before RESTART are left
// out: Dec 30 is the first night of the selection from research/jackpot-v4. The set beside it uses the prices alone, without GOING's projection and leans. Then grade every
// earlier night against GOING's tracked Kalshi and DraftKings legs: results, and each leg's closing value
// (log of the closing fair chance over the chance at the freeze).
//   node scripts/nba-jackpot-freeze.mjs [--html dump.html] [--now ISO]
import {readFile,writeFile,readdir,rename,mkdir} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {bookChance} from '../site/market-chance.mjs';
import {implied} from '../site/math.mjs';

export const RESTART='2026-12-30';
const root=fileURLToPath(new URL('../',import.meta.url)), tracker=join(root,'site','data','tracker');
const SITE=process.env.SITE_URL||'https://goingplaybook.com/';
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
async function save(path,value){await writeFile(path+'.tmp',JSON.stringify(value));await rename(path+'.tmp',path);}
const run=promisify(execFile);

async function chrome(){
  for(const bin of [process.env.CHROME,'google-chrome','google-chrome-stable','chromium','chromium-browser'].filter(Boolean)){
    try{await run(bin,['--version'],{timeout:10000});return bin;}catch{}
  }
  return null;
}
export function readEntries(html){
  const m=/<script type="application\/json" id="jackpot-entries">([\s\S]*?)<\/script>/.exec(html||'');
  if(!m)return null;
  try{return JSON.parse(m[1]);}catch{return null;}
}
const firstTip=data=>Math.min(...(data?.entries?.entries||[]).flatMap(e=>e.legs.map(l=>Date.parse(l.tip))).filter(Number.isFinite));

// Keep the latest capture before the first tip; later captures (games under way) never replace it.
export function freeze(file,data,now,slate=[]){
  if(!data?.entries)return file;
  const tip=Math.min(firstTip(data),...slate.map(g=>Date.parse(g.iso)).filter(Number.isFinite));
  if(Number.isFinite(tip)&&now>=tip)return file;
  return {date:data.date,captures:(file?.captures||0)+1,frozenAt:new Date(now).toISOString(),frozen:data,graded:null};
}

const legId=l=>[l.game,l.player,l.stat,l.side,Number(l.line)].join('|');
// Results and closing prices from the tracked legs of that date (Kalshi first, then DraftKings).
export function tracked(rows){
  const out=new Map();
  for(const r of rows){
    if(!['won','lost'].includes(r.result))continue;
    const id=legId({game:String(r.game),player:String(r.player),stat:r.stat,side:r.side,line:r.line});
    const prev=out.get(id);
    if(!prev||prev.provider!=='Kalshi'&&r.provider==='Kalshi')out.set(id,r);
  }
  // The entries start from the middle of Kalshi's two prices, so the closing chance is that middle too when both sides were tracked.
  for(const [id,r] of out){
    if(r.provider!=='Kalshi')continue;
    const other=out.get(id.replace(/\|(Over|Under)\|/,(_,s)=>s==='Over'?'|Under|':'|Over|')), a=implied(r.price), b=other?.provider==='Kalshi'?implied(other.price):null;
    if(a>0&&b>0&&a+b>.98&&a+b<=1.04)out.set(id,{...r,middle:(a+1-b)/2});
  }
  return out;
}
// Each player's actual stat, from any tracked line of his: Fanatics posts lines no other book has, and those were never graded.
// 'void' means every tracked line was voided (he did not play), which disqualifies a Jackpot entry.
const statId=l=>[l.game,l.player,l.stat].join('|');
export function actuals(rows){
  const out=new Map();
  for(const r of rows){
    const id=statId(r);
    if(['won','lost'].includes(r.result)&&Number.isFinite(r.value))out.set(id,r.value);
    else if(r.result==='void'&&!out.has(id))out.set(id,'void');
  }
  return out;
}
export function gradeSet(set,legs,actual){
  if(!set)return null;
  const entries=set.entries.map(e=>{
    const graded=e.legs.map(l=>{
      const t=legs.get(legId(l));
      if(!t){
        const value=actual.get(statId(l)), leg={name:l.name,stat:l.stat,side:l.side,line:l.line,clv:null};
        if(value==='void')return {...leg,hit:null,void:true};
        if(!Number.isFinite(value))return {...leg,hit:null};
        return {...leg,hit:l.side==='Under'?value<l.line:value>l.line,stated:l.bookChance};
      }
      const close=t.middle??bookChance(t.price,t.provider);
      return {name:l.name,stat:l.stat,side:l.side,line:l.line,hit:t.result==='won',stated:l.bookChance,
        clv:close&&l.bookChance?Math.log(close/l.bookChance):null};
    });
    const lost=graded.some(g=>g.hit===false||g.void), all=graded.every(g=>g.hit===true);
    return {won:all?true:lost?false:null,bookChance:e.bookChance,goingChance:e.goingChance,legs:graded};
  });
  return {entries,anyHit:entries.some(e=>e.won===true)?true:entries.every(e=>e.won===false)?false:null,anyBook:set.anyBook,anyGoing:set.anyGoing};
}
export function grade(file,legs,actual=new Map()){
  return {page:gradeSet(file.frozen.entries,legs,actual),baseline:gradeSet(file.frozen.baseline,legs,actual),...(file.frozen.stars?{stars:gradeSet(file.frozen.stars,legs,actual)}:{})};
}

// Running record and the pre-registered verdict (30 promo nights).
export function summary(files){
  const nights=files.filter(f=>f.graded?.page&&f.graded.complete&&f.date>=RESTART);
  const legs=nights.flatMap(f=>f.graded.page.entries.flatMap(e=>e.legs)).filter(l=>l.hit!=null);
  const clv=nights.map(f=>f.graded.page.entries.flatMap(e=>e.legs).map(l=>l.clv).filter(Number.isFinite));
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  const flat=clv.flat(), m=mean(flat);
  let ci=null;
  if(clv.filter(a=>a.length).length>=5){
    let a=20261218;const rand=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296;};
    const boots=[];
    for(let i=0;i<2000;i++){const s=clv.map(()=>clv[Math.floor(rand()*clv.length)]).flat();boots.push(mean(s));}
    boots.sort((x,y)=>x-y);ci=[boots[50],boots[1949]];
  }
  const hitRatio=legs.length?legs.filter(l=>l.hit).length/legs.reduce((s,l)=>s+(l.stated||0),0):null;
  const count=set=>nights.reduce((s,f)=>s+(f.graded[set]?.entries||[]).filter(e=>e.won===true).length,0);
  let verdict='Not enough nights yet (30 needed)';
  if(nights.length>=30&&ci){
    verdict=ci[0]>0&&hitRatio>=.95?'Better':ci[1]<0||hitRatio<.85?'Worse':'Same';
  }
  return {nights:nights.length,nightsWithHit:nights.filter(f=>f.graded.page.anyHit).length,
    expectedNightsWithHit:nights.reduce((s,f)=>s+(f.graded.page.anyBook||0),0),
    entriesWon:count('page'),baselineEntriesWon:count('baseline'),starsEntriesWon:count('stars'),legsGraded:legs.length,legsHit:legs.filter(l=>l.hit).length,
    hitsOverStated:hitRatio,meanClosingValue:m,closingValueCi:ci,verdict};
}

async function main(){
  const now=arg('--now')?Date.parse(arg('--now')):Date.now();
  await mkdir(tracker,{recursive:true});
  let html=arg('--html')?await readFile(arg('--html'),'utf8'):null;
  if(!html){
    const bin=await chrome();
    if(!bin){console.warn('Jackpot freeze: no Chrome found; skipping the capture.');}
    else{
      const url=new URL('up/fanatics-nba-jackpot.html?freeze=1',SITE).href;
      try{html=(await run(bin,['--headless=new','--no-sandbox','--disable-gpu','--virtual-time-budget=60000','--dump-dom',url],
        {timeout:120000,maxBuffer:64*1024*1024})).stdout;}catch(e){console.warn('Jackpot freeze: capture failed: '+e.message);}
    }
  }
  const data=readEntries(html);
  if(data?.date){
    const path=join(tracker,`jackpot-entries-${data.date}.json`);
    const slate=await readJson(join(root,'site','data','live',`slate-nba-${data.date}.json`));
    const next=Array.isArray(slate)&&slate.length?freeze(await readJson(path),data,now,slate):await readJson(path);
    if(next)await save(path,next);
    console.log(`Jackpot freeze: ${data.date}, ${data.entries?.entries?.length||0} entries, `+
      (next?.frozenAt===new Date(now).toISOString()?'captured':'kept the pregame capture'));
  }else console.log('Jackpot freeze: no entries on the published page.');
  // Grade finished nights.
  const names=await readdir(tracker).catch(()=>[]);
  const files=[];
  for(const name of names.filter(n=>/^jackpot-entries-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort()){
    const path=join(tracker,name), f=await readJson(path);
    if(!f?.frozen)continue;
    const date=f.date;
    const legFiles=names.filter(n=>n.startsWith(`parlay-legs-${date}`));
    if(legFiles.length&&!f.graded?.complete){
      const rows=(await Promise.all(legFiles.map(n=>readJson(join(tracker,n))))).flat().filter(Boolean);
      const g=grade(f,tracked(rows),actuals(rows));
      const pending=[g.page,g.baseline,g.stars].filter(Boolean).some(s=>s.entries.some(e=>e.won==null));
      f.graded={...g,complete:!pending&&now-Date.parse(f.frozenAt)>36*3600000};
      await save(path,f);
    }
    files.push(f);
  }
  const record={...summary(files),since:RESTART}, strong=await readJson(join(tracker,'jackpot-strong.json'));
  await save(join(tracker,'jackpot-forward.json'),{updated:new Date(now).toISOString(),...record,strong:strong?.sent?{sent:strong.sent,graded:strong.graded,won:strong.won,expected:strong.expected,since:strong.since}:null,
    nightsList:files.filter(f=>f.date>=RESTART).map(f=>({date:f.date,frozenAt:f.frozenAt,anyHit:f.graded?.page?.anyHit??null,anyBook:f.frozen.entries?.anyBook??null,
      baselineAnyHit:f.graded?.baseline?.anyHit??null,starsAnyHit:f.graded?.stars?.anyHit??null}))});
  console.log('Jackpot forward:',JSON.stringify(record));
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
