import test from 'node:test';
import assert from 'node:assert/strict';
import {scriptSplit,redZone,connections,quoteWarning,compareFeed} from '../site/nfl-field.mjs';

const play=(wp,target='A')=>Object.assign([],{1:'pass',2:14,3:5,10:'qb',11:target,13:6,15:1,27:wp});
test('game scripts use pre-snap probabilities, keeping both boundaries in competitive',()=>{
  const games=[{g:{id:1},off:[play(.35),play(.65),play(.66),play(null)]},{g:{id:2},off:[play(.2)]}];
  assert.deepEqual(['all','close','ahead','behind'].map(k=>scriptSplit(games,k).n),[5,2,1,1]);
  assert.equal(scriptSplit(games,'close').games,1);
});
test('QB targets exclude sacks and other passers, red zone counts carries separately',()=>{
  const plays=[play(.3),play(.4,'B'),Object.assign(play(.6),{28:1}),Object.assign(play(.2),{10:'other',3:25,13:26}),Object.assign([],{1:'run',3:2,12:'A'})];
  const [a]=connections(plays,'qb');
  assert.equal(a.share,.5);
  assert.equal(a.yards,14);
  const z=redZone(plays,'A');
  assert.equal(z.share,.5);
  assert.equal(z.five,2);
  assert.equal(z.ez,2);
});
test('quote warning agrees with two-hour freshness limit',()=>{
  const iso='2026-12-13T12:00:00Z',now=Date.parse(iso);
  assert.equal(quoteWarning(iso,now+7200000),'');
  for(const t of [now-1,now+7200001])assert.ok(quoteWarning(iso,t));
  assert.ok(quoteWarning(null,now));
});
test('session monitor distinguishes line and provider changes and retains last change on redraw',()=>{
  const leg={player:'1',game:'g',name:'A',provider:'DK',stat:'Receiving',side:'Over',line:30.5,price:-110};
  const first=compareFeed(null,[leg],[],1);
  assert.deepEqual(first.changes,[]);
  const next=compareFeed(first,[{...leg,line:31.5},{...leg,provider:'Other'}],[{...leg,cut:'Stale'}],2);
  assert.equal(next.changes.length,3);
  assert.match(next.changes[2],/Stale/);
  assert.equal(compareFeed(next,[...next.current.values()],[],3).now,2);
});
import {lineHistory} from '../site/nfl-field.mjs';
test('line comparison counts each earlier game once and preserves pushes, zero and negative yards',()=>{
  const gameLog=[-3,0,5,6,null,8,9].map((value,i)=>({game:String(i),date:'2026-10-0'+(i+1),value}));
  const row={gameLog:[...gameLog.reverse(),...gameLog],date:'2026-10-06',quote:{line:5}};
  assert.deepEqual(lineHistory(row).map(g=>g.result),['Under','Under','Push','Over']);
  assert.deepEqual(lineHistory({...row,quote:{line:5.5}}).map(g=>g.result),['Under','Under','Under','Over']);
});
