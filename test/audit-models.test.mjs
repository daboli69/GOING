// Rules added after the December 2026 audit: what may be logged, priced, counted and saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bookLagFlags} from '../scripts/book-lag.mjs';
import {freezeSets,nightRange} from '../scripts/auto-tickets.mjs';
import {logPicks,gradePicks,patternRecord,TEST} from '../scripts/nfl-prop-pattern.mjs';
import {archiveNbaProps} from '../scripts/archive-fanatics-nba.mjs';
import {archiveLoss} from '../scripts/archive-guard.mjs';
import {mergeTraded,specialTeams} from '../scripts/nhl-archive-core.mjs';
import {buildQuoteBook} from '../site/quote-core.mjs';
import {legFair,marketCap} from '../site/market-chance.mjs';
import {grade as ticketStatus} from '../site/ticket-core.mjs';
import {collegeSettlement} from '../site/college-core.mjs';
import {boutScratched} from '../site/fights-core.mjs';
import {headlineRows,splitPriced} from '../site/tracker-explore.mjs';
import {add,blank} from '../site/track-core.mjs';

const tip='2026-12-20T00:00:00.000Z',T=Date.parse(tip)/60000;
const kalshi=(side,odds)=>({game:'g1',player:'A Player',playerId:'1',market:'Points',stat:'Points',line:20.5,side,provider:'Kalshi',tip,iso:tip,date:'2026-12-19',path:[[T-300,odds]]});

test('Book Lag: an unchanged price counts as takeable only when the line was seen again',()=>{
  const over=kalshi('Over','-108'),under=kalshi('Under','+100');
  const dk=o=>({...kalshi('Over','+110'),provider:'DraftKings',path:[[T-250,'+110']],...o});
  const flag=o=>bookLagFlags([over,under,dk(o)],[])[0];
  if(flag({})){
    assert.equal(flag({}).takeable,false,'no later sighting');
    assert.equal(flag({observedAt:new Date((T-240)*60000).toISOString()}).takeable,false,'seen again after only 10 minutes');
    assert.equal(flag({observedAt:new Date((T-200)*60000).toISOString()}).takeable,true);
  }
  assert.ok(flag({}),'the fixture must raise a flag');
});

test('Fanatics archive keeps the last minute a line was on the board',()=>{
  const row=at=>({game:'g1',iso:tip,date:'2026-12-19',a:'X',h:'Y',team:'X',player:'A Player',market:'points',line:20.5,kind:'over_under',prices:{Over:-110,Under:-110},checked:new Date(at*60000).toISOString()});
  const list=archiveNbaProps(archiveNbaProps([],[row(T-300)]),[row(T-200)]);
  assert.equal(list.length,1);assert.equal(list[0].path.length,1);assert.ok(list[0].seen>=T-200);
});

test('Parlay Builder keeps the first set per day, book and odds level, and a voided ticket is not a win',()=>{
  const t=(createdAt,o={})=>({id:createdAt+JSON.stringify(o),createdAt,date:'2026-12-21',book:'Fanatics',preset:'2x',status:'pending',legs:[{id:'a'}],...o});
  const log=freezeSets([t('2026-12-21T18:15:00Z'),t('2026-12-21T18:00:00Z'),t('2026-12-21T18:00:00Z',{rank:2}),t('2026-12-21T19:00:00Z',{book:'DraftKings'})]);
  assert.equal(log.length,3);
  assert.equal(ticketStatus({legs:[{id:'a'},{id:'b'}]},{a:'void',b:'void'}),'void');
  assert.equal(ticketStatus({legs:[{id:'a'},{id:'b'}]},{a:'void',b:'won'}),'won');
  assert.equal(nightRange([{date:'1',x:1}],t=>t.x),null,'no range from one night');
  const five=['1','2','3','4','5'].flatMap(date=>[{date,x:+date%2},{date,x:+date%2}]);
  const [low,high]=nightRange(five,t=>t.x);assert.ok(low<.6&&high>.6);
});

test('Quote book: a DraftKings price needs a known tip that has not passed',()=>{
  const now='2026-12-22T23:50:00.000Z',cap='2026-12-22T23:45:00.000Z';
  const q=a=>({player:'A Player',team:'X',market:'Points',line:20.5,date:'2026-12-22',a,h:'Y',over:'-110',under:'-110',provider:'DraftKings',capturedAt:cap});
  const run=slate=>buildQuoteBook({now,fanatics:{checked:cap,props:[]},dkMain:[q('X')],dkAlt:[],kalshi:[{...q('X'),provider:'Kalshi'}],injuries:{},slate}).quotes;
  const why=qs=>qs.filter(x=>x.book==='DraftKings').flatMap(x=>x.why||[]).join('|');
  assert.match(why(run([])),/start time is unknown/);
  assert.match(why(run([{date:'2026-12-22',a:'X',h:'Y',iso:'2026-12-22T23:30:00Z'}])),/started/);
  assert.doesNotMatch(why(run([{date:'2026-12-22',a:'X',h:'Y',iso:'2026-12-23T03:00:00Z'}])),/start/);
});

test('a leg is never likelier than its price says',()=>{
  assert.ok(Math.abs(legFair({price:-110,other:-110,sport:'nfl'})-.5)<1e-9);
  assert.ok(legFair({price:-220,provider:'DraftKings',sport:'nba'})<220/320);
  assert.equal(marketCap(.87,.688),.688);assert.equal(marketCap(.6,.688),.6);assert.equal(marketCap(.6,null),.6);
});

test('Prop Pattern: one log entry per play, first price kept, judged after the fee',()=>{
  const schedule=[{id:'2026_16_A_B',date:'2026-12-27',time:'13:00',a:'A',h:'B'}],now=Date.parse('2026-12-27T14:00:00Z');
  const play={date:'2026-12-27',game:'A@B',player:'P',key:'Passing',side:'Over',line:200.5,price:'-110',fair:.5,chance:.58,paid:.55,team:'A'};
  let log=logPicks([],[play],schedule,now);
  log=logPicks(log,[{...play,price:'+100'}],schedule,now+1);
  assert.equal(log.length,1);assert.equal(log[0].price,'-110');
  assert.equal(logPicks([],[play],schedule,Date.parse('2026-12-27T19:00:00Z')).length,0,'nothing is logged after kickoff');
  const box={players:new Map([['A|p',{id:1,stats:{Passing:240}}]]),zeroes:new Map(),inactives:new Set()};
  const done=gradePicks(log,new Map([['2026_16_A_B',box]]),now+86400_000);
  assert.equal(done[0].result,'won');
  const r=patternRecord(done);assert.equal(r.n,1);assert.ok(Math.abs(r.edge-.45)<1e-9);assert.equal(r.verdict,'open');assert.equal(TEST.decision,300);
});

test('college: a result listed with home and away swapped grades the same game',()=>{
  const p={sport:'cbb',game:'1',a:'10',h:'20',awayName:'Ten',homeName:'Twenty',side:'home',market:'Winner',start:'2026-12-01T00:00:00Z'};
  const final={id:'1',status:'final',start:p.start,a:'20',h:'10',aScore:80,hScore:70};
  assert.equal(collegeSettlement(p,final).result,'won');
  assert.equal(collegeSettlement({...p,market:'Spread',side:'away',line:9.5},final).result,'lost');
  assert.equal(collegeSettlement(p,{...final,a:'30'}),null);
});

test('UFC: a bout missing from a settled card is void, a card still in progress is not',()=>{
  const pick=g=>({sport:'ufc',date:'2026-12-20',game:g}),picks=['1','2','3','4'].map(pick);
  const done=new Map(['2','3','4'].map(id=>[id,{status:'final'}]));
  assert.equal(boutScratched(picks[0],done,picks),true);
  assert.equal(boutScratched(picks[0],new Map([['2',{status:'final'}]]),picks),false);
});

test('tracker: one vote per game, priced and unpriced apart, closing line on the same line only',()=>{
  const row=(k,t,odds)=>({p:{k,odds,result:'won',game:'1'},t,m:{prob:.6}});
  const rows=[row('a','nba-model','-110'),row('b','nba-model:Elo','-110'),row('c','nba-props',null)];
  assert.deepEqual(headlineRows(rows).map(r=>r.p.k),['a','c']);
  assert.equal(headlineRows(rows,'nba-model:Elo').length,3);
  assert.equal(headlineRows([rows[1]]).length,1);
  assert.equal(splitPriced(rows).priced.length,2);
  const s=blank();
  add(s,{k:'x',game:'1',odds:'-120',line:20.5,first:{odds:'-110',line:20.5},result:'won'});
  add(s,{k:'y',game:'2',odds:'-120',line:21.5,first:{odds:'-110',line:20.5},result:'won'});
  assert.equal(s.clvN,1);assert.ok(s.clv>0);
});

test('NHL archive: an emptied or shrunken season is refused, normal growth is saved',()=>{
  const season={teams:Object.fromEntries(Array.from({length:32},(_,i)=>[i,1])),opening:{a:1,b:1}};
  const keys=['teams','opening'];
  assert.equal(archiveLoss(null,{},{keys}),null);
  assert.match(archiveLoss(season,{teams:{},opening:{a:1,b:1}},{keys}),/teams fell from 32 to 0/);
  assert.equal(archiveLoss(season,{...season,opening:{a:1,b:1,c:1}},{keys}),null);
});

test('NHL: a traded player is one row on his latest team; power plays are read from the game summary',()=>{
  const r=(teamAbbrevs,gamesPlayed,goals,shots,timeOnIcePerGame)=>({playerId:7,teamAbbrevs,gamesPlayed,goals,shots,timeOnIcePerGame,shootingPct:0});
  const [p,...rest]=mergeTraded([r('BOS',10,2,20,900),r('NYR',30,4,40,1100)],{7:[['1','2026-10-10','NYR'],['2','2026-12-10','BOS']]});
  assert.equal(rest.length,0);assert.equal(p.teamAbbrevs,'BOS');assert.equal(p.gamesPlayed,40);assert.equal(p.goals,6);
  assert.equal(p.timeOnIcePerGame,1050);assert.equal(p.shootingPct,.1);
  assert.deepEqual(specialTeams({teamGameStats:[{category:'powerPlay',awayValue:'0/2',homeValue:'2/3'}]}),[0,2,2,3]);
  assert.equal(specialTeams({}),null);
});

test('CBB: Winner Forecasts take the ensemble forecast, turned round when the feeds disagree on home',async()=>{
  const {withEnsemble}=await import('../site/college.mjs');
  const slate=(home,away)=>({games:[{id:'9',home:{id:home},away:{id:away},forecast:{pHome:.6}}]});
  const model={games:[{id:'9',h:{espn:'1'},a:{espn:'2'},forecast:{wpH:.7,margin:5,total:141}}]};
  const same=withEnsemble(slate('1','2'),model).games[0].forecast,flipped=withEnsemble(slate('2','1'),model).games[0].forecast;
  assert.deepEqual([same.pHome,same.homePts,same.awayPts,same.eloHome],[.7,73,68,.6]);
  assert.ok(Math.abs(flipped.pHome-.3)<1e-9);assert.equal(flipped.homePts,68);
  assert.equal(withEnsemble(slate('1','2'),null).games[0].forecast.ensemble,undefined);
});

test('teasers: a favorite teased through -7 and -3 counts as crossing both',async()=>{
  const {teaserLegs}=await import('../site/teaser-core.mjs');
  const [home,away]=teaserLegs([],[{away:'A',home:'H',date:'2026-12-27',spread:8,total:44}],{today:'2026-12-22'});
  assert.deepEqual(home.crosses,{three:true,seven:true});assert.deepEqual(away.crosses,{three:false,seven:false});
});
