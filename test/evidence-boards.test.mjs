import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,legRecord,teaserLegs,teaserTickets,tier,shrunk,breakeven,decimal,TEASER_PRICES} from '../site/teaser-core.mjs';
import {noVigOver,calibratedOver,patternPicks,implied,PATTERN} from '../site/prop-pattern-core.mjs';
import {buildTargets,neededDecimal,toAmerican,worsen} from '../site/payout-core.mjs';
import {fbsEarly,build} from '../scripts/best-bets.mjs';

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
test('teaser tiers and DraftKings break-evens',()=>{
  const rec=(a,b,c)=>({y2010:{n:100,rate:c},y2018:{n:80,pushes:0,wins:Math.round(80*a),rate:a},y2022:{n:40,rate:b}});
  assert.equal(tier(rec(.80,.78,.79)),'Strong');assert.equal(tier(rec(.72,.70,.72)),'OK');assert.equal(tier(rec(.60,.60,.65)),'Avoid');
  assert.equal(tier({y2010:{n:5,rate:1},y2018:{n:10,rate:1},y2022:{n:2,rate:1}}),'Thin');
  assert.ok(Math.abs(breakeven(TEASER_PRICES[2])-.574)<.001);assert.ok(Math.abs(breakeven(TEASER_PRICES[6])-1/6)<.001);
  assert.ok(shrunk({y2018:{n:100,wins:90,pushes:0}})<.9&&shrunk({y2018:{n:100,wins:90,pushes:0}})>.72);
});
test('teaser tickets use one leg per game and the DraftKings price for that size',()=>{
  const mk=(game,shrunk,t='Strong')=>({game,text:game+' +2.5',teased:game+' +8.5',shrunk,tier:t});
  const t=teaserTickets([mk('A@B',.8),mk('A@B',.75),mk('C@D',.78),mk('E@F',.7,'Avoid')]);
  assert.equal(t.length,1);assert.equal(t[0].teams,2);assert.equal(t[0].price,-135);assert.ok(Math.abs(t[0].chance-.8*.78)<1e-9);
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
  const now=Date.parse('2026-12-22T12:00:00Z');
  const game=(over={})=>({model:'v2',start:'2026-12-27T20:00:00Z',date:'2026-12-27',a:{abbr:'AAA'},h:{abbr:'HHH'},forecast:{margin:7,total:50},
    market:{spread:-3,total:45},first:{spread:-3,total:45,at:'2026-12-20T00:00:00Z'},...over});
  const e=fbsEarly({games:[game()]},now);
  assert.deepEqual(e.map(x=>x.kind),['Spread','Total']);assert.equal(e[0].label,'HHH -3');assert.equal(e[1].label,'Over 45');
  assert.equal(fbsEarly({games:[game({market:{spread:-4,total:45}})]},now).length,1);                       // spread moved: only the total
  assert.equal(fbsEarly({games:[game({first:{spread:-3,total:45,at:'2026-12-25T00:00:00Z'}})]},now).length,0); // first seen too late
  assert.equal(fbsEarly({games:[game({start:'2026-12-23T00:00:00Z'})]},now).length,0);                       // kicks off within a day
  const out=build({bookLag:{open:[{id:'x',takeable:false,name:'P',stat:'Points',side:'Over',line:20.5,book:'Fanatics',american:-110,gap:.03,kalshiMid:.55,game:'g',date:'d',tip:'t'},
    {id:'y',takeable:true,name:'Q',stat:'Rebounds',side:'Under',line:5.5,book:'Fanatics',american:-135,gap:.04,kalshiMid:.6,game:'g2',date:'d',tip:'t'}]}},new Date(now));
  assert.equal(out.counts.a,1);assert.equal(out.legs[0].tier,'A');assert.match(out.tierA[0].label,/Q Under 5.5 rebounds/);
});
