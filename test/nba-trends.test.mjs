import test from 'node:test';
import assert from 'node:assert/strict';
import {teamRows,record,grade,mineTrends,describe,pick} from '../site/nba-trends-core.mjs';

const g=(id,date,a,h,as,hs,sp=-3.5,tot=220,hml=-160,aml=140)=>({id,season:2027,date,a,h,as,hs,sp,tot,hml,aml});
test('team rows carry rest, back-to-back order, travel, results and covers',()=>{
  const rows=teamRows([g('1','2026-12-01','BOS','DEN',100,110),g('2','2026-12-02','BOS','UTAH',120,100),g('3','2026-12-05','BOS','NY',null,null)]);
  const bos=rows.filter(r=>r.team==='BOS');
  assert.equal(bos[1].order,'AA');assert.equal(bos[1].rest,1);assert.equal(bos[1].altitude,true);
  assert.equal(bos[0].cover,-1,'lost by 10 as a +3.5 dog');assert.equal(bos[1].cover,1);
  assert.equal(bos[2].margin,undefined,'tonight has no result');assert.equal(bos[2].prevWon,true);assert.equal(bos[2].east,2);
  assert.equal(rows.find(r=>r.id==='2'&&r.team==='UTAH').oppB2b,true);
});
test('records, picks and grades',()=>{
  const games=Array.from({length:12},(_,i)=>g(String(i),`2026-11-${String(i+1).padStart(2,'0')}`,'A'+i,'H',90,100));
  const rows=teamRows(games);
  const r=record(rows,['home'],'ats');assert.deepEqual([r.w,r.l],[12,0]);
  const su=record(rows,['home'],'su');assert.ok(Math.abs(su.expected-.6/(.6+100/240))<.02);
  const tonight={...rows[0],id:'t',margin:undefined};
  const trends=mineTrends(rows,tonight,{minGames:10,minRate:.6});
  assert.ok(trends.length&&trends.length<=3);assert.equal(new Set(trends.map(t=>t.market)).size,trends.length,'one trend per market');
  const ats=trends.find(t=>t.market==='ats');assert.equal(pick(ats,{team:'H',opp:'X'}),'H');
  assert.equal(grade(ats,{cover:1}),1);assert.equal(grade(ats,{cover:-1}),-1);assert.equal(grade(ats,{cover:0}),0);
  assert.match(describe(['home','b2bAA']),/At home \+ Back-to-back, away then away/);
});
