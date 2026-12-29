import test from 'node:test';
import assert from 'node:assert/strict';
import {CALCS,bonusBet,calculatorsPage,contract,depositBonus,fairOf,halfPoint,hedgeBet,marginOf,nflMargins,parlayOdds,profitBoost,readNumber,readOdds,twoBooks} from '../site/calculators.mjs';
import {american} from '../site/math.mjs';
import {viewDefaults} from '../site/config.mjs';
import {current as S} from '../site/ui.mjs';
const near=(a,b,e=.01)=>assert.ok(Math.abs(a-b)<=e,a+' is not '+b);

test('odds and amounts are read the way people type them',()=>{
  assert.equal(readOdds('+150'),150);assert.equal(readOdds('150'),150);assert.equal(readOdds('−110'),-110);
  for(const x of ['','abc','50','-99.5','1.91',null])assert.equal(readOdds(x),null,String(x));
  assert.equal(readNumber('$1,250.50'),1250.5);assert.equal(readNumber('50%'),50);assert.equal(readNumber(''),null);assert.equal(readNumber('0',{min:.01}),null);
});
test('profit boost raises winnings only, up to the cap',()=>{
  const r=profitBoost({price:-110,boost:30,stake:100,fair:.5});
  assert.equal(american(r.odds),'+118');near(r.value,9.09);near(r.plain,-4.55);
  const capped=profitBoost({price:300,boost:50,stake:50,cap:25});
  near(capped.extra,25);near(capped.winnings,175);
});
test('bonus bet and hedge: both results pay the same',()=>{
  const b=bonusBet({amount:200,price:150,other:-140});
  near(b.hedge,175);near(b.keeps,125);near(b.share,.625,.001);
  near(b.wins-b.hedge,b.hedge*(100/140));
  const h=hedgeBet({pays:260,stake:20,price:-110,own:-110});
  near(h.even,136.19);near(h.evenProfit,103.81);near(h.cover,22);near(h.coverWin,218);near(h.ride,110);
});
test('NFL half points: three is worth the most, and the fair price leaves the bet no better or worse',()=>{
  assert.equal(Object.entries(nflMargins).sort((a,b)=>b[1]-a[1])[0][0],'3');
  const q=nflMargins[3], d=1+100/110;
  const win=halfPoint({price:-110,lands:q,kind:'win'}), w=(1-q)/d;
  near((w+q)*win.better,1,1e-9);
  const push=halfPoint({price:-110,lands:q,kind:'push'});
  near(1/d*push.better+q,1,1e-9);
  assert.ok(Number(american(win.odds))<=-130&&Number(american(halfPoint({price:-110,lands:nflMargins[5],kind:'win'}).odds))>=-120);
  assert.equal(halfPoint({price:-10000,lands:.097,kind:'push'}),null,'no price is fair when the pushes outweigh the winnings');
});
test('fair odds, parlays, bonuses, two books and Kalshi prices',()=>{
  near(fairOf(-110,-110),.5,1e-9);near(marginOf(-110,-110),.0476,.0001);
  const p=parlayOdds([-110,-110,-110]);near(p.pays,6.96);near(p.returns,1,1e-9);
  assert.ok(parlayOdds([-110,-110],5).returns<.92);
  near(depositBonus({bonus:100,times:5,cost:4.5}).value,77.5);
  const t=twoBooks({a:120,b:-110,stake:500});near(t.first,232.3);near(t.profit,11.06,.02);assert.ok(twoBooks({a:-110,b:-110,stake:100}).profit<0);
  near(contract(50).fee,.0175,1e-9);assert.equal(american(contract(55).odds),'-122');
});
test('every calculator draws with its starting numbers, and says what to fix when a box is empty or wrong',()=>{
  const route=S.route,f=S.f;
  try{
    S.route={id:'calculators',sport:'going',path:'calculators.html'};
    for(const calc of CALCS){
      S.f={...viewDefaults.calculators,calc};
      const page=calculatorsPage();
      assert.match(page,/calc-fields/);assert.doesNotMatch(page,/NaN|undefined|Infinity/,calc);assert.match(page,/metric|<table/,calc);
      S.f={calc};assert.doesNotMatch(calculatorsPage(),/NaN|undefined|Infinity/,calc+' empty');
      S.f=Object.fromEntries(Object.keys(viewDefaults.calculators).map(k=>[k,k==='calc'?calc:'<b>x']));
      assert.doesNotMatch(calculatorsPage(),/<b>x|NaN|undefined/,calc+' wrong');
    }
  }finally{S.route=route;S.f=f;}
});
