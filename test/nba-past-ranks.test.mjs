import test from 'node:test';
import assert from 'node:assert/strict';
import {pastDefenseRanks,rankTier} from '../site/nba-role-data.mjs';

// log: [game, date, team, opponent, venue, minutes, points, threes, assists, rebounds]
const log=(game,date,opp,reb,min=30)=>[game,date,'ME',opp,'home',min,10,1,2,reb];
const day=n=>'2026-11-'+String(n).padStart(2,'0');
const center=logs=>({pos:'C',logs});

test('a rank uses only games before that date, and 1 allows the least',()=>{
  const at=pastDefenseRanks([center([log('a1',day(1),'AAA',4),log('b1',day(1),'BBB',9),log('a2',day(5),'AAA',20)])],'Rebounds','C',{minGames:1});
  assert.equal(at('AAA',day(1)),null,'nothing was played before the first day');
  assert.deepEqual([at('AAA',day(5)).rank,at('BBB',day(5)).rank],[1,2],'the 20 allowed on the 5th is not known on the 5th');
  assert.deepEqual([at('AAA',day(6)).rank,at('BBB',day(6)).rank],[2,1]);
  assert.equal(at('AAA',day(6)).average,12);assert.equal(at('AAA',day(6)).games,2);
});
test('two centers in one game are added together; other positions and unused players are left out',()=>{
  const at=pastDefenseRanks([center([log('g',day(1),'AAA',6)]),center([log('g',day(1),'AAA',5)]),{pos:'PG',logs:[log('g',day(1),'AAA',50)]},center([log('g',day(1),'AAA',9,0)])],'Rebounds','C',{minGames:1});
  assert.equal(at('AAA',day(2)).average,11);assert.equal(at('AAA',day(2)).games,1);
});
test('no rank until a defense has five games; PRA adds the three stats',()=>{
  const logs=[1,2,3,4,5].map(n=>log('g'+n,day(n),'AAA',8));
  const at=pastDefenseRanks([center(logs)],'Rebounds','C');
  assert.equal(at('AAA',day(5)),null);assert.equal(at('AAA',day(6)).games,5);
  assert.equal(pastDefenseRanks([center(logs)],'PRA','C')('AAA',day(6)).average,20);
});
test('thirds of the league, and no tier when few teams have played enough',()=>{
  const r=rank=>({rank,total:30});
  assert.deepEqual([1,10,11,20,21,30].map(n=>rankTier(r(n))),['least','least','middle','middle','most','most']);
  assert.equal(rankTier(null),null);assert.equal(rankTier({rank:1,total:8}),null);
});
