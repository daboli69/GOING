import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,legRecord,teaserLegs,teaserTicket,classicSpot,classicRecord,startsAt,breakeven,decimal,TEASER_PRICES} from '../site/teaser-core.mjs';
import {noVigOver,calibratedOver,patternPicks,implied,PATTERN} from '../site/prop-pattern-core.mjs';
import {buildTargets,neededDecimal,toAmerican,worsen} from '../site/payout-core.mjs';
import {fbsEarly,build,impliedChance,isBowl} from '../scripts/best-bets.mjs';
import {testingStrip} from '../site/home.mjs';
import {propPatternPage,teaserPage} from '../site/evidence-boards.mjs';
import {current as S} from '../site/ui.mjs';

const g=(season,home,away,hs,as,spread,total=42)=>({season,type:'REG',home,away,hs,as,neutral:0,spread,total});

test('teaser sample: a 6-point tease on a +2.5 road underdog covers when it loses by 8 or fewer',()=>{
  // away team is a 2.5-point underdog: spread (home-favored) = 2.5. Teased to +8.5.
  const rows=[g(2020,'A','B',27,20,2.5),g(2020,'A','C',30,21,2.5),g(2020,'A','D',31,20,2.5),g(2020,'A','E',24,16,2.5),g(2020,'A','F',20,12,2.5)];
  const s=sample(rows,{home:false,q:-2.5,total:42},2010);
  // margins for the away side: -7, -9, -11, -8, -8 ; v = margin - q + 6 = margin + 2.5 + 6 -> 1.5, -0.5, -2.5, 0.5, 0.5
  assert.equal(s.n,5);assert.equal(s.wins,3);assert.equal(s.pushes,0);assert.equal(s.rate,.6);
  // the home side of those games is the favorite by 2.5 (a different spot); an away side favored by 2.5 has no games
  assert.equal(sample(rows,{home:true,q:2.5,total:42},2010).n,5);assert.equal(sample(rows,{home:false,q:2.5,total:42},2010).n,0);
});
test('teaser legs show the bettor’s line and the teased line for both sides, and skip played or unpriced games',()=>{
  const rows=[g(2019,'A','B',20,17,-1.5)];
  const slate=[{away:'IND',home:'TEN',date:'2026-12-20',spread:-1.5,total:48},{away:'X',home:'Y',date:'2026-12-20',spread:null,total:40},{away:'P',home:'Q',date:'2026-12-20',spread:3,total:40,as:10}];
  const legs=teaserLegs(rows,slate,{today:'2026-12-20'});
  assert.equal(legs.length,2);
  const ind=legs.find(l=>l.team==='IND'),ten=legs.find(l=>l.team==='TEN');
  assert.equal(ten.line,1.5);assert.equal(ten.teasedLine,7.5);assert.equal(ten.text,'TEN +1.5');assert.equal(ten.teased,'TEN +7.5');
  assert.equal(ind.line,-1.5);assert.equal(ind.teasedLine,4.5);
  assert.deepEqual(ten.crosses,{three:true,seven:true});assert.deepEqual(ind.crosses,{three:true,seven:false});
});
test('teaser spots: only lines that cross both 3 and 7 count, and their combined record sets the chance',()=>{
  assert.deepEqual([1,1.5,2.5,3,-7,-7.5,-8.5,-9].map(classicSpot),[false,true,true,false,false,true,true,false]);
  // Home favored by 8: teased to -2. Away +8 is not a classic spot. Home favored by 2: the away +2 side is, teased to +8.
  const rows=[g(2020,'A','B',20,10,8),g(2020,'A','B',20,18,8),g(2020,'A','B',20,19,8),g(2020,'C','D',30,20,2),g(2020,'C','D',21,20,2),g(2017,'A','B',20,10,8)];
  const r=classicRecord(rows,2018);
  assert.deepEqual([r.n,r.wins,r.pushes],[5,2,1]);assert.equal(r.rate,.5);assert.ok(r.low<.5&&r.high>.5);
  assert.ok(Math.abs(breakeven(TEASER_PRICES[2])-.574)<.001);assert.ok(Math.abs(breakeven(TEASER_PRICES[6])-1/6)<.001);
});
test('a teaser ticket uses one leg per game and is judged at the bettor’s price',()=>{
  const mk=(game,classic=true)=>({game,text:game,teased:game,classic});
  const legs=[mk('A@B'),mk('A@B'),mk('C@D'),mk('E@F',false)];
  const at=price=>teaserTicket(legs,{teams:2,price,rate:.753,low:.719});
  assert.deepEqual(at(-120).legs.map(l=>l.game),['A@B','C@D']);
  assert.ok(at(-135).ev<0,'75.3% legs lose at -135');assert.ok(at(-120).ev>0,'and win at -120');assert.ok(at(-120).evLow<0);
  assert.equal(teaserTicket(legs,{teams:3,price:160,rate:.753,low:.719}).legs,null);
  const board={teasers:{week:'Week 16',updated:'2026-12-22T12:00:00Z',source:'',games:5,prices:TEASER_PRICES,legs:legs.map(l=>({...l,record:{y2010:{n:1,rate:1},y2018:{n:1,rate:1},y2022:{n:1,rate:1}}})),
    classic:{y2018:{n:595,rate:.753,low:.718},y2022:{n:369,rate:.734}}}};
  S.f={};assert.match(teaserPage(board),/No bet at -135/);
  S.f={teaserPrice:'-120'};assert.match(teaserPage(board),/2 legs at -120/);
  S.f={teaserPrice:'12'};assert.match(teaserPage(board),/Enter American odds/);
});
test('underdogs and favorites keep their own teaser record, and underdogs are used first',()=>{
  const rows=[g(2020,'A','B',20,10,8),g(2020,'A','B',20,19,8),g(2020,'C','D',30,20,2)];
  assert.equal(classicRecord(rows,2018,'favorites').n+classicRecord(rows,2018,'dogs').n,classicRecord(rows,2018).n);
  const leg=(game,line)=>({game,line,classic:true}), spots={dogs:{rate:.774,low:.73},favorites:{rate:.705,low:.64}};
  const t=n=>teaserTicket([leg('F',-8),leg('D1',2),leg('D2',2.5)],{teams:n,price:-120,rate:.75,low:.7,spots});
  assert.deepEqual(t(2).legs.map(l=>l.game),['D1','D2']);assert.ok(Math.abs(t(2).chance-.774**2)<1e-9);
  assert.ok(Math.abs(t(3).chance-.774**2*.705)<1e-9);
});
test('teaser legs drop games that have kicked off, by Eastern time',()=>{
  assert.equal(new Date(startsAt({date:'2026-12-24',time:'20:15'})).toISOString(),'2026-12-25T01:15:00.000Z');
  assert.equal(new Date(startsAt({date:'2026-09-13',time:'13:00'})).toISOString(),'2026-09-13T17:00:00.000Z');
  const slate=[{away:'A',home:'B',date:'2026-12-24',time:'20:15',spread:2,total:40}];
  assert.equal(teaserLegs([],slate,{today:'2026-12-24',now:Date.parse('2026-12-25T01:00:00Z')}).length,2);
  assert.equal(teaserLegs([],slate,{today:'2026-12-24',now:Date.parse('2026-12-25T01:15:00Z')}).length,0);
});
test('the home strip names each angle’s evidence level and never calls one proven',()=>{
  const html=testingStrip({counts:{a:0,b:2},tierB:[{kind:'Book Lag'},{kind:'Total'}]});
  assert.match(html,/Book Lag: 1 open/);assert.match(html,/evidence 2 of 4\)/);assert.doesNotMatch(html,/[Pp]roven/);
});

test('prop pattern: no-vig, calibration direction and the picks list',()=>{
  assert.ok(Math.abs(noVigOver('-110','-110')-.5)<1e-9);
  assert.equal(noVigOver('0','-110'),null);
  // rush-attempt Overs lose chance, passing-yard Overs gain it, a market with no pattern is unchanged
  assert.ok(calibratedOver(.5,'Rush Attempts')<.5);assert.ok(calibratedOver(.5,'Passing')>.5);assert.equal(calibratedOver(.5,'Receiving'),.5);
  const rows=[{player:'RB One',market:'Rush Attempts',line:17.5,over:'-110',under:'-110',a:'A',h:'B',date:'2026-12-20'},
    {player:'RB One',market:'Rush Attempts',line:20.5,over:'+250',under:'-320',a:'A',h:'B',date:'2026-12-20'},
    {player:'QB One',market:'Passing',line:250.5,over:'-110',under:'-110',a:'A',h:'B',date:'2026-12-20'},
    {player:'WR',market:'Receiving',line:60.5,over:'-110',under:'-110',a:'A',h:'B',date:'2026-12-20'}];
  const picks=patternPicks(rows);
  assert.deepEqual(picks.map(p=>[p.player,p.side,p.line]).sort(),[['QB One','Over',250.5],['RB One','Under',17.5]]);
  assert.ok(picks.every(p=>p.edge>=PATTERN.minEdge&&p.chance>p.fair));
});

test('a prop pattern that is losing its forward test leaves Best Bets, the builder and the home strip',()=>{
  const picks=[{player:'RB One',key:'Rush Attempts',market:'Rush Attempts',side:'Under',line:17.5,game:'A@B',date:'2026-12-28',price:'-110',fair:.52,chance:.58,after:.04}];
  const at=record=>build({pattern:{picks,record}},new Date('2026-12-28T17:00Z'));
  const losing=at({n:77,edge:-.12}), early=at({n:12,edge:-.12}), winning=at({n:77,edge:.03});
  assert.deepEqual([losing.tierB.length,losing.legs.length,losing.held],[0,0,['Prop pattern']]);
  assert.deepEqual([early.tierB.length,winning.tierB.length,winning.held],[1,1,[]]);
  assert.doesNotMatch(testingStrip(losing),/Prop Pattern/);assert.match(testingStrip(winning),/NFL Prop Pattern: 1 open/);
  const page=propPatternPage({pattern:{capturedAt:'2026-12-28T15:00Z',offsets:{},evidence:{},picks:[],record:{since:'2026-12-22',decision:300,pending:0,n:77,won:34,hit:.44,paid:.565,edge:-.123,low:-.23,high:-.01,verdict:'open'}}});
  assert.ok(page.indexOf('losing its forward test')<page.indexOf('Tier B evidence')&&page.indexOf('34 of 77')<page.indexOf('No plays'));
});
test('a missing or impossible price has no implied chance',()=>{
  assert.deepEqual([null,'',0,50,-200].map(impliedChance),[null,null,null,null,2/3]);
});

test('payout target: FanCash pays winnings only, so $75 to $500 needs +567 not +567 plus the stake',()=>{
  assert.ok(Math.abs(neededDecimal(75,500,false)-500/75)<1e-9);
  assert.ok(Math.abs(neededDecimal(75,500,true)-(1+500/75))<1e-9);
  assert.equal(toAmerican(11),'+1000');assert.equal(toAmerican(1.5),'-200');assert.equal(worsen(-110,3),-113);assert.equal(worsen(117,3),114);
});
test('payout target search: one leg per game, meets the payout, best chance first',()=>{
  const legs=[{id:'1',label:'a',game:'g1',price:-110,chance:.56,tier:'A'},{id:'2',label:'b',game:'g1',price:-110,chance:.55,tier:'A'},
    {id:'3',label:'c',game:'g2',price:-110,chance:.55,tier:'A'},{id:'4',label:'d',game:'g3',price:150,chance:.42,tier:'B'},{id:'5',label:'e',game:'g4',price:-200,chance:.66,tier:'B'}];
  const r=buildTargets(legs,{stake:10,target:100,fanCash:false,maxLegs:5,cents:0});
  assert.ok(r.length>0);
  for(const t of r){assert.ok(t.decimal>=10-1e-9);assert.equal(new Set(t.legs.map(l=>l.game)).size,t.legs.length);}
  for(let i=1;i<r.length;i++)assert.ok(r[i-1].chance>=r[i].chance);
  assert.deepEqual(buildTargets(legs,{stake:10,target:100000,maxLegs:3}),[]);
});

test('best bets: FBS early-line plays need an unmoved line seen 3+ days out, and Book Lag flags must be takeable',()=>{
  const now=Date.parse('2026-11-22T12:00:00Z');
  const game=(over={})=>({model:'v2',start:'2026-11-27T20:00:00Z',date:'2026-11-27',a:{abbr:'AAA'},h:{abbr:'HHH'},forecast:{margin:7,total:50},
    market:{spread:-3,total:45},first:{spread:-3,total:45,at:'2026-11-20T00:00:00Z'},...over});
  const e=fbsEarly({games:[game()]},now);
  assert.deepEqual(e.map(x=>x.kind),['Spread','Total']);assert.equal(e[0].label,'HHH -3');assert.equal(e[1].label,'Over 45');
  assert.equal(fbsEarly({games:[game({market:{spread:-4,total:45}})]},now).length,1);                       // spread moved: only the total
  assert.equal(fbsEarly({games:[game({first:{spread:-3,total:45,at:'2026-11-25T00:00:00Z'}})]},now).length,0); // first seen too late
  assert.equal(fbsEarly({games:[game({start:'2026-11-23T00:00:00Z'})]},now).length,0);                       // kicks off within a day
  const out=build({bookLag:{open:[{id:'x',takeable:false,name:'P',stat:'Points',side:'Over',line:20.5,book:'Fanatics',american:-110,gap:.03,kalshiMid:.55,game:'g',date:'d',tip:'t'},
    {id:'y',takeable:true,name:'Q',stat:'Rebounds',side:'Under',line:5.5,book:'Fanatics',american:-135,gap:.04,kalshiMid:.6,game:'g2',date:'d',tip:'t'}]}},new Date(now));
  assert.equal(out.counts.a,0);assert.equal(out.counts.bookLag,1);assert.equal(out.legs[0].tier,'B');assert.match(out.tierB[0].label,/Q Under 5.5 rebounds/);
  assert.deepEqual(['2026-12-05','2026-12-13','2026-12-14','2027-01-19'].map(isBowl),[false,false,true,true]);
  assert.equal(fbsEarly({games:[game({date:'2026-12-27'})]},now).length,0,'the backtest does not cover bowls');
});
