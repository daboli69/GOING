import test from 'node:test';
import assert from 'node:assert/strict';
import {buildQuoteBook,injuryLevels,normName,imp,LIMITS} from '../site/quote-core.mjs';

const now='2026-12-21T20:40:00.000Z', tip='2026-12-22T01:00Z';
const fresh='2026-12-21T20:30:00.000Z';
const kal=(player,market,line,over,under,capturedAt=fresh)=>({player,market,line,over,under,capturedAt,a:'MIL',h:'SA'});
const row=(player,market,line,kind,prices,o={})=>({game:'g1',iso:tip,a:'MIL',h:'SAS',team:'SAS',player,market,line,kind,prices,checked:fresh,...o});
const book=(props,checked=fresh)=>({checked,through:'2026-12-21',props});
const quotes=(o)=>buildQuoteBook({now,injuries:{},dkMain:[],dkAlt:[],kalshi:[],...o}).quotes;

test('names match across books: accents, suffixes and punctuation', ()=>{
  assert.equal(normName('Kelly Oubre Jr.'),normName('Kelly Oubre'));
  assert.equal(normName("Kel'el Ware"),normName('Kelel Ware'));
  assert.equal(normName('Nikola Jokić'),normName('Nikola Jokic'));
});

test('a milestone is the Over of N minus a half, and carries only that side', ()=>{
  const qs=quotes({fanatics:book([row('A Player','points',20,'milestone',{Yes:-250})]),kalshi:[kal('A Player','Points',19.5,'-250','+230')]});
  assert.equal(qs.length,1);assert.equal(qs[0].line,19.5);assert.equal(qs[0].side,'Over');assert.equal(qs[0].status,'ok');
  assert.ok(qs[0].fair>.68&&qs[0].fair<.72);assert.ok(Math.abs(qs[0].gap)<.03);
});

test('Harper regression: +100 against a 69% market is dropped as stale or news, not offered as a 19-point edge', ()=>{
  const qs=quotes({fanatics:book([row('Dylan Harper','points',20,'milestone',{Yes:100})]),kalshi:[kal('Dylan Harper','Points',19.5,'-223','+213')]});
  assert.equal(qs[0].status,'dropped');assert.ok(qs[0].why.some(w=>/off the market/.test(w)));
});

test('Oubre regression: a line the book no longer lists is not priced (only rows on the current board exist)', ()=>{
  const qs=quotes({fanatics:book([row('Kelly Oubre Jr.','threes',1.5,'over_under',{Over:-135,Under:100})]),kalshi:[kal('Kelly Oubre Jr.','Threes',1.5,'-108','-100'),kal('Kelly Oubre Jr.','Threes',2.5,'+257','-270')]});
  assert.equal(qs.filter(q=>q.line===2.5).length,0);                       // 2.5 is not on the board, so there is nothing to build on
  assert.ok(qs.every(q=>q.line===1.5));
});

test('a row the book has not re-checked in over 35 minutes is dropped', ()=>{
  const qs=quotes({fanatics:book([row('A Player','points',20.5,'over_under',{Over:105,Under:-125},{checked:'2026-12-21T19:50:00.000Z'})]),kalshi:[kal('A Player','Points',20.5,'-108','+100')]});
  assert.ok(qs.every(q=>q.status==='dropped'&&q.why.some(w=>/old/.test(w))));
});

test('a stale whole board drops everything from that book', ()=>{
  const qs=quotes({fanatics:book([row('A Player','points',20.5,'over_under',{Over:105,Under:-125})],'2026-12-21T19:00:00.000Z'),kalshi:[kal('A Player','Points',20.5,'-108','+100')]});
  assert.ok(qs.every(q=>q.status==='dropped'&&q.why.some(w=>/snapshot is stale/.test(w))));
});

test('no Kalshi price at that line: no fair chance, so no ticket', ()=>{
  const qs=quotes({fanatics:book([row('A Player','points',17.5,'over_under',{Over:-110,Under:-110})]),kalshi:[kal('A Player','Points',19.5,'-108','+100')]});
  assert.ok(qs.every(q=>q.status==='dropped'&&q.fair==null));
});

test('players listed out are dropped; questionable ones are flagged', ()=>{
  const inj={'Milwaukee Bucks':[{name:'Out Guy',status:'Out'},{name:'Maybe Guy',status:'Questionable'}]};
  const k=[kal('Out Guy','Points',9.5,'-150','+140'),kal('Maybe Guy','Points',9.5,'-150','+140')];
  const qs=quotes({fanatics:book([row('Out Guy','points',9.5,'over_under',{Over:-160,Under:130}),row('Maybe Guy','points',9.5,'over_under',{Over:-160,Under:130})]),kalshi:k,injuries:inj});
  assert.ok(qs.filter(q=>q.player==='Out Guy').every(q=>q.status==='dropped'));
  const m=qs.filter(q=>q.player==='Maybe Guy');assert.ok(m.every(q=>q.status==='ok'&&q.flags.includes('questionable')));
});

test('a game about to start is dropped', ()=>{
  const qs=quotes({fanatics:book([row('A Player','points',20.5,'over_under',{Over:105,Under:-125},{iso:'2026-12-21T20:50:00Z'})]),kalshi:[kal('A Player','Points',20.5,'-108','+100')]});
  assert.ok(qs.every(q=>q.status==='dropped'&&q.why.some(w=>/about to start/.test(w))));
});

test('a wide Kalshi spread is not a price; Kalshi and DraftKings far apart means neither is trusted', ()=>{
  const wide=quotes({fanatics:book([row('A Player','points',20.5,'over_under',{Over:105,Under:-125})]),kalshi:[kal('A Player','Points',20.5,'-130','-130')]});
  assert.ok(wide.every(q=>q.status==='dropped'));
  const split=quotes({fanatics:book([row('A Player','points',20.5,'over_under',{Over:105,Under:-125})]),kalshi:[kal('A Player','Points',20.5,'-108','+100')],
    dkMain:[{player:'A Player',market:'Points',line:20.5,over:'-300',under:'+240',capturedAt:fresh,a:'MIL',h:'SA'}]});
  assert.ok(split.filter(q=>q.book==='Fanatics').every(q=>q.status==='dropped'&&q.why.some(w=>/disagree/.test(w))));
});

test('milestone ladders must not get likelier as the line rises', ()=>{
  const qs=quotes({fanatics:book([row('A Player','points',20,'milestone',{Yes:200}),row('A Player','points',25,'milestone',{Yes:-150})]),
    kalshi:[kal('A Player','Points',19.5,'+190','-230'),kal('A Player','Points',24.5,'-140','+120')]});
  assert.ok(qs.every(q=>q.status==='dropped'&&q.why.some(w=>/inconsistent/.test(w))));
});

test('a good price on a live row passes with its gap and fair chance', ()=>{
  const qs=quotes({fanatics:book([row('A Player','points',20.5,'over_under',{Over:105,Under:-125})]),kalshi:[kal('A Player','Points',20.5,'-108','+100')]});
  const over=qs.find(q=>q.side==='Over');
  assert.equal(over.status,'ok');assert.ok(Math.abs(over.fair-.5096)<.01);assert.ok(over.gap>.02&&over.gap<.05);assert.equal(over.fairSrc,'Kalshi');
  assert.ok(imp(105)<over.fair);
});
test('an injured namesake on another team does not block a player; a nickname still matches the report',()=>{
  const code=name=>({'Cleveland Browns':'CLE','Minnesota Vikings':'MIN','New York Giants':'NYG'}[name]??null);
  const level=injuryLevels({'Cleveland Browns':[{name:'Justin Jefferson',status:'Out'}],'New York Giants':[{name:'Cam Skattebo',status:'Questionable'}]},code);
  assert.equal(level('Justin Jefferson',['MIN','GB']),null);
  assert.equal(level('Justin Jefferson',['CLE','PIT']),'out');
  assert.equal(level('Justin Jefferson'),'out','unknown teams keep the cautious answer');
  assert.equal(level('Cameron Skattebo',['NYG','DET']),'questionable');
});
