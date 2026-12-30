import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {review} from '../scripts/night-review.mjs';
import {beforeLeans,kingCalls} from '../site/nba-king-calls.mjs';
import {reviewBox,reviewNight,reviewTotals} from '../site/nba-night-review.mjs';

const day='2026-12-29', p=(id,extra={})=>({id,name:'P'+id,team:'AAA',opp:'BBB',game:'1',...extra}), final=o=>({players:new Map(Object.entries(o).map(([id,[a,b,c]])=>[id,{values:{Points:a,Rebounds:b,Assists:c,Threes:2},dnp:false}]))});
const night={date:day,ids:['1','2'],games:2,lines:true,players:[...'123456'].map((id,i)=>p(id,{call:i<2?'target':'long',chance:[.4,.2,.1,.08,.06,.04][i],plain:[.2,.3,.1,.08,.06,.05][i]}))};
const leans={players:[p('1',{lean:1,size:1,proj:40,place:1,why:[['Soft Defense',1],['Bad',-1]]}),p('2',{lean:-1,size:-1,proj:38,place:2,why:[]}),p('3',{lean:0,size:0,proj:30,place:3,why:[]})],highs:[p('8',{proj:20,mark:true,why:['3 Regulars Out']}),p('9',{proj:18,mark:false,why:[]})]};
const props={players:[p('1',{s:{pts:[25,.1,1,24.5,['Few']],pra:[40,.1,1,39.5,['Few']]}}),p('9',{s:{pts:[10,-.1,-1,9.5,[]],pra:[18,0,0,17.5,[]]}})],safe:[['1','pra',29.5,.8,'1'],['9','stl',.5,.8,'1']]};
const run=finals=>reviewNight({night,leans,props,totals:{},finals:new Map(finals),person:id=>['P'+id,'AAA']});
const one=['1',final({1:[40,10,10],2:[10,5,5],8:[20,10,8],9:[20,8,6]})];
test('each big night is labeled by what was saved before tip',()=>{
  const r=run([one]);assert.deepEqual([r.done,r.games],[1,2]);
  assert.deepEqual(r.best.map(x=>[x.id,x.pra,x.result]),[['1',60,'helped'],['8',38,'caught'],['9',34,'missed']]);
  assert.deepEqual([r.best[0].place,r.best[0].was,r.best[0].why],[1,2,['Soft Defense','Few']]);
  assert.deepEqual(r.surprises.map(x=>x.id),['1','8','9']);
  assert.deepEqual(r.leans,{up:[1,1,20,1],none:[0,0,0,0],down:[1,0,-18,0]});assert.deepEqual(r.marks,{on:[1,1,18,1],off:[1,1,16,1]});
  assert.deepEqual(r.stats.pts,{over:[1,1],under:[1,0],none:[0,0]});assert.deepEqual(r.safe,[1,1]);
});
test('only finished nights count in the totals, and the box reads cleanly',()=>{
  const part=run([one]), all=run([one,['2',final({3:[1,1,1]})]]);assert.equal(reviewTotals([part]).nights,0);
  const t=reviewTotals([all,all]);assert.equal(t.nights,2);assert.deepEqual(t.leans.up,[2,2,40,2]);assert.deepEqual(t.best,{helped:2});
  for(const nights of [[part],[all],[all,part]])assert.doesNotMatch(reviewBox({nights}),/undefined|NaN|\[object/);
  assert.match(reviewBox({nights:[part]}),/1 of 2 games finished/);assert.match(reviewBox({nights:[all]}),/Without the leans he was #2/);assert.equal(reviewBox(null),'');assert.equal(reviewBox({nights:[]}),'');
});
test('the chances before the leans are recovered from a saved night',()=>{
  const rows=['1','2','3'].map((id,i)=>({id,g:{id:'1',date:day},projected:40-i,lead:[.4,.35,.25][i]})), board=rows.map(r=>({id:r.id,chance:r.lead,lined:true})), file={days:{[day]:leans}}, totals={games:{1:{date:day,size:.5}}};
  const now=kingCalls({rows,board,leans:file,totals,date:day}), plain=kingCalls({rows,board,date:day}), back=beforeLeans({lines:true,players:rows.map(r=>({id:r.id,chance:now.get(r.id).chance}))},leans.players,totals.games);
  for(const r of rows)assert.ok(Math.abs(back.get(r.id)-plain.get(r.id).chance)<1e-9);
});
test('the saved review grows as games end, stops changing after the last one, and needs that night’s leans',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'review-')), put=(f,x)=>writeFile(join(dir,f),JSON.stringify(x));await mkdir(join(dir,'tracker'));
  await put('tracker/nba-king-calls.json',{nights:[night]});await put('tracker/nba-leans.json',{days:{[day]:leans}});await put('tracker/nba-stat-leans.json',{days:{[day]:props}});
  const go=(list,now)=>review(dir,{load:async()=>new Map(list),now}), two=['2',final({3:[30,1,1]})];
  assert.equal((await go([])).nights.length,0);assert.equal((await go([one])).nights[0].done,1);assert.equal((await go([one])).changed,0);assert.equal((await go([one,two])).nights[0].done,2);
  assert.equal((await go([one,two])).changed,0);assert.equal(JSON.parse(await readFile(join(dir,'tracker/nba-night-review.json'),'utf8')).nights.length,1);
  const later=Date.now()+5*36e5, fixed=['1',final({1:[44,10,10],2:[10,5,5]})], r=await go([fixed,two],later);assert.deepEqual([r.nights[0].best[0].pra,r.nights[0].checked],[64,true]);assert.equal((await go([one,two],later+9e7)).changed,0);
  await put('tracker/nba-leans.json',{days:{}});assert.equal((await go([one,two])).nights.length,1);
});
