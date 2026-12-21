import test from 'node:test';
import assert from 'node:assert/strict';
import {dataCheck,indexRows,dataKey,checkNotes,RULES} from '../site/data-check.mjs';

const row=(o={})=>({name:'A Player',stat:'Points',line:14.5,side:'Over',avg:18,opp:'POR',capturedAt:'2026-12-21T18:00Z',
  form:{season:{hits:22,n:30,rate:22/30},last10:{hits:7,n:10,rate:.7},venue:{hits:9,n:14,rate:9/14}},
  context:{position:'SG',posRank:{rank:8,total:30},pace:99,total:221,absences:[{name:'Star Guy'}]},...o});

test('supports: clears the line most games, average on the right side, recent form holding', ()=>{
  const c=dataCheck(row());assert.equal(c.verdict,'Supports');assert.equal(c.season.n,30);assert.ok(c.margin>3);
  assert.ok(checkNotes(c,{side:'Over',line:14.5}).some(n=>/Teammates out: Star Guy/.test(n)));
});
test('conflicts: rarely clears the line, or the average sits on the wrong side', ()=>{
  assert.equal(dataCheck(row({form:{season:{hits:9,n:30,rate:.3},last10:{hits:3,n:10,rate:.3}}})).verdict,'Conflicts');
  assert.equal(dataCheck(row({avg:12,form:{season:{hits:13,n:30,rate:.43},last10:{hits:4,n:10,rate:.4}}})).verdict,'Conflicts');
});
test('neutral in between; Unders read the average the other way', ()=>{
  assert.equal(dataCheck(row({avg:14.8,form:{season:{hits:15,n:30,rate:.5},last10:{hits:5,n:10,rate:.5}}})).verdict,'Neutral');
  assert.equal(dataCheck(row({side:'Under',avg:10,form:{season:{hits:21,n:30,rate:.7},last10:{hits:7,n:10,rate:.7}}})).verdict,'Supports');
});
test('no data under 15 games or with no tracked row', ()=>{
  assert.equal(dataCheck(row({form:{season:{hits:5,n:9,rate:.55}}})).verdict,'No data');
  assert.equal(dataCheck(undefined).verdict,'No data');
});
test('index keys ignore accents, suffixes and take the newest capture', ()=>{
  const idx=indexRows([row({name:'Kelly Oubre Jr.',capturedAt:'2026-12-21T10:00Z',avg:1}),row({name:'Kelly Oubre',capturedAt:'2026-12-21T12:00Z',avg:2})]);
  assert.equal(idx.get(dataKey('Kelly Oubre Jr.','Points',14.5,'Over')).avg,2);
  assert.equal(RULES.minGames,15);
});
