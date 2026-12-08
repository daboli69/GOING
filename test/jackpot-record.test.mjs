import test from 'node:test';
import assert from 'node:assert/strict';
import {calibration,marketChance,marketMargin,nbaJackpotRecord,nflJackpotRecord} from '../site/jackpot-record.mjs';
import {jackpotRecordBox} from '../site/jackpot-record-view.mjs';

test('market chance removes a small margin on the log-odds scale',()=>{
  assert.ok(Math.abs(marketChance('+100',0)-.5)<1e-12);
  assert.ok(marketChance('+100',marketMargin.nfl)<.5);
  assert.ok(Math.abs(marketChance('-9900',marketMargin.nba)-.99)<.002);
  assert.equal(marketChance('abc',.05),null);
});

test('calibration compares both estimates against results by price band',()=>{
  const rows=[{market:.1,model:.3,hit:0},{market:.15,model:.3,hit:0},{market:.9,model:.6,hit:1},{market:.85,model:.6,hit:1}];
  const c=calibration(rows);
  assert.equal(c.n,4);
  assert.ok(c.market.logLoss<c.model.logLoss);
  assert.deepEqual(c.bands.map(b=>[b.label,b.n,b.actual]),[['Under 20%',2,0],['80% or more',2,1]]);
  assert.equal(calibration([]),null);
});

const td=(game,player,price,result,date='2026-11-22')=>({date,game,player,name:'P'+player,team:'T'+game,opp:'O'+game,
  stat:'Anytime TD',side:'Over',line:.5,price,result,provider:'Kalshi'});
test('the NFL replay builds a Sunday ticket from three games and grades it',()=>{
  const legs=[td('g1','a','+150','won'),td('g2','b','+150','won'),td('g3','c','+200','lost'),td('g3','d','+400','won'),
    td('g1','e','+150','lost','2026-11-26')];
  const boards=['g1','g2','g3'].map(game=>({game,players:[['a',0,0,0,.4],['b',0,0,0,.4],['c',0,0,0,.33],['d',0,0,0,.2],['e',0,0,0,.4]]}));
  const r=nflJackpotRecord(legs,boards);
  assert.equal(r.replay.length,1); // Thursday the 26th is not replayed.
  const [day]=r.replay;
  assert.equal(day.date,'2026-11-22');
  assert.ok(day.decimal>=21);
  assert.equal(new Set(day.legs.map(l=>l.name)).size,3);
  assert.equal(day.won,day.legs.every(l=>l.hit));
  assert.equal(r.calibration.n,5);
  assert.match(jackpotRecordBox({nfl:r},{sport:'nfl'}),/Track Record[\s\S]*Anytime TD[\s\S]*2026-11-22/);
  assert.match(jackpotRecordBox(null,{sport:'nba'}),/not available yet/);
});

test('the NBA replay uses only graded Over legs and reports both methods',()=>{
  const leg=(i,price,result,game='g'+i)=>({k:'k'+i,date:'2026-12-01',game,player:'p'+i,name:'N'+i,team:'T',stat:'Points',side:'Over',line:10.5,
    price,provider:'Kalshi',result,form:{season:{hits:5,n:10}}});
  const legs=[leg(1,'+150','won'),leg(2,'+150','won'),leg(3,'+150','lost'),leg(4,'+200','won'),{...leg(5,'+150','won'),side:'Under'},leg(6,'+150',undefined)];
  const r=nbaJackpotRecord(legs,{modelChance:()=>.5});
  assert.equal(r.calibration.n,4);
  assert.equal(r.replay.length,1);
  assert.ok(r.replay[0].decimal>=21&&r.replay[0].legs.length>=3);
  assert.equal(r.previous.slates,1);
});

test('the parlay pool record splits ticket legs at the change date and pool legs by the price window',async()=>{
  const {nbaPoolRecord}=await import('../site/jackpot-record.mjs');
  const {poolRecordBox}=await import('../site/jackpot-record-view.mjs');
  const leg=(date,decision,price,result)=>({date,decision,price,result,side:'Over',form:{season:{hits:6,n:10}}});
  const r=nbaPoolRecord([leg('2026-12-01','Selected','-150','won'),leg('2026-12-09','Selected','-300','won'),
    leg('2026-12-09','Eligible','-300','lost'),leg('2026-12-09','Eligible','-1000','won'),leg('2026-12-09','Rejected','+100','lost'),
    leg('2026-12-09','Eligible','-300',undefined)],{modelChance:()=>.6});
  assert.deepEqual(r.groups.map(g=>[g.label,g.n]),[['Ticket legs since the price-window change',1],['Ticket legs before the change',1],
    ['Pool legs priced −190 to −700',2],['Pool legs at other prices',2],['Rejected legs',1]]);
  assert.ok(Math.abs(r.groups[2].roi-((100/300)-1)/2)<1e-9);
  assert.match(poolRecordBox({nbaPool:r}),/Track Record[\s\S]*Ticket legs since/);
});
