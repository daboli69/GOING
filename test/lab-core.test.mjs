import test from 'node:test';
import assert from 'node:assert/strict';
import {priceAt,pricingTable,roiSummary,researchLab,forwardStart,lagTest} from '../site/lab-core.mjs';
import {nbaCorrelations} from '../site/fair-ladder.mjs';
import {american} from '../site/math.mjs';

test('price at a moment follows the saved path and never looks ahead',()=>{
  const leg={path:[[100,-110],[130,-120],[160,-150]]};
  assert.equal(priceAt(leg,99),null);
  assert.equal(priceAt(leg,100),-110);
  assert.equal(priceAt(leg,159),-120);
  assert.equal(priceAt(leg,500),-150);
  assert.equal(priceAt({},500),null);
});

test('nightly correlations replace shipped ones only with enough games',()=>{
  const table=pricingTable({'same player':{'Points+Threes':{n:5000,r:.6},'Points+Rebounds':{n:20,r:.9}}});
  assert.equal(table['same player']['Points+Threes'],.6);
  assert.equal(table['same player']['Points+Rebounds'],nbaCorrelations['same player']['Points+Rebounds']);
  assert.equal(nbaCorrelations['same player']['Points+Threes'],.705,'the shipped table is not changed');
});

test('ROI summary',()=>{
  const s=roiSummary([{price:'+100',result:'won'},{price:'+100',result:'lost'}]);
  assert.equal(s.n,2);assert.equal(s.roi,0);assert.equal(s.hit,.5);
});

// A small synthetic slate: one player with points and threes ladders on two dates, before and after the start.
function slate(date,points,threes,{path=false}={}){
  const legs=[];
  const add=(stat,value,ladder)=>{for(const [line,p] of ladder)for(const side of ['Over','Under']){
    const chance=side==='Over'?p:1-p, price=american(Math.min(.98,chance+.01));
    const won=side==='Over'?value>line:value<line;
    legs.push({date,game:'g'+date,player:'p1',team:'BOS',stat,side,line,price,odds:price,provider:'Kalshi',value,result:won?'won':'lost',
      context:{type:'G'},...(path?{path:[[Date.parse(date+'T20:00:00Z')/60000,price]]}:{})});
  }};
  add('Points',points,[[14.5,.8],[19.5,.6],[24.5,.35],[29.5,.15]]);
  add('Threes',threes,[[0.5,.85],[1.5,.6],[2.5,.35],[3.5,.15]]);
  return legs;
}

test('the research log separates results before and after the forward start',()=>{
  const before=slate('2026-12-01',27,4), after=slate(forwardStart,12,0,{path:true});
  const lab=researchLab([...before,...after]);
  assert.equal(lab.forwardStart,forwardStart);
  assert.equal(lab.sample.legs,before.length+after.length);
  assert.ok(lab.calibration.length>0);
  assert.ok(lab.types.avoid.before.n>0,'longshot Overs on type G before the start');
  assert.ok(lab.types.avoid.forward.n>0);
  assert.ok(lab.pairs.forward.n>0);
  assert.ok(Number.isFinite(lab.pairs.forward.copula));
});

test('the lag test uses only Kalshi prices that existed at the DraftKings minute',()=>{
  const kalshi=slate(forwardStart,25,2,{path:true}).filter(l=>l.stat==='Points');
  const minute=Date.parse(forwardStart+'T20:00:00Z')/60000;
  const dk={date:forwardStart,game:'g'+forwardStart,player:'p1',team:'BOS',stat:'Points',side:'Over',line:22.5,provider:'DraftKings',
    price:'+200',result:'won',value:25,path:[[minute-30,'+200']]};
  const groups=new Map([[[forwardStart,'g'+forwardStart,'p1','Points'].join('|'),{legs:kalshi}]]);
  assert.equal(lagTest([dk],groups).n,0,'Kalshi had no price yet when DraftKings was seen');
  assert.equal(lagTest([{...dk,path:[[minute+5,'+200']]}],groups).n,1);
});
