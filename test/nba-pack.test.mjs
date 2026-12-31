import test from 'node:test';
import assert from 'node:assert/strict';
import {pack,unpack} from '../site/nba-pack.mjs';
import {compactNbaParlays} from '../scripts/nba-parlay-archive.mjs';

test('a packed season unpacks to the same rows in the same order, and older files pass through',()=>{
  const row=i=>['g'+i%700,i%3?'Drive':null,i*1.5,i%2,'"\\é'];
  const data={teams:{A:1},pg:{b:Array.from({length:9000},(_,i)=>row(i)),a:[],c:[row(5)]},shots:{},tg:{x:[[1],[1,2]]}};
  const file=JSON.parse(JSON.stringify(pack(data)));
  assert.equal(JSON.stringify(unpack(file)),JSON.stringify({teams:{A:1},tg:data.tg,pg:data.pg,shots:{}}));
  assert.ok(!file.packed.tg,'uneven rows are left alone');assert.equal(unpack(data),data);assert.equal(unpack(null),null);
});
test('shots are only sorted: same shots, and the team that shot first stays first',()=>{
  const shot=(id,team,opp,feet,made)=>[id,team,opp,1,2,feet,2,made,'Jumper','x','y',0];
  const {shots}=compactNbaParlays({pg:{}},{g:[shot('9','B','A',5,1),shot('2','A','B',9,0),shot('1','B','A',7,1),shot('9','B','A',3,1)]});
  assert.deepEqual(shots.g.map(r=>[r[0],r[1],r[5],r[3]]),[['1','B',7,null],['9','B',3,null],['9','B',5,null],['2','A',9,null]]);
});
