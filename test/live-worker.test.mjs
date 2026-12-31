import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {drawBet} from '../site/bet-slip.mjs';
import {save,find} from '../workers/live-prices/slips.mjs';
import {handle,tooMany} from '../workers/live-prices/index.mjs';
import {slipSender} from '../scripts/bet-slips.mjs';
import {liveWorkerProblems} from '../scripts/health.mjs';
import {sender} from '../scripts/book-lag-alerts.mjs';

registerHooks({resolve:(s,c,next)=>s==='cloudflare:workers'?{url:'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env;}}',shortCircuit:true}:next(s,c)});
const {Board}=await import('../workers/live-prices/board.mjs');
const now=Date.parse('2026-12-28T20:00:00Z'), at=new Date(now).toISOString(), iso='2026-12-29T00:30:00Z';
const context=db=>({getWebSockets:()=>[],storage:{sql:{exec:(q,...x)=>{const s=db.prepare(q);const rows=/^SELECT/.test(q)?s.all(...x):(s.run(...x),[]);return {toArray:()=>rows};}}}});
const game=(id='g1',m={Points:{'joker|28.5|O':{f:[-115,'o','m']}}})=>({id,day:'2026-12-28',a:'DEN',h:'LAL',iso,e:{f:'e'},m,main:{}});

test('the board keeps files and games, and moves games out of the first table',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE games(id TEXT PRIMARY KEY, sport TEXT, start INTEGER, body TEXT)');
  db.prepare('INSERT INTO games VALUES(?,?,?,?)').run('old','nba',1,JSON.stringify({...game('old'),a:'BOS'}));
  const board=new Board(context(db),{});
  assert.equal(await board.read(),null);await board.write('{"games":[]}');assert.equal(await board.read(),'{"games":[]}');
  assert.deepEqual([...board.store.games('nba')].map(g=>g.id),['old']);
  assert.deepEqual(await board.saveSlips(JSON.stringify({sport:'nba',at:new Date().toISOString(),read:['Points'],seen:['g1'],games:[{...game(),iso:new Date(Date.now()+3*3600000).toISOString()}]})),{ok:1});
  assert.ok((await board.saveSlips('{}')).error);
  assert.equal(db.prepare('SELECT count(*) n FROM slips').get().n>=1,true);assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE name='games'").get().n,0);
  new Board(context(db),{});   // waking up again changes nothing
});
test('every list the Worker accepts has a place of its own on the board',async()=>{
  const board=new Board(context(new DatabaseSync(':memory:')),{}), env={WRITE_KEY:'k',BOARD:{idFromName:x=>x,get:()=>board}}, headers={authorization:'Bearer k'};
  const paths=['nba','nfl','fbs'].flatMap(s=>['/ev/'+s,'/ev/'+s+'/prices']), ask=(p,o={})=>handle(new Request('https://live.goingplaybook.com'+p,{headers,...o}),env);
  for(const p of paths)assert.equal((await ask(p,{method:'PUT',body:JSON.stringify({updated:p,rows:[],lines:[]})})).status,200);
  for(const p of paths)assert.equal((await (await ask(p)).json()).updated,p);
  await assert.rejects(board.write('{}','ev-mlb'),/no slot/);
});
test('a game too big to keep does not make its old prices look new',()=>{
  const games=new Map();let seen=null;
  const store={games:()=>[...games.values()],putGame:(id,s,t,x)=>games.set(id,x),dropGame:id=>games.delete(id),seen:()=>seen&&structuredClone(seen),putSeen:(s,x)=>{seen=x;}};
  save(store,{sport:'nba',at,read:['Points'],seen:['g1'],games:[game()]});
  save(store,{sport:'nba',at:new Date(now+60000).toISOString(),read:['Points'],seen:['g1'],games:[game('g1',{Points:{x:{f:[1,'y'.repeat(900001),'z']}}})]});
  assert.equal(seen.g1,at);
  assert.equal(find(store,[{s:'nba',d:null,g:'DEN@LAL',m:'Points',k:['joker|27.5|O']}],now)[0].f.line,28.5);
});
test('a far game is sent at most every five minutes, a near one each time it changes',async()=>{
  let t=now;const sent=[], send=slipSender({token:'x',now:()=>t,log(){},post:async(u,i)=>{sent.push(JSON.parse(i.body).games.length);return new Response('{}');}});
  const board=price=>{const at=new Date(t).toISOString(), o=(name,price,id)=>({name,description:'',price,point:null,book_outcome_id:'o'+id,book_market_id:'m'+id,last_seen_at:at});
    return [{id:'9',home_team:'Toronto Raptors',away_team:'New York Knicks',commence_time:iso,live:false,is_outright:false,bookmakers:[{key:'fanatics',book_event_id:'77',
      markets:[{key:'h2h',description:'h2h',last_update:at,period:null,suspended_at:null,team:null,outcomes:[o('Toronto Raptors',-150,1),o('New York Knicks',price,2)]}]}]}];};
  const go=price=>send('nba',board(price),{markets:['h2h'],period:null});
  await go(120);t+=60000;await go(125);t+=5*60000;await go(125);t=Date.parse(iso)-3600000;await go(130);t+=60000;await go(135);
  assert.equal(sent.join(),'1,0,1,1,1');
});
test('a visitor has a limit, and a bet at another book says where Fanatics and DraftKings are',()=>{
  const all=Array.from({length:91},()=>tooMany('v',now));assert.equal(all[89],false);assert.equal(all[90],true);assert.equal(tooMany('v',now+60000),false);
  assert.match(drawBet({book:'Kalshi',price:-122},{at,tip:iso,f:{line:20.5},d:{line:23.5}},now),/Fanatics 20\.5 · DraftKings 23\.5/);
  assert.match(drawBet({book:'Kalshi',price:-122},{at,tip:iso},now),/not at Fanatics or DraftKings now/);
});
test('the health check notices a stopped live page and old bet links',()=>{
  const slate=[{status:'LIVE',iso}], fresh=new Date(now-60000).toISOString(), old=new Date(now-70*60000).toISOString();
  assert.deepEqual(liveWorkerProblems({nbaLive:{updated:fresh},links:[{game:'A @ B',at:fresh}]},slate,now),[]);
  assert.deepEqual(liveWorkerProblems({nbaLive:{updated:old},links:[{game:'A @ B',at:old}]},slate,now).map(x=>x.key),['nba-live','bet-links']);
  assert.deepEqual(liveWorkerProblems({nbaLive:{updated:old}},[{status:'FINAL',iso}],now),[]);
});
test('a card Discord refuses is sent again play by play',async()=>{
  const posts=[], send=sender({DISCORD_WEBHOOK_URL:'https://d'},async(u,i)=>{const b=JSON.parse(i.body);posts.push(b);const bad=b.embeds[0].fields.some(f=>f.name==='bad');return new Response(null,{status:bad?400:204});});
  const log=console.log;console.log=()=>{};
  try{assert.equal(await send({text:'t',content:'c',embeds:[{title:'x',fields:[{name:'good',value:'1'},{name:'bad',value:'2'}]}]}),true);assert.equal(posts.length,3);assert.equal(posts[1].embeds[0].fields.length,1);
    assert.equal(await send({text:'t',content:'c',embeds:[{title:'x',fields:[{name:'bad',value:'2'}]}]}),false);}finally{console.log=log;}
});
