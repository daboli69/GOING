import test from 'node:test';
import assert from 'node:assert/strict';
import {picksSection,picksState,reason,recordHTML} from '../site/tonight-picks-view.mjs';
import {tonightPage} from '../site/tonight.mjs';
import {bet,drawBet} from '../site/bet-slip.mjs';
import {topRecord} from '../scripts/ev-record.mjs';

const now=Date.parse('2027-01-02T22:00:00Z'), iso=m=>new Date(now+m*60000).toISOString(), since='2027-01-02T12:00:00.000Z';
const row=(n,o={})=>({player:'Player '+n,team:'BOS',stat:'Points',side:'Over',line:20.5,game:'A'+n+'@H'+n,tip:iso(120),book:'Fanatics',american:-110,fair:.5733,ev:.09,by:{kalshi:.58,novig:.57,pinnacle:.57},agree:true,checked:iso(-1),...o});
const entry=(n,o={})=>({ref:'r'+n,sport:'nba',at:iso(-60),book:'Fanatics',line:20.5,american:-110,limit:-122,...o});
const data=(rows,top,o={})=>({feeds:{nba:{updated:iso(-1),rows,tracked:[1,2,3,4].map(n=>({...row(n),ref:'r'+n,at:iso(-61)})),top:{at:iso(-1),now:[],log:[],...top},...o.nba},nfl:{updated:iso(-1),rows:[],tracked:[],...o.nfl}},record:o.record??null});
const games=[{sport:'nba',start:now+72e5}], html=(d,o={})=>picksSection(d,{now,since,games,...o}), clean=h=>{assert.doesNotMatch(h,/undefined|NaN|null|\p{Extended_Pictographic}/u);return h;};

test('a card says what to bet, at which price, down to what and why, in the order it was sent',()=>{
  const h=clean(html(data([row(1),row(2)],{now:['r2','r1']})));
  assert.ok(h.indexOf('Player 2')<h.indexOf('Player 1'));assert.match(h,/Worth taking down to <strong>.122/);assert.match(h,/Kalshi 58%, Novig 57% and Pinnacle 57% all put this above the 52% that .110 needs/);
  assert.match(h,/Checked at 4:59 PM ET/);assert.match(h,/Promising, Not Proven/);assert.match(reason(row(1,{by:{kalshi:.58,novig:.57}})),/^Kalshi 58% and Novig 57% both put/);
  assert.doesNotMatch(h,/No pick right now/);
});
test('the page never adds a bet of its own',()=>{
  const h=html(data([row(1),row(2)],{now:['r1']}));assert.match(h,/Player 1/);assert.doesNotMatch(h,/Player 2/);
  assert.equal(picksState(data([row(1,{agree:false})],{now:['r1']}),{now,games}).cards.length,0,'a bet that stopped qualifying is not drawn');
  assert.equal(picksState(data([row(1,{tip:iso(-5)})],{now:['r1']}),{now,games}).cards.length,0);
});
test('each empty state says what is true',()=>{
  const none=data([],{}), state=(d,o)=>clean(html(d,o));
  assert.match(state(none),/No pick right now\./);assert.match(state(none,{games:null}),/No pick right now\./);
  assert.match(state(none,{games:[{sport:'nba',start:now-1}]}),/games have started/);assert.match(state(none,{games:[]}),/No NBA or NFL games left today/);
  const late=iso(-20), old=data([row(1)],{now:['r1']},{nba:{updated:late},nfl:{updated:late}});
  for(const d of [old,null,data([row(1)],{now:['r1'],at:late}),data([row(1)],null,{nba:{top:undefined}})]){const h=state(d);assert.match(h,/could not be checked/);assert.doesNotMatch(h,/Player 1|No pick right now/);}
  const half=data([row(1)],{},{nba:{updated:late},nfl:{top:{at:iso(-1),now:['r1'],log:[]}}}), h=state(half,{games:[...games,{sport:'nfl',start:now+1}]});
  assert.match(h,/No fresh NBA prices since 4:40 PM ET/);assert.match(h,/in the prices we could check/);assert.doesNotMatch(h,/Player 1/);
});
test('earlier picks keep their first price, say how they stand, and leave out the trial',()=>{
  const log=[entry(1),entry(2),entry(3,{at:'2027-01-02T11:00:00.000Z'}),entry(4)], d=data([row(1,{american:-118}),row(2,{agree:false})],{log},{record:{recent:[{ref:'r4',result:'won'}]}});
  const s=picksState(d,{now,games,since});assert.deepEqual(s.earlier.map(x=>[x.ref,x.american,x.status]),[['r1',-110,'good'],['r2',-110,'off'],['r4',-110,'won']]);
  const h=clean(html(d));assert.match(h,/Still Good/);assert.match(h,/Pass<\/span><small class="pick-pass">No longer qualifies/);assert.match(h,/Hit/);assert.doesNotMatch(h,/withdrawn|gone/i);
  assert.deepEqual(picksState(d,{now,games,since:null}).earlier,[]);
  assert.match(html(data([],{log},{nba:{updated:iso(-20)}})),/Not checked since 4:40 PM ET/);
});
test('the record is its own, and trial picks are never in it',()=>{
  const rows=[1,2,3].map(n=>({...row(n),sport:'nba',ref:'r'+n,result:n===2?'lost':'won',profit:n===2?-1:1})), log=[entry(1),entry(2),entry(3,{at:'2027-01-01T00:00:00.000Z'})];
  const top=topRecord(log,rows,since);assert.deepEqual(top.picks.map(x=>x.ref).sort(),['r1','r2']);assert.deepEqual([top.won,top.lost],[1,1]);
  const all={tracked:3,won:80,lost:81,off:0,games:26,units:5.5}, h=clean(recordHTML({top,all},{since}));
  assert.match(h,/since January 2:<\/strong> 1-1, −0\.1 units/);assert.match(h,/Too few to judge/);assert.match(h,/80-81, \+5\.5 units/);assert.doesNotMatch(h,/Player 3/);
  assert.match(recordHTML({top:topRecord(log,rows,null),all},{since:null}),/not started/);
});
test('both books on a card, a price under the limit says so, and other pages draw as before',()=>{
  const r={tip:iso(120),f:[-110,1,2,3],d:[-118,1,2,3]}, x={own:'f',book:'Fanatics',price:-110,q:{s:'nba'},leg:{label:'x'}}, text=h=>h.replace(/<img[^>]*>|<[^>]+>/g,' ').replace(/\s+/g,' ');
  assert.doesNotMatch(drawBet(x,r,now),/.118/);assert.match(text(drawBet({...x,both:true,limit:-122},r,now)),/.110 .118/);
  const low=text(drawBet({...x,both:true,limit:-112},r,now));assert.match(low,/.118 too low/);assert.doesNotMatch(low,/Price moved/);
  assert.match(text(drawBet({...x,both:true,limit:-105},r,now)),/Pass: the price moved\./);
  assert.match(text(drawBet({...x,both:true,limit:-122},{...r,d:{line:21.5}},now)),/line is now 21\.5/);
  const b={sport:'nba',player:'A',market:'Points',side:'Over',line:1.5,tip:iso(120),game:'BOS@NYK',book:'Fanatics',price:-110};assert.doesNotMatch(bet(b),/both|limit/);assert.match(bet({...b,both:true,limit:-122}),/limit/);
});
test('a damaged row hides the picks, not the page',t=>{
  t.mock.method(console,'error',()=>{});
  const d=data([row(1,{by:{kalshi:.58,novig:.57}})],{now:['r1']});d.record={top:{since,picks:[{}],won:0,lost:0,off:0,tracked:1}};
  assert.match(html(d),/could not be checked/);
});
test('Tonight opens with the picks and still works without them',()=>{
  const d={picks:data([row(1)],{now:['r1']}),lag:{},games:{},hurt:{}}, h=tonightPage(d,now);
  assert.ok(h.indexOf('Tonight’s Picks')<h.indexOf('Your bets'));assert.match(h,/Player 1/);assert.match(h,/Book Lag picks still open/);
  assert.match(tonightPage({...d,picks:null},now),/could not be checked/);
});
test('a pass never has a price to tap',()=>{
  const r={tip:iso(120),f:[-110,1,2,3],d:[+104,1,2,3]}, x={own:'f',book:'Fanatics',price:-110,both:true,limit:-122,q:{s:'nba'},leg:{label:'x'}}, links=h=>(h.match(/<a /g)??[]).length;
  const h=drawBet({...x,pass:true},r,now);assert.match(h,/104/);assert.equal(links(h),0);assert.doesNotMatch(h,/slipAdd/);
  assert.equal(links(drawBet(x,r,now)),2);assert.match(drawBet(x,r,now),/slipAdd/);
  const one=drawBet({...x,limit:-105},r,now);assert.equal(links(one),1);assert.match(one,/slipAdd/);
  const none=drawBet({...x,limit:120},r,now);assert.equal(links(none),0);assert.doesNotMatch(none,/slipAdd/);
});
test('no pick says when to look again and where to go; after the games it only offers later bets',()=>{
  const d=data([],{}), h=html(d);assert.match(h,/between noon and 9 PM ET/);assert.match(h,/data-act="lagGo"/);assert.match(h,/#build-parlay" data-act="safeGo"/);
  for(const g of [[],[{sport:'nba',start:now-1}]]){const l=html(d,{games:g});assert.match(l,/plus-ev\.html">See \+EV bets for coming games/);assert.doesNotMatch(l,/safeGo|lagGo/);}
  assert.doesNotMatch(html(data([row(1)],{now:['r1']})),/lagGo/);assert.match(tonightPage({picks:d,lag:{},games:{},hurt:{}},now),/id="open-book-lag"/);
});
