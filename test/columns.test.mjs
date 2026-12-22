import test from 'node:test';
import assert from 'node:assert/strict';
import {packLegs,packRows,unpackLegs,unpackRows} from '../site/columns.mjs';
import {legFeed} from '../site/leg-feed.mjs';

test('column storage returns every record unchanged, including missing fields, nulls, key order and nested values',()=>{
  const rows=[{k:'a',n:1,x:null},{n:2,k:'b',path:[[1,'+100']]},{},{k:'a',n:1,x:null,deep:{y:{z:0}},flag:false,s:''},{k:'c',path:[],n:1.25}];
  const back=unpackRows(JSON.parse(JSON.stringify(packRows(rows))));
  assert.equal(JSON.stringify(back),JSON.stringify(rows));
});

const leg=(k,date,result)=>({k,date,game:'g',player:'p',name:'A',team:'X',opp:'Y',tip:date+'T20:00Z',provider:'Kalshi',stat:'Points',side:'Over',line:1.5,
  odds:'-110',alternate:false,decision:'Rejected',result,form:{season:{hits:3,n:4,rate:.75},last10:{hits:3,n:4,rate:.75}},checks:{Tip:null,Rate:'Too low'},flags:[]});
const opts={breakdowns:{Stat:l=>l.stat,Broken:l=>l.context.missing.length},recent:'last10'};

test('a leg summary keeps results, form, rule outcomes and groups, and a missing field does not stop the build',()=>{
  const [l]=unpackLegs(JSON.parse(JSON.stringify(packLegs([leg('1','2026-12-01','won')],opts))),'last10');
  assert.equal(l.result,'won');assert.deepEqual(l.form.season,{hits:3,n:4,rate:.75});
  assert.equal(l.checks.Tip,null);assert.ok(l.checks.Rate);
  assert.deepEqual(l.groups,{Stat:'Points',Broken:'Unknown'});
});

test('the leg feed requests only the days a view needs, once per version, and reports a day that fails',async()=>{
  const keys=['2026-12-01-001','2026-12-02-001','2026-12-03-001'], reads=[];
  const index={months:['2026-12'],parts:{'2026-12':keys},updated:'2026-12-03T00:00Z',count:3,packed:true,versions:Object.fromEntries(keys.map(k=>[k,'0123456789abcdef'])),lite:Object.fromEntries(keys.map(k=>[k,'fedcba9876543210']))};
  const feed=legFeed('parlay-legs','last10',async url=>{
    if(url.endsWith('-index.json'))return index;
    reads.push(url);
    const day=keys.find(k=>url.includes(k)).slice(0,10);
    return day==='2026-12-01'?null:packLegs([leg(day,day,'lost')],opts);
  });
  const recent=await feed.load('2026-12-02');
  assert.equal(recent.rows.length,2);assert.equal(reads.length,2);assert.equal(recent.notice,'');
  assert.equal(feed.isLoaded('2026-12-02'),true);assert.equal(feed.isLoaded(''),false);
  const all=await feed.load('');
  assert.equal(reads.length,3);assert.equal(all.rows.length,2);assert.match(all.notice,/1 of 3 days could not load/);
});
