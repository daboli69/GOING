import test from 'node:test';
import assert from 'node:assert/strict';
import {selectNew,format,prune,RULES} from '../scripts/notify-book-lag.mjs';

const now=Date.parse('2026-12-23T22:00:00Z'), tip='2026-12-24T00:30:00Z';
const flag=(o={})=>({id:'k1',name:'A Player',stat:'Points',side:'Over',line:19.5,book:'Fanatics',american:105,kalshiMid:.56,gap:.045,tip,onBoard:true,firstAmerican:110,...o});
const quote=(o={})=>({player:'A Player',market:'Points',line:19.5,side:'Over',book:'Fanatics',flags:[],check:{verdict:'Supports'},...o});

test('a new verified play is announced with its price, fair chance, gap and data check', ()=>{
  const items=selectNew([flag()],[quote()],{},now);
  assert.equal(items.length,1);
  const msg=format(items);
  assert.match(msg,/New Book Lag: 1 play/);assert.match(msg,/Fanatics\*\* · A Player Over 19.5 pts · \*\*\+105/);assert.match(msg,/Kalshi’s chance 56%/);assert.match(msg,/about 5 extra wins per 100 bets/);assert.match(msg,/data check: Supports/);assert.match(msg,/Confirm the price/);
});
test('a play already announced recently is not announced again; one that left and came back is', ()=>{
  assert.equal(selectNew([flag()],[quote()],{k1:new Date(now-10*60000).toISOString()},now).length,0);
  assert.equal(selectNew([flag()],[quote()],{k1:new Date(now-90*60000).toISOString()},now).length,1);
});
test('held back: gaps over 10 points, thin gaps, games about to start, plays the book no longer shows, plays the quote book dropped', ()=>{
  assert.equal(selectNew([flag({gap:.12})],[quote()],{},now).length,0);
  assert.equal(selectNew([flag({gap:.015})],[quote()],{},now).length,0);
  assert.equal(selectNew([flag({tip:'2026-12-23T22:10:00Z'})],[quote()],{},now).length,0);
  assert.equal(selectNew([flag({onBoard:false})],[quote()],{},now).length,0);
  assert.equal(selectNew([flag()],[quote({player:'Someone Else'})],{},now).length,0);
});
test('biggest gap first, capped per message, questionable players marked', ()=>{
  const open=Array.from({length:14},(_,i)=>flag({id:'k'+i,name:'P'+i,gap:.02+i*.004}));
  const qs=open.map(f=>quote({player:f.name,flags:f.id==='k13'?['questionable']:[]}));
  const items=selectNew(open,qs,{},now);
  assert.equal(items.length,RULES.maxPerMessage);assert.equal(items[0].id,'k13');assert.match(format(items),/questionable on the injury report/);
});
test('state older than three days is dropped', ()=>{
  const s=prune({a:new Date(now-4*864e5).toISOString(),b:new Date(now-1*864e5).toISOString()},now);
  assert.deepEqual(Object.keys(s),['b']);
});
