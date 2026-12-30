// One reference table for every copy of the pricing math. The expected values are written as fractions worked out by hand, not taken from
// GOING's code, so a wrong copy fails here. Methods that differ on purpose (exchange midpoint, removing a margin in proportion,
// frozen fee rules) each have their own test and must not be merged. docs/kalshi-fees.md covers the fee.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../site/track-core.mjs';
import * as F from '../site/fair-price.mjs';
import * as M from '../site/math.mjs';
import * as Q from '../site/quote-core.mjs';
import * as C from '../site/calculators.mjs';
import * as Y from '../site/yard-engine.mjs';
import {impliedChance as tdChance,fairAnytime,fairField} from '../site/nfl-td.mjs';
import {impliedChance as basketChance,fairChances} from '../site/first-basket.mjs';
import {implied as patternChance,noVigOver,patternPicks} from '../site/prop-pattern-core.mjs';
import {americanProb,noVigHome} from '../site/nba-calibration.mjs';
import {decimal as teaserDecimal,breakeven as teaserNeeds} from '../site/teaser-core.mjs';
import {fromAmerican} from '../site/parlay-ui.mjs';
import {payout} from '../site/nfl-trends-core.mjs';
import {legFair,kalshiOver} from '../site/market-chance.mjs';
import {ticketMath} from '../site/parlay-core.mjs';
import {kalshiFee as gateFee} from '../site/edge-test.mjs';
import {fairOver} from '../scripts/plus-ev.mjs';
import {needs as alertNeeds} from '../scripts/book-lag-alerts.mjs';
import {impliedChance as bestBetsChance} from '../scripts/best-bets.mjs';
import {summary,labelRecord} from '../scripts/alert-record.mjs';
import {tally} from '../scripts/ev-record.mjs';
import {noVig as shadowNoVig} from '../scripts/nba-winner-shadow-core.mjs';
import {sampleEntry} from '../scripts/jackpot-alert.mjs';

const near=(a,b,why,by=1e-12)=>assert.ok(typeof a==='number'&&Math.abs(a-b)<by,`${why}: ${a}, expected ${b}`);
// American odds, the chance they need, and what 1 staked returns with the stake.
const TABLE=[[-10000,100/101,1.01],[-900,9/10,10/9],[-400,4/5,5/4],[-300,3/4,4/3],[-150,3/5,5/3],[-110,11/21,21/11],[-100,1/2,2],[100,1/2,2],[110,10/21,2.1],[150,2/5,2.5],
  [300,1/4,4],[400,1/5,5],[900,1/10,10],[1100,1/12,12],[4900,1/50,50],[9900,1/100,100],[100000,1/1001,1001]];

test('every copy turns American odds into the same chance',()=>{
  const copies={impliedProb:T.impliedProb,americanToProb:F.americanToProb,implied:M.implied,imp:Q.imp,td:tdChance,basket:basketChance,pattern:patternChance,calibration:americanProb,
    yard:Y.impliedProb,bestBets:bestBetsChance,alerts:a=>alertNeeds({american:a}),teaser:teaserNeeds};
  for(const [name,f] of Object.entries(copies))for(const [a,chance] of TABLE){near(f(a),chance,name+' '+a);near(f(name==='teaser'?a:(a>0?'+':'')+a),chance,name+' text '+a);}
});
test('every copy turns American odds into the same payout',()=>{
  const copies={dec:Q.dec,yard:Y.americanToDecimal,teaser:teaserDecimal,parlay:fromAmerican,profit:a=>1+F.americanProfit(a),trends:a=>1+payout(a),units:a=>1+T.units('won',a),
    parlayOdds:a=>C.parlayOdds([a]).pays,ticket:a=>ticketMath([{price:a,form:{season:{rate:.5}},game:1}],5,()=>.5).decimal};
  for(const [name,f] of Object.entries(copies))for(const [a,,pays] of TABLE)near(f(a),pays,name+' '+a,pays*1e-12);
  // -110, +150 and +340 together pay exactly 21 times the stake.
  near(sampleEntry(Date.parse('2026-12-30T18:00Z')).decimal,21,'jackpot sample');
});
test('chance to American odds and back',()=>{
  for(const f of [M.american,Q.toAmerican,F.fairAmerican,Y.americanFair])for(const [p,odds] of [[.8,'-400'],[.75,'-300'],[.6,'-150'],[.4,'+150'],[.25,'+300'],[.1,'+900'],[.02,'+4900']])assert.equal(f(p),odds,f.name+' '+p);
  for(let a=101;a<=5000;a+=7)for(const s of [a,-a])assert.equal(Number(M.american(M.implied(s))),s);
});

test('odds that are typed or damaged',()=>{
  const same=[['-110',-110],['\u2212110',-110],['\u2013110',-110],[' -110 ',-110],['+ 150',150],['150',150],['EVEN',100],['even',100],['1,100',1100],['+1,100',1100],['-1,100',-1100],['\u22121,100',-1100],['+12,500',12500]];
  for(const [text,n] of same){assert.equal(T.americanNumber(text),n,text);near(T.impliedProb(text),n>0?100/(n+100):-n/(100-n),text);assert.equal(F.americanToProb(text),T.impliedProb(text));assert.equal(C.readOdds(text),n);}
  for(const x of [null,undefined,'','abc','0','50','-99','1.91','1,10','100/110','-110 -110','+-110','110-','1e3','NaN','Infinity',Infinity,NaN,{}]){
    for(const f of [T.americanNumber,T.impliedProb,F.americanToProb,F.americanProfit,C.readOdds])assert.equal(f(x),null,f.name+' '+String(x));
    assert.equal(T.units('won',x),null,'a win without a price is not a unit');
  }
  // Copies that only read feeds refuse what they do not know. None may read a minus as a plus.
  for(const f of [M.implied,Q.imp,tdChance,basketChance,patternChance,americanProb,bestBetsChance])for(const x of ['\u2212110','EVEN','1,100','abc','',null,0])assert.equal(f(x),null,f.name+' '+x);
  for(const f of [M.implied,Q.imp,tdChance,basketChance,americanProb,bestBetsChance])for(const x of ['50','1.91',-99])assert.equal(f(x),null,f.name+' '+x);
});

test('removing the margin: in proportion for sportsbooks, the midpoint for exchanges',()=>{
  // -110 / -130: 11/21 and 13/23, so the first side is 253/526.
  const a=11/21, b=13/23, fair=253/526;
  near(F.noVig('-110','-130').over,fair,'noVig');near(F.noVig('-110','-130').hold,a+b-1,'hold');near(noVigOver('-110','-130'),fair,'pattern');near(noVigHome({hml:-110,aml:-130}),fair,'calibration');
  near(shadowNoVig(-110,-130),fair,'shadow');near(C.fairOf(-110,-130),fair,'calculator');near(fairAnytime('-110','-130',0),fair,'td');near(legFair({price:-110,other:-130,provider:'DraftKings'}),fair,'leg');
  near(fairOver('pinnacle',-110,-130),fair,'pinnacle');
  // An exchange at 10c Yes and 92c No: the middle is 9c, not 10/102.
  for(const book of ['kalshi','novig'])near(fairOver(book,900,-1150),.09,book);
  assert.ok(fairOver('kalshi',900,-1150)<.1/1.02);
  assert.equal(fairOver('kalshi',-120,-120),null,'a spread over 4 cents is not used');assert.equal(fairOver('pinnacle',-150,-150),null);
  // The leg pages still use the proportional method on Kalshi pairs. Changing it is model research.
  near(kalshiOver([{provider:'Kalshi',line:1.5,over:900,under:-1150}],1.5),.1/1.02,'kalshiOver');
  // Book Lag and its alerts: 10c Yes and 92c No is a fair 9c Over, 91c Under. A +1200 price needs 1/13.
  const row={player:'A',market:'Points',line:20.5,capturedAt:'2026-12-20T20:00:00Z'}, [over,under]=Q.gate([['Over',1200],['Under',-1200]].map(([side,american])=>({book:'Fanatics',...row,side,american,checked:row.capturedAt,kind:'over_under'})),
    {now:'2026-12-20T20:01:00Z',kalshi:[{...row,over:'+900',under:'-1150'}]});
  near(over.fair,.09,'Book Lag Over');near(under.fair,.91,'Book Lag Under');near(over.gap,.09-1/13,'Book Lag gap');
  // A field adds to 1 when it is full, and is divided by the hold when it is not.
  near(fairField({a:100,b:100,c:300},.3).c,.2,'full field');near(fairField({a:300},.25).a,.2,'part field');near(fairChances({a:100,b:100,c:300},.3).fair.a,.4,'basket');
});
test('expected value, with pushes',()=>{
  near(F.expectedValue(.55,-110),.05,'55% at -110');near(F.expectedValue(.5,-110),-1/22,'50% at -110');near(F.expectedValue(.4,150),0,'fair price');
  near(F.expectedValue(.5,-110,.1),.5/1.1-.4,'a push returns the stake');near(Y.evPerDollar(.55,-110),.05,'yard');near(C.parlayOdds([100,300]).need,1/8,'parlay');
  assert.equal(F.expectedValue(.5,null),null);
});

test('Kalshi fee: 7% x price x (1 - price), rounded up once per order of 100',()=>{
  // Kalshi's own table for 100 contracts: 1c $0.07, 5c $0.34, 65c $1.60, 70c $1.47. For one: 1c $0.01, 65c $0.02.
  for(const [p,dollars] of [[.01,.07],[.05,.34],[.5,1.75],[.65,1.6],[.7,1.47]])near(T.kalshiOrderFee(p)*100,dollars,'100 at '+p);
  for(const [p,dollars] of [[.01,.01],[.05,.01],[.65,.02],[.7,.02]]){near(T.kalshiOrderFee(p,1),dollars,'1 at '+p);near(T.kalshiFee(p),dollars,'frozen '+p);near(gateFee(p),dollars,'gate '+p);}
  for(let c=1;c<100;c++){
    const p=c/100, exact=7*c*(100-c)/1e6, fee=T.kalshiOrderFee(p);
    assert.ok(fee>=exact-1e-12&&fee<exact+1e-4+1e-9,'never below the formula, never a cent per order above: '+c);
    assert.ok(T.kalshiFee(p)>=fee-1e-12);
  }
  for(const p of [0,1,-1,2])assert.equal(T.kalshiOrderFee(p),0);
});
test('fees belong to bets made at Kalshi only',()=>{
  // 50c plus 1.75c: a win returns 48.25 on 51.75.
  near(T.units('won','+100','Kalshi'),.4825/.5175,'Kalshi win');assert.equal(T.units('lost','+100','Kalshi'),-1);
  for(const book of ['DraftKings','Draft Kings','Fanatics','Pinnacle',null])assert.equal(T.units('won','+100',book),1,String(book));
  near(T.units('won','+100','Kalshi',T.kalshiFee),.48/.52,'the older rule still works');
  assert.equal(F.kalshiOrderAmerican('+100'),'-107');assert.equal(F.kalshiNetAmerican('+100'),'-108');assert.equal(F.kalshiOrderAmerican('+4900'),'+4573');assert.equal(F.kalshiNetAmerican('+4900'),'+3233');
  near(C.contract(50).cost,.5175,'calculator');
});
test('the frozen NFL prop pattern keeps the fee it was registered with',()=>{
  const [x]=patternPicks([{player:'A',market:'Rush Attempts',line:12.5,over:'+100',under:'+100',a:'X',h:'Y',date:'2026-12-20'}]);
  assert.equal(x.side,'Under');near(x.breakeven,.5,'price');near(x.paid,.52,'price and fee');
});

test('a record with a win, a loss, a push, a void and a pick without a price',()=>{
  const rows=[['won','-110'],['lost','+150'],['push','-110'],['void','-110'],['won',null],[null,'-110']].map(([result,odds],i)=>({result,odds,provider:'DraftKings',game:'g'+i}));
  const s=rows.reduce((s,p)=>T.add(s,p),T.blank());
  assert.deepEqual([s.won,s.lost,s.push,s.void,s.pending,s.stake],[2,1,1,1,1,2]);
  near(s.units,10/11-1,'units');near(T.roi(s),-1/22,'ROI leaves pushes and voids out');near(T.breakeven(s),(11/21+2/5)/2,'break-even');near(T.edgeOverPrice(s),.5-(11/21+2/5)/2,'edge');
  const k=[['won','+100'],['lost','+100']].map(([result,odds],i)=>({result,odds,provider:'Kalshi',game:'g'+i})), now=k.reduce((s,p)=>T.add(s,p),T.blank()), old=k.reduce((s,p)=>T.add(s,p,null,T.kalshiFee),T.blank());
  near(T.breakeven(now),.5175,'break-even with the fee');near(T.breakeven(old),.52,'older rule');assert.equal(T.grossRoi(now),0);near(T.roi(now),(.4825/.5175-1)/2,'net');
});
test('alert and +EV records count what the prices needed',()=>{
  const at='2026-12-20T23:00:00Z', rows=[['won',-110],['lost',-300],['won',150],['void',-110]].map(([result,price],i)=>({ref:'going-'+String(i).padStart(20,'0')+'-fp',sport:'nba',at,result,price,american:price,game:'g'+i,tip:at,profit:0}));
  assert.equal(summary(rows).nba.needed,+(11/21+3/4+2/5).toFixed(1));
  assert.equal(tally(rows).needed,+(11/21+3/4+2/5).toFixed(2));
  // The summary keeps one decimal, so twenty losses at -110 are needed to see a small error: 220/21 is 10.5.
  assert.equal(summary(Array.from({length:20},(_,i)=>({...rows[0],result:'lost',ref:rows[0].ref+i}))).nba.needed,10.5);
  const total=labelRecord(rows.map(r=>({...r,said:{grade:'good'}})),'nba').rows.reduce((s,r)=>s+r.needed,0);near(total,+(11/21+3/4+2/5).toFixed(2),'labels',.011);
});

// A visitor's typed price for a home run (GOING YARD's Edge Finder).
test('typed home run prices: commas and long minus signs work, anything else changes nothing',async()=>{
  const {setManualPrice}=await import('../site/yard-store.mjs'), saved={};
  const before=globalThis.localStorage;Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem:(k,v)=>{saved[k]=JSON.parse(v);}}});
  try{
    for(const [text,stored] of [['1,100','+1100'],['+1,100','+1100'],['450','+450'],['\u2212110','-110'],['EVEN','+100']]){setManualPrice('d',7,text,{});assert.equal(saved.gy_odds.prices[7],stored,text);}
    delete saved.gy_odds;for(const text of ['50','abc','1.1'])assert.equal(setManualPrice('d',7,text,{7:'+450'}),false);assert.equal(saved.gy_odds,undefined);
    setManualPrice('d',7,'',{7:'+450'});assert.deepEqual(saved.gy_odds.prices,{});
  }finally{if(before===undefined)delete globalThis.localStorage;else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:before});}
});
