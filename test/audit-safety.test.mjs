import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyNbaInactiveBackfill,correctNbaInactiveProvenance} from '../scripts/nba-inactive-backfill.mjs';
import {ticketOddsLabel} from '../site/parlay-ui.mjs';
import {ticketMath} from '../site/parlay-core.mjs';
import {legOutcomeChances,overChance} from '../site/fair-ladder.mjs';
import {bindSgpBook,priceTicket,sgpAction,sgpExpectedReturn} from '../site/nba-sgp.mjs';
import {nhlEnsembleRows} from '../site/nhl.mjs';
import {emptyState} from '../site/nhl-model.mjs';
import {current as S,table} from '../site/ui.mjs';
import {journalLegResult} from '../site/yard-bets.mjs';

test('NHL ensemble state must strictly precede the forecast day',t=>{
  const {day,data}=S;
  t.after(()=>Object.assign(S,{day,data}));
  const game={a:'BUF',h:'EDM',date:'2026-12-10'};
  S.day=game.date;
  S.data={model:{state:{...emptyState(),through:game.date}}};
  assert.deepEqual(nhlEnsembleRows([game]),[]);
  S.day='2026-12-09';
  assert.deepEqual(nhlEnsembleRows([game]),[]);
  S.day='2026-12-11';
  assert.deepEqual(nhlEnsembleRows([game]),[]);
  assert.equal(nhlEnsembleRows([{...game,date:S.day}]).length,1);
});

test('whole NBA lines have three outcomes, while half-points remain binary',()=>{
  const points=[[19.5,.6],[20.5,.4]];
  const over=legOutcomeChances(points,20,'Over'),under=legOutcomeChances(points,20,'Under');
  assert.equal(over.win,overChance(points,20.5));
  assert.equal(under.win,over.loss);
  assert.ok(Math.abs(over.push-.2097)<.001);
  assert.ok(Math.abs(over.win+over.push+over.loss-1)<1e-12);
  assert.equal(legOutcomeChances(points,19.5,'Over').push,0);
  const key='1|player|Points',desk={ladders:new Map([[key,{points}]]),books:new Map()};
  const ticket=priceTicket(desk,[{key,side:'Over',line:20,stat:'Points'}]);
  assert.ok(Math.abs(sgpExpectedReturn(ticket,110)-(2.1*over.win+over.push-1))<1e-12);
  assert.equal(sgpExpectedReturn({...ticket,legs:[...ticket.legs,...ticket.legs]},110),null);
});

test('an entered NBA price belongs to the exact, unordered ticket',t=>{
  const prior=S.f;
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem(){}}});
  t.after(()=>{
    S.f=prior;
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  });
  const a={key:'1|a|Points',line:19.5,side:'Over'},b={key:'1|b|Points',line:19.5,side:'Over'};
  S.f={sgpLegs:[a,b]};
  bindSgpBook([a,b],'2026-12-11','1');
  S.f.sgpBook=450;
  bindSgpBook([b,a],'2026-12-11','1');
  assert.equal(S.f.sgpBook,450);
  sgpAction('sgpRemove',b.key);
  assert.equal(S.f.sgpBook,'');
  bindSgpBook([a],'2026-12-11','1');
  S.f.sgpBook=200;
  bindSgpBook([{...a,line:20}],'2026-12-11','1');
  assert.equal(S.f.sgpBook,'');
  S.f.sgpBook=210;
  bindSgpBook([{...a,line:20}],'2026-12-11','2');
  assert.equal(S.f.sgpBook,'');
});

test('MLB journal does not use a second game or in-progress stats to grade the first',()=>{
  const leg={id:123,game_pk:1,hit:'pending'};
  const game=(gamePk,state,homeRuns)=>({gamePk,gameData:{status:{abstractGameState:state}},
    liveData:{boxscore:{teams:{away:{players:{ID123:{stats:{batting:{plateAppearances:3,homeRuns}}}}}}}}});
  assert.equal(journalLegResult(leg,game(2,'Final',1)),null);
  assert.equal(journalLegResult(leg,game(1,'Live',1)),null);
  assert.equal(journalLegResult(leg,game(1,'Final',0)),'miss');
  assert.equal(journalLegResult({...leg,game_pk:2},game(2,'Final',1)),'hit');
  assert.equal(journalLegResult({...leg,game_pk:undefined},game(1,'Final',1)),null);
});

test('NBA backfill voids only exact pending DraftKings legs and records official provenance',()=>{
  const base={date:'2026-12-05',game:'401909453',player:'3995',name:'Jrue Holiday',team:'POR',provider:'DraftKings'};
  const fixtures=[base,{...base,game:'999'},{...base,provider:'Kalshi'},{...base,result:'won'}].map((l,i)=>({...l,k:String(i)}));
  const store=new Map(fixtures.map(l=>[l.k,l])),changed=new Set(),now=Date.parse('2026-12-11T18:00Z');
  assert.equal(applyNbaInactiveBackfill({store,changed},now),1);
  assert.equal(store.get('0').result,'void');
  assert.match(store.get('0').resultSourceUrl,/20261205_MEMPOR\.pdf$/);
  assert.ok(store.get('0').resultSourceCheckedAt);
  assert.deepEqual([...changed],['2026-12-05']);
  assert.equal(applyNbaInactiveBackfill({store,changed},now),0);
  assert.deepEqual([...store.values()].slice(1),fixtures.slice(1));
});

test('NBA backfill handles several inactive players from one game and only those players',()=>{
  const leg=(k,player,name)=>({k,date:'2026-12-13',game:'401910098',player,name,team:'BOS',provider:'DraftKings'});
  const legs=[leg('a','4251','Paul George'),leg('b','4066354','Payton Pritchard'),leg('c','4397424','Neemias Queta'),leg('d','3917376','Jaylen Brown')];
  const store=new Map(legs.map(l=>[l.k,l])),changed=new Set();
  assert.equal(applyNbaInactiveBackfill({store,changed},Date.parse('2026-12-14T16:00Z')),3);
  assert.deepEqual(['a','b','c','d'].map(k=>store.get(k).result),['void','void','void',undefined]);
  assert.match(store.get('a').resultSourceUrl,/20261213\/20261213_BOSBKN\.pdf$/);
  assert.deepEqual([...changed],['2026-12-13']);
});

test('same-game tickets show multiplied leg odds as an estimate without a payout',()=>{
  const legs=[{game:'1',price:'-200',form:{season:{rate:.6}}},{game:'2',price:'-200',form:{season:{rate:.6}}}];
  const cross=ticketOddsLabel(ticketMath(legs));
  assert.equal(cross.label,'Combined line odds');
  assert.match(cross.note,/Gross return \$22\.50 per \$10/);
  const same=ticketOddsLabel(ticketMath(legs.map(l=>({...l,game:'1'}))));
  assert.equal(same.label,'Leg odds multiplied');
  assert.doesNotMatch(same.note,/return/);
});

test('inactive-void check times are corrected with an audit trail and never after the grade',()=>{
  const leg={k:'x',date:'2026-12-13',game:'401910098',player:'4251',name:'Paul George',team:'BOS',provider:'DraftKings',
    result:'void',graded:'2026-12-14T14:39:12.000Z',resultSource:'NBA official final scorer report · Inactive',
    resultSourceCheckedAt:'2026-12-14T15:05:00Z'};
  const store=new Map([[leg.k,leg]]),changed=new Set(),now=Date.parse('2026-12-14T20:00Z');
  assert.equal(correctNbaInactiveProvenance({store,changed},now),1);
  const fixed=store.get('x');
  assert.equal(fixed.result,'void');
  assert.ok(fixed.resultSourceCheckedAt<=fixed.graded);
  assert.deepEqual(fixed.corrections.map(c=>[c.field,c.from,c.to]),[['resultSourceCheckedAt','2026-12-14T15:05:00Z','2026-12-14T14:33:55Z']]);
  assert.equal(correctNbaInactiveProvenance({store,changed},now),0);
  const other={...leg,k:'y',resultSource:'ESPN final · DNP'};
  const s2=new Map([['y',other]]);
  assert.equal(correctNbaInactiveProvenance({store:s2,changed:new Set()},now),0);
});

test('sortable headers expose native buttons and the current sort direction',t=>{
  const prior=S.sort;
  t.after(()=>{S.sort=prior;});
  S.sort={table:'sample',col:0,desc:true};
  const html=table(['Line','Price'],[[5,-110]],{sort:'sample'});
  assert.match(html,/aria-sort="descending"><button class="sort-heading" type="button" data-act="sort" data-v="sample:0">Line/);
  assert.equal((html.match(/aria-sort/g)||[]).length,1);
});
