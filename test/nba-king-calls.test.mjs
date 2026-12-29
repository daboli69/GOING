import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {callOf,calls,countCalls,kingCalls,slateSizes,tested,winningGroups,winningPra} from '../site/nba-king-calls.mjs';
import {callsBox,numberBox} from '../site/nba-king-trends.mjs';

const row=(id,lead,projected,g='g1')=>({id,lead,projected,g:{id:g}});
test('a call sums to a full chance and a lean moves a player up or down',()=>{
  const rows=[row('1',.3,45),row('2',.3,44),row('3',.2,40),row('4',.15,36),row('5',.05,30)], sum=m=>[...m.values()].reduce((s,x)=>s+x.chance,0);
  const plain=kingCalls({rows,date:'d'}), leans={days:{d:{players:[{id:1,size:1},{id:2,size:-1}]}}}, moved=kingCalls({rows,leans,date:'d'});
  assert.ok(Math.abs(sum(plain)-1)<1e-9&&Math.abs(sum(moved)-1)<1e-9);
  assert.equal(plain.get('1').chance,plain.get('2').chance);
  assert.ok(moved.get('1').chance>plain.get('1').chance&&moved.get('2').chance<plain.get('2').chance);
  const lined=kingCalls({rows,leans,date:'d',board:rows.map(r=>({id:r.id,chance:r.lead,lined:true}))}), gap=m=>m.get('1').chance/m.get('2').chance;
  assert.ok(gap(lined)>1&&gap(lined)<gap(moved),'with betting lines a lean counts half');
  assert.equal(kingCalls({rows,leans,date:'other'}).get('1').chance,plain.get('1').chance);
  assert.deepEqual([.1,.0999,.04,.01,.009].map(callOf),['target','consider','consider','long','avoid']);
  assert.equal(kingCalls({rows:[]}).size,0);
});
test('the tested table adds up and live nights are counted by slate size, with ties shared',()=>{
  for(const c of calls)for(const i of [0,1,2])assert.ok(Math.abs(slateSizes.reduce((s,[id])=>s+tested[id][c.id][i],0)-tested.all[c.id][i])<.5);
  assert.ok(Math.abs(calls.reduce((s,c)=>s+tested.all[c.id][1],0)-tested.all.nights)<.5);
  const p=(id,call)=>({id,call,chance:.1}), nights=[{date:'2026-12-29',games:9,field:100,pra:60,players:[p('1','target'),p('2','consider')],kings:[{id:'1',name:'A'},{id:'9',name:'B'}]},{date:'2026-12-30',games:3,field:40,players:[p('1','target')]}], t=countCalls(nights);
  assert.equal(t.all.nights,1);assert.deepEqual(t['8-10'].target,[1,.5,1]);assert.deepEqual(t['8-10'].avoid,[98,.5,1]);assert.equal(t['2-4'].nights,0);
  const html=callsBox({nights});assert.match(html,/Last Nights/);assert.doesNotMatch(html,/undefined|NaN/);assert.match(callsBox(null),/Starts with the slate/);
});
test('a saved night is graded only when every game is in the archive',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'king-'));await mkdir(join(dir,'tracker'));
  const night={date:'2026-12-20',games:2,ids:['g1','g2'],field:3,players:[{id:'1',name:'A',call:'target',chance:.4}]}, log=(g,pts)=>[g,'2026-12-20','BOS','NY','home',30,pts,0,5,5], put=(f,x)=>writeFile(join(dir,f),JSON.stringify(x));
  const run=async pg=>{await put('nba-2027.json',{players:{1:['A'],2:['B']},pg});await put('tracker/nba-king-calls.json',{nights:[night]});execFileSync('node',['scripts/track-king-calls.mjs'],{env:{...process.env,KING_DATA:dir,TRACK_NOW:'2026-12-22T18:00:00Z'}});return JSON.parse(await readFile(join(dir,'tracker','nba-king-calls.json'),'utf8')).nights[0];};
  assert.equal((await run({1:[log('g1',40)]})).kings,undefined);
  const done=await run({1:[log('g1',30)],2:[log('g2',35)]});assert.equal(done.pra,45);assert.deepEqual(done.kings,[{id:'2',name:'B'}]);
});
test('the winning number shows tonight\'s slate size and its tables agree',()=>{
  assert.match(numberBox(9),/<b>9 games<\/b>.*averaged <b>58\.5 PRA<\/b>.*between 54 and 63.*on 10% of those nights, and one with 60 on 65%/);
  assert.match(numberBox(15),/slates this big the leader averaged <b>58\.8/);
  for(const n of [0,1])assert.doesNotMatch(numberBox(n),/undefined|NaN|This slate has/);
  for(const [i,sizes] of [[0,[2,3,4]],[1,[5,6,7]],[2,[8,9,10]],[3,[11,12,13]]]){
    const rows=sizes.map(k=>winningPra[k]), nights=rows.reduce((s,r)=>s+r[0],0), group=winningGroups[i];assert.equal(nights,group[1]);
    for(const [a,b,tolerance] of [[1,2,.15],[4,5,1],[5,6,1],[6,7,1],[7,8,1]])assert.ok(Math.abs(rows.reduce((s,r)=>s+r[0]*r[a],0)/nights-group[b])<=tolerance);
  }
});
