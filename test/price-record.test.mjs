import test from 'node:test';
import assert from 'node:assert/strict';
import {boardLines,closing,followBets,mergePrices,newRows,priceSender,sideQuotes} from '../scripts/price-record.mjs';
import {evSender,fairOver} from '../scripts/plus-ev.mjs';
import {handle} from '../workers/live-prices/index.mjs';

const now=Date.parse('2026-12-30T22:00:00Z'), T=now/1000, start='2026-12-31T00:30:00Z', iso=t=>new Date(t).toISOString();
const market=(over,under,line=20.5,at=now-30000,key='player_points',player='A Player')=>({key,last_update:iso(at),outcomes:[['Over',over],['Under',under]].filter(x=>x[1]!=null).map(([name,price])=>({name,description:player,point:line,price,last_seen_at:iso(at)}))});
const event=(books,o={})=>({id:1,commence_time:start,home_team:'San Antonio Spurs',away_team:'New York Knicks',bookmakers:Object.entries(books).map(([key,m])=>({key,markets:[m].flat()})),...o});
const all={draftkings:market(-110,-110),fanatics:market(110,-140),kalshi:market(-105,102),novig:market(-104,102),pinnacle:market(-112,-108)};
const at=iso(now), pick=o=>({k:'nba|2026-12-30|g|1|Points|Over',sport:'nba',kind:'prop',a:'NY',h:'SA',start,player:'A Player',market:'Points',side:'Over',line:20.5,odds:'-105',provider:'Kalshi',tools:{'nba-props':{prob:null}},at,...o});
const post=(files={},key='k')=>{const env={WRITE_KEY:key,BOARD:{idFromName:n=>n,get:n=>({read:async w=>files[n+w]??null,write:async(b,w)=>{files[n+w]=b;}})}};return (u,i)=>handle(new Request(u,{...i,redirect:'follow'}),env);};
import {liveKey} from '../scripts/live-key.mjs';
const boards=async(events,sport='nba')=>{const files={};await priceSender({token:'t',post:post(files,liveKey('t')),log:m=>{throw new Error(m);}})(sport,events,[],fairOver,now);return {[sport]:JSON.parse(files['evev-'+sport+'-prices'])};};
const rows=(files,picks,o={})=>newRows({picks,at,known:new Set(),have:new Set(),files,fairOver,...o});

test('a pick gets the price of its own game, player, stat, side and line from every source',async()=>{
  const files=await boards([event(all)]), [r]=rows(files,[pick()]);
  assert.deepEqual([r.draftkings,r.fanatics],[[-110,T-30],[110,T-30]]);
  assert.equal(r.kalshi[0],+fairOver('kalshi',-105,102).toFixed(4));assert.equal(r.fair,+((r.kalshi[0]+r.novig[0]+r.pinnacle[0])/3).toFixed(4));
  assert.deepEqual([r.at,r.board,r.start,r.odds],[T,T,Date.parse(start)/1000,'-105']);
  const under=rows(files,[pick({k:'u',side:'Under'})])[0];assert.equal(under.fanatics[0],-140);assert.ok(Math.abs(under.kalshi[0]+r.kalshi[0]-1)<1e-9);
  for(const o of [{line:21.5},{player:'B Player'},{market:'Assists'},{h:'BOS'},{start:'2027-01-02T00:30:00Z'}]){
    const x=rows(files,[pick(o)])[0];assert.deepEqual([x.draftkings,x.fanatics,x.kalshi,x.fair],[null,null,null,null],JSON.stringify(o));}
  assert.equal(rows(await boards([event({draftkings:{...market(-110,-110),period:'h1'}})]),[pick()])[0].draftkings,null,'a half is another bet');
});
test('a model winner is matched to its moneyline and keeps its chance',async()=>{
  const h2h={key:'h2h',last_update:iso(now-30000),outcomes:[{name:'San Antonio Spurs',price:-150,last_seen_at:iso(now-30000)},{name:'New York Knicks',price:130,last_seen_at:iso(now-30000)}]};
  const files=await boards([event({draftkings:h2h})]), m=o=>rows(files,[pick({k:'m',kind:'model',market:'Winner',line:null,player:null,tools:{'nba-model':{prob:.6}},...o})])[0];
  assert.equal(m({side:'SA'}).draftkings[0],-150);assert.equal(m({side:'NY'}).draftkings[0],130);assert.deepEqual(m({side:'SA'}).prob,{'nba-model':.6});
});
test('missing stays missing: no board, an old board, a one-sided or wide sharp market',async()=>{
  for(const files of [{},{nba:{...(await boards([event(all)])).nba,at:T-901}}]){const [r]=rows(files,[pick()]);assert.deepEqual([r.board,r.draftkings,r.kalshi,r.fair],[null,null,null,null]);}
  const [r]=rows(await boards([event({kalshi:market(-105,null),novig:market(-130,-120)})]),[pick()]);
  assert.deepEqual([r.kalshi,r.novig,r.draftkings],[null,null,null]);
});
test('nothing seen after the pick counts, and a stale sharp price is kept but not averaged',async()=>{
  const later=(await boards([event(all)])).nba, early=iso(now-60000);
  assert.equal(newRows({picks:[pick({at:early})],at:early,known:new Set(),have:new Set(),files:{nba:later},fairOver})[0].draftkings,null,'the whole board is later');
  assert.equal(newRows({picks:[pick({at:early})],at:early,known:new Set(),have:new Set(),files:{nba:{...later,at:T-61}},fairOver})[0].draftkings,null,'one price is later');
  const [r]=rows(await boards([event({kalshi:market(-105,102,20.5,now-700000),novig:market(-104,102)})]),[pick()]);
  assert.equal(r.kalshi[1],T-700);assert.equal(r.fair,r.novig[0]);
});
test('each pick and line is written once, by the run that made it',async()=>{
  const files=await boards([event(all)]), have=new Set(rows(files,[pick()]).map(r=>r.key));
  assert.equal(rows(files,[pick()],{have}).length,0,'a refresh');assert.equal(rows(files,[pick()],{known:have}).length,0,'made before prices were kept');
  assert.equal(rows(files,[pick({at:iso(now-9e5)})]).length,0,'not seen by this run');assert.equal(rows(files,[pick({start:iso(now-1)})]).length,0,'started');
  assert.equal(rows(files,[pick({line:21.5})],{have}).length,1,'a new line is a new price');assert.equal(rows(files,[pick({sport:'nhl'})]).length,0);
});
test('two players with one name are not mixed up, and the better of two equal bets is kept',()=>{
  const m=market(-110,-110);m.outcomes.push(...market(150,-190).outcomes);
  m.outcomes.forEach((o,i)=>{o.player_id=i<2?'x':'y';});assert.equal(boardLines('nba',[event({draftkings:m})],now).size,0);
  m.outcomes.forEach(o=>{o.player_id='x';});assert.equal([...boardLines('nba',[event({draftkings:m})],now).values()][0].Over.draftkings.american,150);
});
const bet={ref:'goingev-1',at,game:'NYK@SAS',tip:start,stat:'Points',player:'A Player',side:'Over',line:20.5}, S=Date.parse(start);
const step=(kept,t,books)=>followBets(kept,[bet],boardLines('nba',[event(books)],t),t,fairOver);
const books=(t,skip=[])=>Object.fromEntries(Object.entries({draftkings:market(-110,-110,20.5,t-20000),fanatics:market(110,-140,20.5,t-20000),kalshi:market(-105,102,20.5,t-20000)}).filter(([b])=>!skip.includes(b)));
test('a Strong bet keeps its first price and its last one before the start',()=>{
  const first=step({},now,books(now)), t=S-60000, last=step(first,t,{...books(t),fanatics:market(-120,-105,20.5,t-20000)});
  assert.deepEqual(first['goingev-1'].open.fanatics,[110,T-20]);assert.deepEqual(last['goingev-1'].open,first['goingev-1'].open);
  assert.deepEqual(last['goingev-1'].last.fanatics,[-120,t/1000-20,t/1000]);
  assert.deepEqual(step(last,S+60000,books(S+60000)),last,'nothing after the start');assert.deepEqual(step(last,now,books(now)),last,'nothing older');
  assert.equal(step({},now+60000,books(now+60000))['goingev-1'].open,undefined,'a bet from an earlier check has no first price here');
  assert.deepEqual(followBets(last,[],new Map(),now,fairOver),{});
});
test('only a price still posted in the last five minutes is a verified close',()=>{
  const day=step({},now,books(now)), at_=(t,b)=>closing(step(day,t,b)['goingev-1']);
  const near=S-4*60000, early=S-20*60000;
  assert.deepEqual(at_(near,books(near,['fanatics'])),{draftkings:'verified',fanatics:'last',kalshi:'verified',novig:'missing',pinnacle:'missing'});
  assert.equal(at_(early,books(early)).draftkings,'last','the loop stopped before the start');
  assert.equal(at_(near,{draftkings:market(-110,-110,20.5,near-700000)}).draftkings,'stale');
});
test('the saved record never loses a first price or goes back in time',()=>{
  const first=step({},now,books(now)), t=S-60000, last=step(first,t,books(t)), row={ref:'goingev-1',american:110,result:'won'};
  const a=mergePrices([row],{nba:{bets:first}},now), b=mergePrices(a,{nba:{bets:{'goingev-1':{...last['goingev-1'],open:{at:1}}}}},S+1);
  assert.equal(a[0].prices.closing,undefined);assert.deepEqual(b[0].prices.open,first['goingev-1'].open);assert.equal(b[0].prices.closing.draftkings,'verified');
  assert.deepEqual(mergePrices(b,{nba:{bets:first}},S+2),b);assert.deepEqual(mergePrices(b,{},S+2),b);assert.deepEqual([b[0].american,b[0].result],[110,'won']);
  assert.deepEqual(mergePrices([row],{},now),[row]);
});
test('the prices are private, survive a restart, and a failure never reaches the +EV list',async()=>{
  const files={}, p=post(files,liveKey('t')), u='https://live.goingplaybook.com/ev/nba/prices';
  assert.equal((await p(u,{})).status,401);assert.equal((await p(u,{method:'PUT',body:'{"lines":[]}'})).status,401);
  const run=()=>priceSender({token:'t',post:p,log(){}});
  await run()('nba',[event(books(now))],[bet],fairOver,now);const t=now+60000;await run()('nba',[event(books(t))],[bet],fairOver,t);
  const kept=JSON.parse(files['evev-nba-prices']).bets['goingev-1'];assert.equal(kept.open.at,T);assert.equal(kept.check,T+60);
  let puts=0;assert.equal(await priceSender({token:'t',log(){},post:async(_,i)=>{puts+=i.method==='PUT';return new Response('',{status:500});}})('nba',[],[bet],fairOver,now),null);assert.equal(puts,0);
  const send=evSender({token:'t',now:()=>now,log(){},prices:priceSender({token:'t',log(){},post:async()=>{throw new Error('down');}}),post:async(_,i)=>new Response(i.method==='PUT'?'{}':'{"tracked":[]}')});
  assert.equal(await send('nba',[event(all)]),1);
});
