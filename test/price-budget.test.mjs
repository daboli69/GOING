import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {alertsPerHour,needUntil,partOf,proplineReader,readBoard,wholeBoard} from '../scripts/propline.mjs';
import {marketsOf,stats} from '../scripts/propline-quotes.mjs';
import {slipTable} from '../scripts/bet-slips.mjs';
import {fanaticsStats} from '../scripts/capture-ladder-fanatics.mjs';
import {bookNames} from '../scripts/price-finder.mjs';
import {RULES,checkEvery,stretch} from '../scripts/book-lag-alerts.mjs';

const reset=Date.parse('2026-12-31T00:00:00Z'), day=reset-864e5;
test('the alerts and NBA Live fit in 5,000 requests with room for the pages',()=>{
  const both=needUntil(day,reset);
  assert.ok(both>2700&&both<3300,both);
  assert.equal(needUntil(reset,reset),0);
  // The estimate covers what the alert schedule really does on a day with games in both sports.
  const games=['2026-12-30T03:00:00Z','2026-12-31T03:00:00Z'].map(iso=>({iso}));
  let real=0;for(let t=day;t<reset;t+=checkEvery(games,t)*60000)real+=2;
  assert.ok(real<=needUntil(day,reset,alertsPerHour)+60,real+' vs '+needUntil(day,reset,alertsPerHour));
});
test('page jobs stop while the alerts are still covered, and a short day slows the alerts instead of ending them',async()=>{
  const now=Date.now(), end=now+6*36e5, reply=left=>new Response('[]',{status:200,headers:{'x-daily-limit':'5000','x-daily-used':'0','x-daily-remaining':String(left),'x-daily-reset':String(end/1000|0)}});
  const tryWith=async left=>{const read=proplineReader('k',{behind:true,fetchImpl:async()=>reply(left)});await read('a');return read('b');};
  await tryWith(needUntil(now,end)+50);
  await assert.rejects(tryWith(needUntil(now,end)-10),/daily limit/);
  const t=Date.parse('2026-12-30T17:00:00Z'), usage=remaining=>({remaining,reset}), need=needUntil(t,reset,alertsPerHour);
  assert.equal(stretch(1,null,t),1);assert.equal(stretch(1,usage(need+50),t),1);
  assert.ok(Math.abs(stretch(1,usage(need/2+20),t)-2)<.01);assert.equal(stretch(1,usage(0),t),10);assert.equal(stretch(1,usage(0),reset+1),1);
  // Played out to the reset, a day with a third of the need left never runs dry.
  let left=Math.round(need/3);for(let x=t;x<reset;x+=stretch(RULES.everyMin,usage(left),x)*60000)left-=2;
  assert.ok(left>=0,left);
});
test('the whole board holds every market and book a page job asks for',()=>{
  for(const sport of ['nba','nfl'])for(const m of [...Object.keys(stats[sport]),...marketsOf(slipTable(sport)),'h2h','spreads','totals',...(sport==='nba'?Object.keys(fanaticsStats):['player_anytime_td'])])
    assert.ok(wholeBoard[sport].includes(m),sport+' '+m);
  assert.deepEqual(wholeBoard.books,Object.keys(bookNames).slice(0,10));
});
test('jobs of one refresh share one read per sport, and each gets what it asked for',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'board-')), old=process.env.PROPLINE_SHARED;
  const m=(key,period)=>({key,period:period??null,outcomes:[{name:'Over',price:-110,book_outcome_id:'x'}]});
  const board=[{id:1,bookmakers:[{key:'fanatics',markets:[m('player_points'),m('player_points','q1'),m('totals')]},{key:'bovada',markets:[m('player_points')]}]},{id:2,bookmakers:[{key:'bovada',markets:[m('totals')]}]}];
  let calls=0;const fetchImpl=async()=>{calls++;return new Response(JSON.stringify(board),{status:200,headers:{'x-daily-remaining':'900','x-daily-reset':String(Date.now()/1000+3600|0)}});};
  try{
    process.env.PROPLINE_SHARED=dir;
    const one=await readBoard(proplineReader('k',{fetchImpl}),'nba',['player_points'],'fanatics');
    assert.deepEqual(one.map(e=>e.id),[1]);assert.equal(one[0].bookmakers.length,1);assert.equal(one[0].bookmakers[0].markets.length,1);assert.ok(!('book_outcome_id' in one[0].bookmakers[0].markets[0].outcomes[0]));
    const next=proplineReader('k',{fetchImpl});assert.equal(next.usage.remaining,900,'the count carries over');
    const all=await readBoard(next,'nba','player_points','fanatics,bovada','all',true);
    assert.equal(all[0].bookmakers[0].markets.length,2);assert.equal(all[0].bookmakers[0].markets[0].outcomes[0].book_outcome_id,'x');
    assert.equal(calls,1);
    await readBoard(next,'nba','player_points','novig');assert.equal(calls,2,'a book outside the board is asked for directly');
    delete process.env.PROPLINE_SHARED;await readBoard(proplineReader('k',{fetchImpl}),'nba',['player_points'],'fanatics');assert.equal(calls,3,'the alerts always read fresh prices');
    assert.equal(partOf(board,'totals','bovada').length,1);
  }finally{if(old==null)delete process.env.PROPLINE_SHARED;else process.env.PROPLINE_SHARED=old;await rm(dir,{recursive:true,force:true});}
});
