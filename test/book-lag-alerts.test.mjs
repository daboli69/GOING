import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {board,openPlays,newPlays,remember,messages,active,sender,watch,kalshiLines,playKey,RULES} from '../scripts/book-lag-alerts.mjs';

const now=Date.parse('2026-12-23T22:00:00Z'), minute=60000;
const q=(o={})=>({status:'ok',player:'A Player',market:'Points',line:19.5,side:'Over',book:'Fanatics',american:105,fair:.56,gap:.045,tip:'2026-12-24T00:30:00Z',flags:[],...o});

test('a play passes the gates, is 2 to 10 points below Kalshi and tips in an hour or more',()=>{
  assert.equal(openPlays([q()],now).length,1);
  for(const bad of [{status:'dropped'},{gap:.015},{gap:.12},{tip:'2026-12-23T22:50:00Z'},{tip:null}])assert.equal(openPlays([q(bad)],now).length,0,JSON.stringify(bad));
  assert.deepEqual(openPlays([q({gap:.03}),q({gap:.06,player:'B'})],now).map(x=>x.gap),[.06,.03]);
  assert.equal(RULES.minLeadMin,60,'the lead time Book Lag was tested with');
});
test('a play is announced once, stays quiet while open, and is announced again after 45 minutes away',()=>{
  const open=[q()];let state={};
  assert.equal(newPlays(open,state,now).length,1);
  state=remember(state,open,open,now);
  for(let t=2;t<=120;t+=2){assert.equal(newPlays(open,state,now+t*minute).length,0);state=remember(state,open,[],now+t*minute);}
  assert.equal(newPlays(open,state,now+(120+44)*minute).length,0);
  assert.equal(newPlays(open,state,now+(120+45)*minute).length,1);
  assert.deepEqual(remember(state,[],[],now+4*864e5),{},'old plays are forgotten');
});
test('the message carries price, fair chance, gap, season data and a questionable tag',()=>{
  const [m]=messages([q({flags:['questionable']})],new Map([[playKey(q()),'Supports']]));
  for(const part of [/Fanatics \+105/,/A Player Over 19.5 pts/,/Kalshi fair 56%/,/4.5 pts/,/Supports/,/questionable/,/Check the line and price/])assert.match(m.text,part);
});
test('a busy pass is split under the Discord limit without losing a play',()=>{
  const plays=Array.from({length:40},(_,i)=>q({player:'Quite A Long Player Name '+i})), out=messages(plays);
  assert.ok(out.length>1&&out.every(m=>m.text.length<=2000));
  assert.deepEqual(out.flatMap(m=>m.plays),plays);
  for(const m of out)for(const p of m.plays)assert.ok(m.text.includes(p.player+' Over'));
});
test('it watches from 9 AM Eastern until an hour before the last tip',()=>{
  const games=[{iso:'2026-12-24T00:30:00Z'}];
  assert.equal(active(games,now),true);
  assert.equal(active(games,Date.parse('2026-12-23T13:30:00Z')),false);
  assert.equal(active(games,Date.parse('2026-12-23T23:45:00Z')),false);
  assert.equal(active([],now),false);
});
test('no secret means no sender; a message cannot ping anyone; a rate limit is retried; a refusal is reported',async()=>{
  assert.equal(sender({}),null);
  const calls=[], post=async(url,init)=>{calls.push(init);return calls.length===1?new Response('',{status:429,headers:{'retry-after':'0.01'}}):new Response(null,{status:204});};
  assert.equal(await sender({DISCORD_WEBHOOK_URL:'https://discord.test/hook'},post)('@everyone hi'),true);
  assert.equal(calls.length,2);
  assert.deepEqual(JSON.parse(calls[1].body).allowed_mentions,{parse:[]});
  assert.equal(await sender({DISCORD_WEBHOOK_URL:'https://discord.test/hook'},async()=>new Response('',{status:404}))('x'),false);
});

async function run({quotes,unread=()=>[],sendOk=()=>true,minutes=20}){
  let t=now, saved={}, passes=0;const sent=[];
  await watch({source:{slate:async()=>[{iso:'2026-12-24T00:30:00Z'}],quotes:async()=>{const i=passes++;return {quotes:quotes(i),unread:unread(i)};},verdicts:()=>new Map()},
    send:async text=>{const ok=sendOk(sent.length);sent.push(text);return ok;},load:async()=>saved,save:async s=>{saved=s;},
    minutes,now:()=>t,sleep:async ms=>{t+=ms;},log:()=>{}});
  return {sent,saved,passes};
}
test('the loop checks every two minutes and sends a new play once',async()=>{
  const r=await run({quotes:i=>i<3?[]:[q()]});
  assert.equal(r.passes,10);assert.equal(r.sent.length,1);assert.equal(Object.keys(r.saved).length,1);
});
test('a message that was refused is tried again on the next pass',async()=>{
  const r=await run({quotes:()=>[q()],sendOk:i=>i>0});
  assert.equal(r.sent.length,2);
});
test('five failed passes send one warning, and recovery sends one note',async()=>{
  const r=await run({quotes:i=>{if(i<7)throw new Error('down');return [];}});
  assert.equal(r.sent.length,2);assert.match(r.sent[0],/missing plays/);assert.match(r.sent[1],/working again/);
});
test('the workflow is read-only and the deploy does not send a second copy',async()=>{
  const read=f=>readFile(new URL('../.github/workflows/'+f,import.meta.url),'utf8').then(s=>s.replaceAll('\r\n','\n'));
  const [alerts,deploy]=await Promise.all([read('book-lag-alerts.yml'),read('deploy.yml')]);
  assert.match(alerts,/permissions:\n  contents: read\n\n/);
  assert.match(alerts,/cancel-in-progress: false/);
  assert.doesNotMatch(deploy,/notify-book-lag|book-lag-alerts/);
});
test('Kalshi markets that did not come back are read again, and only those',async()=>{
  const asked=[], read=async(s,g,{only,onAlternates,onFailure})=>{asked.push(only);const bad=asked.length===1?['Assists','Threes']:asked.length===2?['Threes']:[];
    onFailure(bad.map(market=>({market})));onAlternates(only.map(market=>({market})));};
  const r=await kalshiLines([],{read,sleep:async()=>{}});
  assert.deepEqual(asked,[['Points','Rebounds','Assists','Threes'],['Assists','Threes'],['Threes']]);
  assert.deepEqual(r.lines.map(x=>x.market),['Points','Rebounds','Assists','Threes']);assert.deepEqual(r.missing,[]);
});
test('with one stat unreadable the other plays are still sent, then one warning names it',async()=>{
  const r=await run({quotes:()=>[q()],unread:()=>['Threes']});
  assert.equal(r.sent.length,2);assert.match(r.sent[0],/A Player/);assert.match(r.sent[1],/Threes/);
});

test('both vendors survive every page and repeated cursors fail closed',async()=>{
  const read=async(path,p)=>{
    assert.deepEqual(p['vendors[]'],['fanatics','draftkings']);
    return p.cursor==='12'?{data:[2],more:null}:{data:[1],more:12};
  };
  assert.deepEqual(await board(read,3),{data:[1,2],pages:2});
  await assert.rejects(board(async()=>({data:[],more:1}),3),/pagination/);
});
test('a refused or deferred re-alert stays eligible after a 45 minute gap',()=>{
  const plays=[q()], before=remember({},plays,plays,now);
  const later=now+46*minute;
  assert.deepEqual(newPlays(plays,remember(before,plays,[],later),later+2*minute),plays);
});
test('phone success cannot mask Discord rejection',async()=>{
  const send=sender({DISCORD_WEBHOOK_URL:'https://discord.test/hook',NTFY_TOPIC:'test'},async url=>new Response(null,{status:url.includes('discord.test')?403:204}));
  assert.equal(await send('test'),false);
});

test('a runner handoff preserves the warning and recovery state',async()=>{
  let saved={},t=now;const messages=[];
  for(const down of [true,true,false]){
    await watch({source:{slate:async()=>[{iso:'2026-12-24T00:30:00Z'}],quotes:async()=>{if(down)throw Error('down');return {quotes:[],unread:[]};},verdicts:()=>new Map()},
      send:async text=>{messages.push(text);return true;},load:async()=>saved,save:async s=>{saved=s;},minutes:12,now:()=>t,sleep:async ms=>{t+=ms;},log:()=>{}});
  }
  assert.equal(messages.length,2);
  assert.match(messages[1],/working again/);
});
