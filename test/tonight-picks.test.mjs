import test from 'node:test';
import assert from 'node:assert/strict';
import {candidates,joinTops,nextTop,priceLimit,strongGap,topPicks,topSince} from '../site/tonight-picks.mjs';
import {implied} from '../site/math.mjs';
import {evSender,RULES} from '../scripts/plus-ev.mjs';
import {evRecord,mergeTop,topRecord} from '../scripts/ev-record.mjs';

const now=Date.parse('2026-12-29T20:00:00Z'), at=new Date(now).toISOString(), tip='2026-12-30T00:30:00Z';
const row=(n,o={})=>({player:'Player '+n,stat:'Points',side:'Over',line:20.5,game:'A'+n+'@H'+n,tip,book:'Fanatics',american:100,fair:.55,ev:.1,by:{kalshi:.55,novig:.56},agree:true,...o});
const feed=(rows,o={})=>({updated:at,rows,tracked:rows.map(r=>({...r,ref:'ref-'+r.player})),...o});
const refs=(feeds,o)=>topPicks(feeds,{now,...o}).map(r=>r.ref);

test('each condition alone keeps a bet off the list',()=>{
  const n=(o,f={})=>candidates({nba:feed([row(1,o)],f)},now).length, one=row(1);
  assert.equal(n(),1);
  for(const o of [{agree:false},{questionable:true},{tip:'2026-12-29T19:00:00Z'},{tip:'2026-12-31T00:30:00Z'}])assert.equal(n(o),0,JSON.stringify(o));
  assert.equal(n({},{tracked:[]}),0,'not tracked');assert.equal(n({},{tracked:[{...one,ref:'x',refused:true}]}),0);assert.equal(n({},{tracked:[{...one,ref:'x',line:21.5}]}),0,'another line');
  assert.equal(n({},{tracked:[{...one,ref:'x',book:'DraftKings'}]}),1,'the result does not depend on the book');
  assert.equal(n({},{updated:new Date(now-16*60000).toISOString()}),0,'an old list');assert.equal(n({},{updated:null}),0);
  assert.equal(candidates({fbs:feed([one])},now).length,0);assert.equal(candidates({nfl:null},now).length,0);
});
test('at most three, by the smallest lead, one a game and one a player, and never filled up',()=>{
  const r=[row(1,{by:{kalshi:.53,novig:.60}}),row(2,{by:{kalshi:.56,novig:.56}}),row(3,{by:{kalshi:.55,novig:.55}}),row(4,{by:{kalshi:.54,novig:.58}})];
  const feeds={nba:feed(r.slice(0,2)),nfl:feed(r.slice(2))};
  assert.deepEqual(refs(feeds),['ref-Player 2','ref-Player 3','ref-Player 4']);
  assert.deepEqual(refs({nfl:feed(r.slice(2).reverse()),nba:feed(r.slice(0,2).reverse())}),refs(feeds),'the order of the lists does not matter');
  assert.deepEqual(refs(feeds,{held:['ref-Player 1']}),['ref-Player 1','ref-Player 2','ref-Player 3'],'a bet on the list stays');
  assert.deepEqual(refs({nba:feed([row(1),row(2,{game:'A1@H1'})])}).length,1);
  const two=[row(1),row(1,{stat:'Assists',game:'X@Y'})];assert.equal(topPicks({nba:{updated:at,rows:two,tracked:two.map((t,i)=>({...t,ref:'r'+i}))}},{now}).length,1);
  assert.deepEqual(refs({nba:feed([row(2),row(1)])}),['ref-Player 1','ref-Player 2'],'ties are stable');assert.deepEqual(refs({}),[]);
});
test('the price limit is the last price that is still Strong',()=>{
  assert.equal(strongGap,RULES.agreeGap);
  assert.equal(priceLimit(row(1,{american:-110,by:{kalshi:.58,novig:.57}})),-122);assert.equal(priceLimit(row(1,{american:150,by:{kalshi:.44,novig:.45}})),139);assert.equal(priceLimit(row(1,{american:120,by:{kalshi:.52,novig:.53}})),-100);
  for(let p=.13;p<.95;p+=.0013){
    const limit=priceLimit({by:{a:p,b:p+.01}}), worse=limit===-100||limit===100?-101:limit-1;
    assert.ok(p-implied(limit)>=strongGap-1e-9,p+' '+limit);assert.ok(p-implied(worse)<strongGap,p+' '+worse);
  }
  assert.equal(priceLimit({agree:true,american:-110,by:{a:.5438,b:.6}}),-110,'rounding never rejects the price on the card');
});
test('the log keeps the first look at every pick, and two copies join into one',()=>{
  const a=nextTop(null,{nba:feed([row(1)])},now), b=nextTop(a,{nba:feed([row(1,{american:110})],{updated:new Date(now+60000).toISOString()})},now+60000);
  assert.deepEqual(a.log,[{ref:'ref-Player 1',sport:'nba',at,book:'Fanatics',line:20.5,american:100,limit:-112}]);assert.deepEqual(b.log,a.log);
  const gone=nextTop(b,{nba:feed([])},now+60000);assert.deepEqual([gone.now,gone.log.length],[[],1]);assert.equal(nextTop(b,{},now+4*864e5).log.length,0);
  const later={at:b.at,now:['x'],log:[{...a.log[0],at:b.at,american:1}]};
  assert.deepEqual(joinTops(a,later),{at:b.at,now:['x'],log:a.log});assert.equal(joinTops(null,{}),null);
  assert.deepEqual(mergeTop(a.log,[later]),a.log);assert.deepEqual(mergeTop(a.log,[]),a.log);
});
test('only picks visitors could see count, at the price of the log, and the Strong record stays the same',()=>{
  const rows=['won','lost','won'].map((result,i)=>({...row(i),ref:'r'+i,sport:'nba',at,result,profit:result==='won'?1:-1})), x=(i,o)=>({ref:'r'+i,at,american:150,...o}), log=[x(0),x(1),x(2,{at:'2026-12-28T00:00:00.000Z'}),x(9)];
  const r=topRecord(log,rows,at);assert.deepEqual([r.since,r.tracked,r.won,r.lost,r.units,r.needed],[at,2,1,1,.5,.8]);
  if(!topSince)assert.equal(evRecord(rows,now,log).top.tracked,0,'a trial');
  const {top,...rest}=evRecord(rows,now,log);assert.deepEqual(rest,evRecord(rows,now));
});

const seen=new Date(now-60000).toISOString(), market=(over,under)=>({key:'player_points',description:'Points',last_update:seen,period:null,suspended_at:null,outcomes:[['Over',over],['Under',under]].map(([name,price])=>({name,description:'A Player',price,point:20.5,last_seen_at:seen}))});
const books=[{id:'1',home_team:'Toronto Raptors',away_team:'New York Knicks',commence_time:tip,live:false,is_outright:false,bookmakers:Object.entries({fanatics:market(110,-140),kalshi:market(-105,102),novig:market(-104,102)}).map(([key,m])=>({key,markets:[m]}))}];
// A Worker that keeps what it is sent. `fail(method,sport)` makes one request fail.
function worker(files={},fail=()=>false){
  const calls=[], post=async(u,i)=>{const sport=u.split('/').pop(), method=i.method??'GET';calls.push(method+' '+sport);if(fail(method,sport))return new Response('',{status:500});
    if(method==='PUT'){files[sport]=JSON.parse(i.body);return new Response('{}');}return new Response(JSON.stringify(files[sport]??{updated:null,rows:[]}));};
  return {files,calls,post};
}
const sender=(w,o={})=>{const reads=[], logs=[];return {reads,logs,send:evSender({token:'x',now:()=>now,log:m=>logs.push(m),post:w.post,read:async(p,_,b)=>{reads.push(b.length);return {bets:b.map(x=>({ref:x.ref,status:'open'}))};},...o})};};
test('the loop sends the picks with both lists, once a bet is tracked, and a new run goes on from them',async()=>{
  const w=worker(), s=sender(w);
  await s.send('nba',books);assert.deepEqual(w.files.nba.top.now,[],'one look is not enough');
  await s.send('nba',books);const ref=w.files.nba.tracked[0].ref;assert.deepEqual([w.files.nba.top.now,w.files.nba.top.log.map(x=>x.ref)],[[ref],[ref]]);
  await s.send('nfl',[]);assert.deepEqual(w.files.nfl.top.now,[ref],'one list for both sports');
  await s.send('fbs',[]);assert.equal('top' in w.files.fbs,false);
  assert.deepEqual(s.reads,[1],'no request to the provider but the one that tracks the bet');
  const first=w.files.nba.top.log[0], again=sender(w,{now:()=>now+60000});await again.send('nfl',[]);assert.deepEqual([w.files.nfl.top.now,w.files.nfl.top.log],[[ref],[first]]);
});
test('a failure in the picks never holds back the list or the tracking, and keeps the last answer',async()=>{
  const good=worker(), bad=worker(), a=sender(good), b=sender(bad,{next:()=>{throw new Error('x');}});
  for(const s of [a,b]){await s.send('nba',books);await s.send('nba',books);}
  const {top,...rest}=good.files.nba;assert.deepEqual(bad.files.nba,rest);assert.deepEqual(a.reads,b.reads);assert.match(b.logs.join(),/not chosen/);
  // The other sport's list cannot be read after a restart: this sport's file keeps the picks it had.
  const half=worker({nba:good.files.nba},(m,sport)=>m==='GET'&&sport==='nfl'), c=sender(half);assert.equal(await c.send('nba',books),1);assert.deepEqual(half.files.nba.top,top);
});
test('a pick nobody saw, because the list did not go out, is not logged',async()=>{
  let down=false;const w=worker({},m=>m==='PUT'&&down), s=sender(w,{now:()=>t});let t=now;
  await s.send('nba',books);down=true;t+=1000;assert.equal(await s.send('nba',books),null);
  down=false;t+=1000;await s.send('nba',books);assert.deepEqual(w.files.nba.top.log.map(x=>x.at),[new Date(t).toISOString()]);
});
