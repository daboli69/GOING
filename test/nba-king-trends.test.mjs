import test from 'node:test';
import assert from 'node:assert/strict';
import {boards,CONDITIONS,kingBoard,kingSlate,leadChances,sneaky} from '../site/nba-king-core.mjs';
import tested from '../site/nba-king-trends-data.mjs';
import {homeSpread,kingTrends} from '../site/nba-king-trends.mjs';
import {current as S} from '../site/ui.mjs';

const teams=['BOS','NY','LAL','GS','MIA','DAL'], day=i=>`2026-12-${String(i+1).padStart(2,'0')}`;
const log=(t,o,i,min,p,a,r)=>['g'+i+[t,o].sort().join(''),day(i),t,o,'home',min,p,2,a,r,15];
const players=teams.flatMap((t,n)=>['Star','Second','Third'].map((s,j)=>({id:t+j,name:s+' '+t,pos:['G','F','C'][j],team:t,logs:[...Array(12)].map((_,i)=>log(t,teams[(n+3)%6],i,34-3*j,30-7*j+(i%3)*2+n/10,6-j,5+2*j))})));
const games=[0,1,2].map(i=>({id:'x'+i,a:teams[i],h:teams[i+3],spread:[-2,-11,5][i],total:[235,220,226][i]}));
const slate=(x={})=>kingSlate({date:'2026-12-14',players,games,...x});

test('chances add up to one and favor the higher projection',()=>{
  const c=leadChances([40,35,20],x=>x,()=>9);assert.ok(Math.abs(c.reduce((a,b)=>a+b)-1)<1e-9);assert.ok(c[0]>c[1]&&c[1]>c[2]);
  assert.ok(Math.abs(leadChances([30,30],x=>x,()=>8)[0]-.5)<1e-6);
});
test('a star who is out leaves the field, and his teammates get the trend',()=>{
  const all=slate(), hurt=slate({playing:p=>p.id!=='BOS0'}), of=(s,id)=>s.rows.find(r=>r.id===id), has=(r,id)=>CONDITIONS.find(c=>c.id===id).test(r,'pra');
  assert.equal(of(hurt,'BOS0'),undefined);assert.equal(hurt.out.BOS[0].name,'Star BOS');assert.ok(hurt.out.BOS[0].fresh);
  assert.ok(has(of(hurt,'BOS1'),'star')&&!has(of(all,'BOS1'),'star'));assert.ok(has(of(hurt,'GS0'),'foe'),'the opponent is told too');
  assert.equal(of(all,'GS0').spread,-2);assert.equal(of(all,'BOS0').spread,2);assert.ok(has(of(all,'BOS0'),'close')&&has(of(all,'BOS0'),'top'));
  const rise=id=>s=>kingBoard(s,'pra',tested.boards.pra).find(r=>r.id===id);
  assert.ok(rise('BOS1')(hurt).chance>rise('BOS1')(all).chance);
  assert.ok(sneaky(kingBoard(hurt,'pra',tested.boards.pra)).every(r=>r.place>5&&r.chance>r.base));
});
test('betting lines take over most of the projection',()=>{
  const r=slate({linesFor:p=>p.id==='NY2'?{Points:40,Rebounds:12,Assists:8}:null}).rows.find(r=>r.id==='NY2'), was=slate().rows.find(r=>r.id==='NY2');
  assert.ok(Math.abs(r.s.pra.proj-(.75*60+.25*was.s.pra.proj))<1e-9);assert.equal(kingBoard(slate(),'pra',tested.boards.pra)[0].lined,false);
});
test('every condition has a tested result and a weight on every board, and the page draws them',()=>{
  for(const k in boards){const b=tested.boards[k];assert.deepEqual(b.trends.map(t=>t.id),CONDITIONS.map(c=>c.id));assert.ok(CONDITIONS.every(c=>Number.isFinite(b.weights[c.id])));}
  assert.equal(homeSpread({h:'BOS',odds:{details:'NY -3.5'}}),3.5);assert.equal(homeSpread({h:'BOS',odds:{details:'BOS -3.5'}}),-3.5);assert.equal(homeSpread({h:'BOS'}),undefined);
  for(const label of Object.values(boards)){S.f={kingBoard:label};const html=kingTrends({date:'2026-12-14',players,games:games.map(g=>({...g,odds:{details:g.h+' '+g.spread,total:g.total}})),out:()=>false,lines:()=>null});
    assert.match(html,/(Star|Third) \w+<\/strong>/);assert.match(html,/Held up/);assert.match(html,/What Goes With a Big Night/);assert.doesNotMatch(html,/undefined|NaN/);}
  assert.match(kingTrends({date:'2026-12-14',players,games:[],out:()=>false,lines:()=>null}),/No slate/);
});
