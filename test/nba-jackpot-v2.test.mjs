import test from 'node:test';
import assert from 'node:assert/strict';
import {legChance,legWeights,sitChance,sitRates} from '../site/nba-jackpot-players.mjs';
import {ticketPreference,voidRisk} from '../site/nba-jackpot-engine.mjs';
import {actuals,readEntries,freeze,tracked,grade,summary} from '../scripts/nba-jackpot-freeze.mjs';

test('leg chance: the price stands alone, and GOING\'s projection pulls it a little', ()=>{
  assert.equal(legChance(.4,null),.4);
  assert.ok(Math.abs(legChance(.4,.4)-.4)<1e-9);
  assert.ok(legChance(.4,.55)>.4&&legChance(.4,.3)<.4,'GOING projection pulls toward itself');
  assert.ok(Math.abs(legChance(.4,.55)-.4)<.04,'the price dominates');
  assert.deepEqual(Object.keys(legWeights),['projection'],'spread, total and back-to-back did not beat the price');
});

test('sit chance falls toward tip, is about three times as high on a back-to-back, and sets a ticket\'s void risk', ()=>{
  for(const b2b of [false,true])for(let h=0;h<12;h+=.25)assert.ok(sitChance(h,b2b)<=sitChance(h+.25,b2b)+1e-12);
  for(const [h,back,other] of sitRates){assert.equal(sitChance(h,true),back);assert.equal(sitChance(h,false),other);}
  assert.equal(sitChance(null,true),.128,'an unknown tip counts as far off');
  assert.ok(Math.abs(voidRisk([{sit:.1},{sit:.1},{}])-.19)<1e-12);
  assert.ok(ticketPreference({legs:[{side:'Under',line:5,avg:9}]})>ticketPreference({legs:[{side:'Over',line:5,avg:9}]}),'near-ties go to Unders');
});

const leg=(over={})=>({key:'k',game:'1',player:'p1',name:'A',team:'X',opp:'Y',stat:'Rebounds',side:'Over',line:4.5,price:'+150',
  provider:'Fanatics',tip:'2026-12-19T00:00:00Z',bookChance:.38,goingChance:.4,...over});
const capture={version:2,date:'2026-12-18',builtAt:'2026-12-18T15:00:00Z',
  entries:{entries:[{legs:[leg(),leg({player:'p2',game:'2'}),leg({player:'p3',game:'3'})],decimal:21,bookChance:.055,goingChance:.064}],anyBook:.2,anyGoing:.24},
  baseline:{entries:[{legs:[leg({player:'p4',game:'4'}),leg({player:'p5',game:'5'}),leg({player:'p6',game:'6'})],decimal:21,bookChance:.055,goingChance:.055}],anyBook:.2,anyGoing:.2}};

test('freeze reads the page data and keeps the last capture before the first tip', ()=>{
  const html='<main>...</main><script type="application/json" id="jackpot-entries">'+JSON.stringify(capture)+'</script>';
  const data=readEntries(html);
  assert.equal(data.date,'2026-12-18');
  const first=freeze(null,data,Date.parse('2026-12-18T20:00:00Z'));
  assert.equal(first.captures,1);
  const later=freeze(first,data,Date.parse('2026-12-19T00:30:00Z'));
  assert.equal(later,first,'after the first tip the pregame capture stays');
  const slate=[{iso:'2026-12-18T23:00:00Z'},{iso:'2026-12-19T00:00:00Z'}];
  assert.equal(freeze(first,data,Date.parse('2026-12-18T23:10:00Z'),slate),first,'locked at the slate\'s first tip even when the entries start later');
  assert.equal(readEntries('<p>no data</p>'),null);
});

test('grading matches tracked legs, scores closing value and keeps a running verdict', ()=>{
  const file=freeze(null,capture,Date.parse('2026-12-18T20:00:00Z'));
  const rows=['p1','p2','p3','p4','p5','p6'].map((p,i)=>({game:String(i+1),player:p,stat:'Rebounds',side:'Over',line:4.5,
    provider:'Kalshi',price:i<3?'+120':'+200',result:i===5?'lost':'won'}));
  const g=grade(file,tracked(rows));
  assert.equal(g.page.entries[0].won,true);
  assert.equal(g.baseline.entries[0].won,false);
  assert.ok(g.page.entries[0].legs.every(l=>l.clv>0),'price moved toward the leg (+150 at freeze, +120 at close)');
  assert.equal(summary([{...file,date:'2026-12-29',graded:{...g,complete:false}}]).nights,0,'a night with legs still open is not counted');
  assert.equal(summary([{...file,graded:{...g,complete:true}}]).nights,0,'nights saved after tip-off, before the restart, are not counted');
  const s=summary([{...file,date:'2026-12-29',graded:{...g,complete:true}}]);
  assert.equal(s.nights,1);assert.equal(s.entriesWon,1);assert.equal(s.baselineEntriesWon,0);
  assert.match(s.verdict,/30 needed/);
});

test('a line only Fanatics posts is graded from the player\'s actual stat, and a player who sat sinks the entry', ()=>{
  const leg=(player,line,side='Over')=>({game:'9',player,name:player,stat:'Rebounds',side,line,bookChance:.4});
  const file={frozen:{entries:{entries:[{legs:[leg('a',4.5),leg('b',9.5,'Under')],bookChance:.1},{legs:[leg('a',4.5),leg('sat',2.5)],bookChance:.1},{legs:[leg('a',4.5),leg('later',2.5)],bookChance:.1}]},baseline:null}};
  const row=(player,line,result,value)=>({game:'9',player,stat:'Rebounds',side:'Over',line,provider:'Kalshi',price:'+100',result,value});
  const rows=[row('a',5.5,'lost',5),row('b',7.5,'won',8),row('sat',3.5,'void')];
  const entries=grade(file,tracked(rows),actuals(rows)).page.entries;
  assert.deepEqual(entries.map(e=>e.won),[true,false,null]);
  assert.equal(entries[1].legs[1].void,true);assert.equal(entries[1].legs[1].hit,null,'a voided leg is not counted as a miss');
  assert.equal(entries[0].legs[0].stated,.4);
});
