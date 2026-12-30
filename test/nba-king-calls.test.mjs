import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {callOf,calls,countCalls,kingCalls,seasonHigh,slateSizes,tested,winningGroups,winningPra} from '../site/nba-king-calls.mjs';
import {current as page} from '../site/ui.mjs';
import {callsBox,highsBox,numberBox,shareSheet} from '../site/nba-king-trends.mjs';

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
  // The archive runs a day late: a finished review that was read twice grades the night sooner.
  const review=checked=>put('tracker/nba-night-review.json',{nights:[{date:'2026-12-20',done:2,games:2,checked,best:[{id:'2',name:'B',pra:45},{id:'1',name:'A',pra:40}]}]});
  await review(false);assert.equal((await run({})).kings,undefined);
  await review(true);const early=await run({});assert.equal(early.pra,45);assert.deepEqual(early.kings,[{id:'2',name:'B'}]);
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
test('the season high looks only at earlier games and is greener near the winning number',()=>{
  const g=(date,pts,reb,ast,min=30)=>['1',date,'DAL','MIA','h',min,pts,0,reb,ast], logs=[g('2026-12-01',30,10,5),g('2026-12-05',40,12,8),g('2026-12-06',60,20,10,0),g('2026-12-29',70,20,10)];
  const h=seasonHigh(logs,'2026-12-29',58.5);assert.deepEqual([h.pra,h.date],[60,'2026-12-05']);assert.equal(h.shade,.95);
  assert.ok(seasonHigh(logs,'2026-12-03',58.5).shade<.3);assert.equal(seasonHigh([],'2026-12-29',58.5),null);assert.equal(seasonHigh(undefined,'2026-12-29'),null);
});
test('Big Night Watch lists marked players only, long shots first, and hides a hopeless chance',()=>{
  const p=(id,name,chance,mark,why=[])=>({id,name,team:'MIL',opp:'OKC',game:'9',proj:27,high:44,base:.02,chance,boost:1,mark,why});
  const leans={days:{'2026-12-29':{highs:[p('1','Long Shot',.054,true,['4 Regulars Out']),p('2','Has Been There',.001,true),p('3','Not Marked',.1,false),p('4','Star',.05,true),p('5','No Hope',.05,true),p('6','Ruled Out',.05,true)]}},highs:{marked:{players:9,beat:1,expected:.44,won:0},rest:{players:80,beat:2,expected:2.6,won:1}}};
  const html=highsBox(leans,'2026-12-29',[{id:1,chance:.012},{id:'2',chance:.003},{id:'3',chance:.02},{id:'4',chance:.2},{id:'5',chance:.001}]), text=html.replace(/<[^>]+>/g,' ');
  assert.ok(html.indexOf('Long Shot<')>0&&html.indexOf('>Star<')>html.indexOf('Has Been There'));assert.doesNotMatch(text,/Not Marked|No Hope|Ruled Out|0\.1% to beat|undefined|NaN/);
  assert.match(text,/5\.4% to beat it/);assert.match(text,/Several Small Signs/);assert.match(text,/1 new high from 9 marked players, 0\.4 expected\. Everyone else: 2 from 80, 2\.6 expected/);
  assert.equal(highsBox({days:{}},'2026-12-29',[]),'');assert.match(highsBox({days:{'2026-12-29':{highs:[]}}},'2026-12-29',[]),/No long shot is on watch/);
});
test('the sheet for friends shows the calls, never an avoid, and says each reason once',()=>{
  page.route={sport:'nba'};
  const p=(id,name,call,chance,more={})=>({id,name,team:'DAL',opp:'MIA',g:{id:'9',a:'MIA',h:'DAL'},call,chance,projected:40.4,high:{pra:63,shade:.95},...more});
  const rows=[p(1,'A <b>','target',.26,{watch:{mark:true,why:['4 Regulars Out','Big Hole in the Lineup']}}),...Array.from({length:7},(_,i)=>p(10+i,'Long '+i,'long',.02)),p(30,'Never','avoid',.001)];
  const leans={days:{'2026-12-29':{players:[{id:'1',why:[['Regulars Out, More of the Ball',1],['Soft Defense',1]]}]}}}, html=shareSheet({date:'2026-12-29',leans,totals:{games:{}},rows},9,'3:20 PM');
  assert.match(html,/hidden/);assert.match(html,/A &lt;b&gt;/);assert.equal(html.match(/share-row call-long/g).length,5);assert.doesNotMatch(html,/Never|undefined|NaN|Big Hole|More of the Ball/);
  assert.match(html,/4 Regulars Out.*Soft Defense/);assert.match(html,/about <b>59<\/b>/);assert.match(html,/26%/);assert.equal(shareSheet({date:'x',rows:[p(30,'Never','avoid',.001)]},9),'');
});
