// What the pick tracker records, keeps and drops when lines move, feeds are incomplete or a tool breaks. Every run uses the real
// scripts/track.mjs on a frozen slate in its own temporary folder, with the clock stopped and the network off.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {day,now,root,slate,track,write} from './fixtures/capture-slate.mjs';
import {feedGaps,judgeCaptures,runCapture,withdrawn} from '../scripts/pick-capture.mjs';
import {healthProblems} from '../scripts/health.mjs';
import {captureKey} from '../site/pick-core.mjs';

const later=day+'T16:00:00Z';
const odds={nba:'live/odds-nba-'+day+'.json',nhl:'live/odds-nhl-'+day+'.json',nfl:'live/odds-nfl.json'};
async function folder(t,files){
  const dir=await mkdtemp(join(tmpdir(),'going-capture-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await write(dir,files);return dir;
}
async function ran(dir,at=now){const r=await track(dir,{at});assert.equal(r.status,0,r.out);return r;}
const fresh=(files,missing=[])=>{files['live/manifest.json']={updated:day+'T15:50:00Z',missing};return files;};
const of=(run,sport)=>[...run.picks.values()].filter(p=>p.sport===sport);
const gone=(a,b)=>[...a.picks.values()].filter(p=>!b.picks.has(p.k));
const golden=async()=>JSON.parse(await readFile(new URL('./fixtures/capture-golden.json',import.meta.url),'utf8'));

/* ---------- independent of the pages ---------- */
test('the tracker and the pick files load no page, and hold no HTML',async()=>{
  const seen=new Set(), walk=async file=>{
    if(seen.has(file))return;seen.add(file);
    const source=await readFile(file,'utf8');
    for(const [,path] of source.matchAll(/(?:^|\n)\s*(?:import|export)[^;]*?from\s*['"](\.[^'"]+)['"]/g))await walk(resolve(dirname(file),path));
  };
  await walk(join(root,'scripts/track.mjs'));
  const loaded=[...seen].map(f=>f.slice(root.length));
  assert.ok(loaded.includes('site/nba-picks.mjs')&&loaded.length>20);
  assert.deepEqual(loaded.filter(f=>/^site\/(ui|app|views|nba|nfl|nhl)\.mjs$/.test(f)),[]);
  for(const file of ['scripts/track.mjs','scripts/pick-capture.mjs','site/pick-core.mjs','site/nba-picks.mjs','site/nfl-picks.mjs','site/nhl-picks.mjs']){
    const code=(await readFile(join(root,file),'utf8')).replace(/\/\/.*$/gm,'');
    assert.doesNotMatch(code,/data-play|document\.|localStorage|innerHTML|<\/?(?:span|table|button|input|div)|\.f\.|viewSetup/,file);
  }
});

test('captures are the same with every page file deleted, and with the page markup and row limits changed',async t=>{
  const want=(await golden()).map(p=>p.k+'|'+p.odds+'|'+p.line).sort();
  const code=await mkdtemp(join(tmpdir(),'going-code-'));t.after(()=>rm(code,{recursive:true,force:true}));
  await cp(join(root,'scripts'),join(code,'scripts'),{recursive:true});
  await cp(join(root,'site'),join(code,'site'),{recursive:true,filter:path=>path!==join(root,'site/data')});
  const check=async()=>{
    const run=await track(await folder(t,slate()),{script:join(code,'scripts/track.mjs')});
    assert.equal(run.status,0,run.out);
    assert.deepEqual([...run.picks.values()].map(p=>p.k+'|'+p.odds+'|'+p.line).sort(),want);
  };
  // Another name for the attribute, five rows a page, and a different default filter.
  for(const [file,from,to] of [['ui.mjs',' data-play="',' data-pick="'],['nba.mjs','limit:50','limit:5'],['nhl.mjs','list.length:100','list.length:3'],['config.mjs',"pricing:'All players'","pricing:'Priced only'"]]){
    const path=join(code,'site',file),source=await readFile(path,'utf8');
    assert.ok(source.includes(from),file+' no longer has '+from);
    await writeFile(path,source.replace(from,to));
  }
  await check();
  for(const file of ['ui','app','views','nba','nfl','nhl'])await rm(join(code,'site',file+'.mjs'));
  await check();
});

test('each page offers the picks its tool records, whatever it is sorted by',async()=>{
  const [{current:S},{routes,viewSetup},{nbaPage},{nflPage},{nhlPage}]=await Promise.all(['ui','config','nba','nfl','nhl'].map(f=>import(`../site/${f}.mjs`)));
  globalThis.localStorage??={getItem:()=>null,setItem(){}};
  const files=slate(), records=await golden(), text=s=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
  const offered=(page,sport,id,title,f={},hash='')=>{
    S.route=routes.find(r=>r.sport===sport&&r.id===id&&(!title||r.title===title));S.f={...viewSetup(S.route,hash),...f};
    return [...page().matchAll(/data-play="([^"]*)"/g)].map(m=>JSON.parse(text(m[1]))).filter(p=>p.line!=null).map(p=>captureKey(p)+'|'+(p.odds??'none')).sort();
  };
  const recorded=(tool,test=()=>true)=>records.filter(p=>p.tools[tool]&&test(p)).map(p=>p.k+'|'+(p.odds??'none')).sort();
  const starting=list=>list.filter(k=>!/\|(401910208|2026020642)\|/.test(k));   // games already under way are drawn but not recorded
  for(const sort of [null,{table:'nba-props',col:0,desc:true}]){
    Object.assign(S,{day,today:day,data:files['nba-2027.json'],odds:files[odds.nba],injuries:{},games:files['live/slate-nba-'+day+'.json'],game:null,sort});
    assert.deepEqual(starting(offered(nbaPage,'nba','nba-props','All Props',{'rows:nba-props':Infinity})),recorded('nba-props'));
  }
  Object.assign(S,{ice:2026,sort:null,data:files['nhl-20262027.json'],odds:files[odds.nhl],lineups:{},games:files['live/slate-nhl-'+day+'.json']});
  for(const [title,tool] of [['Best Plays','nhl-best'],['Goals','nhl-goals'],['Points','nhl-points'],['Saves','nhl-saves']])
    assert.deepEqual(starting(offered(nhlPage,'nhl','nhl-props',title)),recorded(tool),tool);
  const schedule=files['nfl-schedule.json'],week=schedule.filter(g=>g.week===17),report=files['live/nfl-availability.json'];
  Object.assign(S,{year:2026,week:17,data:{...files['nfl-2026.json'],schedule},odds:files[odds.nfl],injuries:report.teams,nflAvailability:report,nflProjections:null,games:week});
  for(const g of week){
    S.game=g;const teams={away:g.a,home:g.h};
    for(const view of ['Receiving','Rushing','Passing'])
      assert.deepEqual(offered(nflPage,'nfl','nfl-props',view,teams,'#'+view.toLowerCase()),recorded('nfl-props',p=>p.game===g.id&&p.market===view),view);
    assert.deepEqual(offered(nflPage,'nfl','td',null,teams),recorded('nfl-td',p=>p.game===g.id));
  }
});

/* ---------- lines that move, vanish or repeat ---------- */
test('more than 50 rows, both sides, one-sided prices and two tools on one pick are all recorded; bench players and started games are not',async t=>{
  const run=await ran(await folder(t,slate())), nba=of(run,'nba');
  assert.ok(new Set(nba.map(p=>p.id+p.market)).size>50);
  assert.ok(nba.some(p=>p.side==='Under')&&nba.some(p=>p.side==='Over'));
  const at=(id,market,side)=>run.picks.get(['nba',day,'401910207',id,market,side].join('|'));
  assert.equal(at('5007','Points','Under'),undefined,'an Under without a price is no pick');
  assert.equal(at('5008','Rebounds','Over').odds,null,'an Over line without a price is kept without one');
  assert.equal(at('5009','Threes','Over'),undefined,'a quote without a line is no pick');
  assert.equal(at('5003','Points','Over').player,"D'Angelo O'Test NumberDa");
  assert.equal(at('5016','Points','Over'),undefined,'under 12 minutes a game');
  assert.ok([...run.picks.values()].every(p=>Date.parse(p.start)>Date.parse(now)));
  assert.ok(of(run,'nhl').some(p=>p.tools['nhl-best']&&p.tools['nhl-goals'])&&of(run,'nfl').some(p=>p.tools['nfl-best']&&p.tools['nfl-props']));
  assert.ok(!of(run,'nfl').some(p=>p.id==='MIA4'&&p.market==='Receiving'),'a player ruled out has no pick');
});

test('a moved line and price update the record once and keep the first ones seen',async t=>{
  const files=slate(),dir=await folder(t,files),first=await ran(dir),k=['nba',day,'401910207','5000','Points','Over'].join('|');
  const q=files[odds.nba].find(q=>q.market==='Points');q.line+=1;q.over='-125';
  await write(dir,fresh(files));
  const second=await ran(dir,later),p=second.picks.get(k);
  assert.deepEqual([p.line,p.odds,p.at],[21.5,'-125','2026-12-28T16:00:00.000Z']);
  assert.deepEqual(p.first,first.picks.get(k).first);
  assert.equal(p.first.odds,'+105');
  assert.equal(second.picks.size,first.picks.size,'the same picks again, no copies');
  const third=await ran(dir,later);
  assert.deepEqual([...third.picks],[...second.picks],'running again changes nothing');
});

test('a withdrawn line is dropped after a complete capture, and only that line',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir);
  const name=files[odds.nba][0].player;
  files[odds.nba]=files[odds.nba].filter(q=>!(q.player===name&&q.market==='Points'));
  await write(dir,fresh(files));
  const after=await ran(dir,later);
  assert.deepEqual(gone(before,after).map(p=>p.k).sort(),['Over','Under'].map(side=>['nba',day,'401910207','5000','Points',side].join('|')));
  assert.deepEqual(after.index.capture.problems,[]);
  assert.match(after.out,/2 pulled lines dropped/);
});

test('nothing changes on a pick once its game has started',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir);
  for(const q of files[odds.nba]){q.over='+999';q.line+=5;}
  files[odds.nba].length=20;
  files['live/manifest.json']={updated:day+'T23:40:00Z',missing:[]};
  await write(dir,files);
  const after=await ran(dir,day+'T23:45:00Z');
  assert.deepEqual(of(after,'nba'),of(before,'nba'));
});

test('graded picks and older months are left exactly as they were',async t=>{
  const files=slate(),dir=await folder(t,files),first=await ran(dir);
  const [done]=of(first,'nba'),graded={...done,value:31,result:'won',graded:day+'T15:30:00Z'};
  const old={...done,k:'nba|2026-10-30|1|5000|Points|Over',date:'2026-10-30',game:'1',start:'2026-10-30T23:00:00Z',value:9,result:'lost',corrections:[{from:8,result:'lost',at:'x'}]};
  const path=join(dir,'tracker/picks-2026-12.json'),rows=JSON.parse(await readFile(path,'utf8')).map(p=>p.k===done.k?graded:p);
  await writeFile(path,JSON.stringify(rows));
  await write(dir,fresh({...files,'tracker/picks-2026-10.json':[old]}));
  const history=await readFile(join(dir,'tracker/picks-2026-10.json'),'utf8');
  const after=await ran(dir,later);
  assert.deepEqual(after.picks.get(done.k),graded);
  assert.equal(await readFile(join(dir,'tracker/picks-2026-10.json'),'utf8'),history);
});

test('an empty slate is a successful run with nothing to record',async t=>{
  const files=slate();
  for(const s of ['nba','nhl'])files['live/slate-'+s+'-'+day+'.json']=files[odds[s]]=[];
  files['nfl-schedule.json']=files['nfl-schedule.json'].filter(g=>g.sa!=null);
  const run=await ran(await folder(t,files));
  assert.deepEqual([run.picks.size,run.index.picks,run.index.capture.problems],[0,0,[]]);
  assert.doesNotMatch(run.out,/::warning::/);
});

/* ---------- incomplete feeds ---------- */
test('an incomplete feed never drops a pick, a price or a tool, and still records what it has',async t=>{
  for(const [name,damage,missing] of [
    ['prices reported missing',files=>{files[odds.nba]=files[odds.nba].slice(0,10);},['prices nba (Points)']],
    ['slate reported missing',files=>{files[odds.nba]=files[odds.nba].slice(0,10);},['slate nba '+day]],
    ['injuries reported missing',files=>{files[odds.nba]=files[odds.nba].slice(0,10);},['injuries nba']],
    ['no price file',files=>{delete files[odds.nba];},[]],
    ['no slate file',files=>{delete files['live/slate-nba-'+day+'.json'];},[]],
    ['no injury file',files=>{delete files['live/injuries-nba.json'];files[odds.nba]=files[odds.nba].slice(0,10);},[]],
    ['an empty price list',files=>{files[odds.nba]=[];},[]],
    ['no season archive',files=>{delete files['nba-2027.json'];},[]]]){
    const files=slate(),dir=await folder(t,files),before=await ran(dir);
    damage(files);
    await rm(dir,{recursive:true});await write(dir,fresh(files,missing));
    await write(dir,{'tracker/picks-2026-12.json':[...before.picks.values()].filter(p=>p.date<'2027'),'tracker/picks-2027-01.json':[...before.picks.values()].filter(p=>p.date>='2027')});
    const after=await ran(dir,later);
    assert.deepEqual(gone(before,after).map(p=>p.k),[],name);
    const prices=p=>[p.k,p.odds,Object.keys(p.tools).sort()];
    assert.deepEqual(of(after,'nba').map(prices),of(before,'nba').map(prices),name);
    assert.deepEqual(of(after,'nfl').map(p=>p.k),of(before,'nfl').map(p=>p.k),name+': the other sports carry on');
  }
});

test('a goal line keeps its last price and its Best Plays label when an incomplete feed leaves the price out',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir);
  const p=of(before,'nhl').find(p=>p.tools['nhl-best']&&p.market==='Anytime Goals');
  files[odds.nhl]=files[odds.nhl].filter(q=>q.market!=='Anytime Goals');
  await write(dir,fresh(files,['prices nhl (Anytime Goals)']));
  assert.deepEqual((await ran(dir,later)).picks.get(p.k),p);
  // The same gap in a complete feed means the price is gone.
  await write(dir,fresh(files));
  const after=(await ran(dir,later)).picks.get(p.k);
  assert.ok(!after||after.odds==null&&!after.tools['nhl-best']);
});

test('a damaged price file is reported and counts as incomplete',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir);
  await write(dir,fresh(files));await writeFile(join(dir,odds.nba),'[{"player":');
  const after=await ran(dir,later);
  assert.deepEqual(gone(before,after),[]);
  assert.match(after.out,/::warning::Pick tracker could not read live\/odds-nba/);
});

test('no live manifest at all: picks are recorded and none is dropped',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir);
  files[odds.nhl]=files[odds.nhl].slice(0,4);await write(dir,files);await rm(join(dir,'live/manifest.json'));
  const after=await ran(dir,later);
  assert.deepEqual(gone(before,after),[]);
});

/* ---------- tools that fail ---------- */
test('one failing sport keeps its picks while the others drop withdrawn lines, and the health report says so',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir);
  files['nba-2027.json'].pg['5001']=null;files['nba-2027.json'].pg['5002']={not:'a list'};
  files[odds.nba]=files[odds.nba].slice(0,3);
  const saves=files[odds.nhl].find(q=>q.market==='Saves');
  files[odds.nhl]=files[odds.nhl].filter(q=>q!==saves);
  await write(dir,fresh(files));
  const after=await ran(dir,later);
  assert.deepEqual(of(after,'nba'),of(before,'nba'),'NBA records are untouched');
  assert.ok(gone(before,after).length===1&&gone(before,after)[0].player===saves.player,'the withdrawn NHL line is still dropped');
  assert.equal(after.index.capture.held,of(before,'nba').length);
  assert.deepEqual(after.index.capture.problems.map(p=>p.key),['nba nba-props','nba players']);
  assert.match(after.out,/::warning::Pick capture: nba 2026-12-28: nba-props failed/);
  const texts=healthProblems({tracker:after.index},Date.parse(later)).filter(p=>p.key.startsWith('picks:')).map(p=>p.text);
  assert.equal(texts.length,2);assert.match(texts[0],/^Pick tracker: nba 2026-12-28: nba-props failed/);
});

test('one failing tool on one game keeps its records and labels; other tools and games are judged as usual',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir),game='2026_17_KC_LAC',at=Date.parse(later);
  // A projection row without its numbers breaks Player Props for KC only. Best Plays and TD Data do not read projections.
  const player=files['nfl-2026.json'].players.KC1[0].replace(/[^A-Za-z]/g,'').toLowerCase();
  files['live/nfl-projections.json']={season:2026,week:17,players:{['2027-01-02|KC|LAC|'+player]:{updated:at-3600_000,name:'x',position:'RB'}}};
  const lost=(g,m)=>q=>q.a+q.h===g&&q.market===m&&q.line!=null;
  const pulled=[files[odds.nfl].find(lost('KCLAC','Rushing')),files[odds.nfl].find(lost('BUFMIA','Rushing')),files[odds.nfl].find(q=>q.a==='KC'&&q.market==='First TD')];
  files[odds.nfl]=files[odds.nfl].filter(q=>!pulled.includes(q));
  await write(dir,fresh(files));
  const after=await ran(dir,later),left=gone(before,after);
  assert.ok(after.index.capture.problems.length>=1&&after.index.capture.problems.every(p=>/nfl-props \(\w+\) failed on 2026_17_KC_LAC/.test(p.text)),JSON.stringify(after.index.capture.problems));
  const had=(q,m)=>of(before,'nfl').filter(p=>p.player===q.player&&p.market===m);
  assert.ok(had(pulled[0],'Rushing').length&&had(pulled[0],'Rushing').every(p=>after.picks.has(p.k)),'the broken tool cannot confirm its own line is gone');
  assert.deepEqual(left.map(p=>p.k).sort(),[...had(pulled[1],'Rushing'),...had(pulled[2],'First TD')].map(p=>p.k).sort(),'lines of working tools and games are dropped');
  for(const p of of(before,'nfl').filter(p=>p.game===game&&p.tools['nfl-props']))assert.deepEqual(after.picks.get(p.k).tools['nfl-props'],p.tools['nfl-props'],p.k);
});

test('a tool that suddenly finds nothing while its prices are still posted is a fault, not a withdrawal',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir);
  files['nba-2027.json']={...files['nba-2027.json'],players:{},pg:{}};
  await write(dir,fresh(files));
  const after=await ran(dir,later);
  assert.deepEqual(of(after,'nba'),of(before,'nba'));
  assert.match(after.index.capture.problems[0].text,/nba-props found no picks although \d+ of its prices are posted/);
});

test('players missing from a damaged archive keep their picks, while real withdrawals still drop',async t=>{
  const files=slate(),dir=await folder(t,files),before=await ran(dir),archive=files['nba-2027.json'];
  const [gone1,gone2]=of(before,'nba').map(p=>p.id).filter((id,i,all)=>all.indexOf(id)===i).slice(1,3);
  delete archive.players[gone1];delete archive.pg[gone2];
  files[odds.nba]=files[odds.nba].filter(q=>!(q.player===files[odds.nba][0].player&&q.market==='Points'));
  await write(dir,fresh(files));
  const after=await ran(dir,later);
  assert.deepEqual([...new Set(gone(before,after).map(p=>p.id+p.market))],['5000Points']);
  assert.match(after.index.capture.problems[0].text,/2 players with recorded picks are missing from the season archive/);
});

/* ---------- the rules on their own ---------- */
test('capture results tell a failure, an empty tool and a tool with picks apart',()=>{
  const games=new Map([['1',{id:'1',a:'A',h:'B'}],['2',{id:'2',a:'C',h:'D'}]]), job=(tool,run,more={})=>runCapture({tool,markets:['Points'],run,...more});
  assert.deepEqual([job('x',()=>[{a:NaN,b:undefined}]).picks,job('x',()=>[]).status,job('x',()=>{throw new Error('no data');}).error,job('x',()=>null).status],[[{a:null}],'empty','no data','failed']);
  const one=judgeCaptures([job('x',()=>{throw new Error('bad');},{games:[1]}),job('y',()=>[])],{games});
  assert.deepEqual([...one.unsure],['1|x']);
  assert.equal(withdrawn({game:'1',tools:{x:{},y:{}}},one.unsure),false);
  assert.equal(withdrawn({game:'1',tools:{y:{}}},one.unsure),true);
  assert.equal(withdrawn({game:'2',tools:{x:{}}},one.unsure),true);
  const quotes=[{market:'Points',line:1,a:'A',h:'B'}],pending=[{tools:{x:{}}}], empty=()=>[job('x',()=>[],{everyQuote:true}),job('best',()=>[])];
  assert.equal(judgeCaptures(empty(),{games,quotes,pending}).unsure.size,4,'its inputs are in doubt, so the whole sport is');
  assert.equal(judgeCaptures(empty(),{games,quotes:[],pending}).unsure.size,0,'no prices posted: nothing to pick');
  assert.equal(judgeCaptures(empty(),{games,quotes,pending:[]}).unsure.size,0,'nothing recorded before: nothing to protect');
});
test('a feed confirms a withdrawal only when it is recent and nothing it needs is missing',()=>{
  const at=Date.parse(now), manifest={updated:now,missing:['nhl lineups '+day,'DraftKings NBA main lines (Points)','weather nfl (1)']};
  assert.deepEqual(feedGaps('nba',{manifest,needed:{'the slate':[]},now:at}),[]);
  assert.equal(feedGaps('nba',{manifest:{...manifest,updated:day+'T12:59:00Z'},now:at}).length,1);
  assert.equal(feedGaps('nba',{manifest:{missing:[]},now:at}).length,1);
  assert.equal(feedGaps('nba',{manifest:{updated:now,missing:['prices nba (Points)','injuries nba']},needed:{'the slate':null},now:at}).length,3);
  assert.equal(feedGaps('nhl',{manifest:{updated:now,missing:['prices nba (Points)']},now:at}).length,0);
});
