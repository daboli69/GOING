import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTickets,eligibleLegs,safest,grade,worsen,needDecimal,floors} from '../site/ticket-core.mjs';
import {dec} from '../site/quote-core.mjs';

const leg=(player,matchup,american,fair,o={})=>({status:'ok',sport:'NBA',book:'Fanatics',matchup,player,market:'Points',line:10.5,side:'Over',american,fair,gap:fair-(american>0?100/(american+100):-american/(-american+100)),flags:[],...o});

test('FanCash pays winnings only: $75 to $500 needs 1 + 500/75', ()=>{
  assert.ok(Math.abs(needDecimal({stake:75,target:500,fanCash:true})-7.6667)<1e-3);
  assert.ok(Math.abs(needDecimal({stake:75,target:500,fanCash:false})-6.6667)<1e-3);
});
test('book prices are assumed 3 cents worse in the payout test', ()=>{assert.equal(worsen(125,3),122);assert.equal(worsen(-135,3),-138);});

test('one leg per game, and the ticket reaches the payout even with the cushion', ()=>{
  const legs=[leg('A','G1',150,.42),leg('B','G1',130,.45),leg('C','G2',-110,.5),leg('D','G2',120,.46),leg('E','G3',200,.31),leg('F','G3',-150,.58)];
  const t=buildTickets(legs,{minDecimal:6,maxLegs:4,top:3,stake:1,fanCash:false});
  assert.ok(t.length>=1);
  for(const x of t){
    assert.equal(new Set(x.legs.map(l=>l.matchup)).size,x.legCount);
    const cushion=x.legs.reduce((d,l)=>d*dec(worsen(l.american,3)),1);
    assert.ok(cushion>=6-1e-9,'pays the target at 3 cents worse');
    assert.ok(Math.abs(x.chance-x.legs.reduce((p,l)=>p*l.fair,1))<1e-12);
  }
});

test('it picks the highest-chance combination that still pays (brute-force check)', ()=>{
  const legs=[];const names='ABCDEFGH';
  for(let i=0;i<8;i++){legs.push(leg(names[i],'G'+(i%4),[+120,-135,+180,-110,+250,-200,+105,+160][i],[.46,.57,.36,.52,.27,.64,.49,.38][i]));}
  const need=5;const best=buildTickets(legs,{minDecimal:need,maxLegs:4,top:1,stake:1,fanCash:false,beam:50})[0];
  let bestP=0;
  const rec=(i,used,d,p,n)=>{ if(n>=2&&d>=need-1e-9&&p>bestP)bestP=p; if(n>=4)return; for(let j=i;j<legs.length;j++){const g=legs[j].matchup;if(used.has(g))continue;used.add(g);rec(j+1,used,d*dec(worsen(legs[j].american,3)),p*legs[j].fair,n+1);used.delete(g);}};
  rec(0,new Set(),1,1,0);
  assert.ok(Math.abs(best.chance-bestP)<1e-9,`dp ${best.chance} vs brute ${bestP}`);
});

test('no ticket when the payout is out of reach', ()=>{
  assert.equal(buildTickets([leg('A','G1',-300,.75),leg('B','G2',-300,.75)],{minDecimal:50,maxLegs:2,stake:1,fanCash:false}).length,0);
});

test('price floors: the worst price each leg can drift to before the ticket stops paying', ()=>{
  const decs=[2.5,2.2,1.9];const need=10;const f=floors(decs,need);
  assert.equal(f.length,3);
  // leg 1 has to be at least need/(2.2*1.9)=2.392 -> +139
  assert.equal(f[0],'+139');
});

test('eligibility drops questionable players by default and legs outside the chance band', ()=>{
  const q=[leg('A','G1',100,.5),leg('B','G2',100,.5,{flags:['questionable']}),leg('C','G3',-2000,.95),leg('D','G4',900,.1),leg('E','G5',100,.5,{status:'dropped'})];
  assert.deepEqual(eligibleLegs(q,{book:'Fanatics'}).map(x=>x.player),['A']);
  assert.deepEqual(eligibleLegs(q,{book:'Fanatics',allowQuestionable:true}).map(x=>x.player),['A','B']);
});

test('safest picks the likeliest leg in each game', ()=>{
  const s=safest([leg('A','G1',-500,.82),leg('B','G1',-300,.74),leg('C','G2',-400,.79),leg('D','G3',-200,.66)],{n:2});
  assert.deepEqual(s.legs.map(l=>l.player),['A','C']);
});

test('grading: one loss loses, a void leg drops out, unknown stays pending', ()=>{
  const t={legs:[{id:'a'},{id:'b'},{id:'c'}]};
  assert.equal(grade(t,{a:true,b:true,c:true}),'won');
  assert.equal(grade(t,{a:true,b:'void',c:true}),'won');
  assert.equal(grade(t,{a:true,b:false}),'lost');
  assert.equal(grade(t,{a:true,b:true}),'pending');
});
