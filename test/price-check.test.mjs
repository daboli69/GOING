import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {boardLines,newRows,priceSender} from '../scripts/price-record.mjs';
import {changes,check,requestHosts,rowFaults,rowKind} from '../scripts/price-check.mjs';
import {fairOver} from '../scripts/plus-ev.mjs';
import {liveKey} from '../scripts/live-key.mjs';
import {handle} from '../workers/live-prices/index.mjs';

// The eight ways a price could go wrong, each run through the real collector, the real Worker code and the real recorder.
const now=Date.parse('2026-12-31T22:00:00Z'), T=now/1000, start='2027-01-01T00:30:00Z', iso=t=>new Date(t).toISOString();
const market=(over,under,line=20.5,seen=now-30000,player='A Player')=>({key:'player_points',last_update:iso(seen),outcomes:[['Over',over],['Under',under]].map(([name,price])=>({name,description:player,point:line,price,last_seen_at:iso(seen)}))});
const event=(books,o={})=>({id:1,commence_time:start,home_team:'San Antonio Spurs',away_team:'New York Knicks',bookmakers:Object.entries(books).map(([key,m])=>({key,markets:[m].flat()})),...o});
const board=async(events,t=now)=>{const files={}, env={WRITE_KEY:liveKey('t'),BOARD:{idFromName:n=>n,get:n=>({read:async w=>files[n+w]??null,write:async(b,w)=>{files[n+w]=b;}})}};
  await priceSender({token:'t',post:(u,i)=>handle(new Request(u,{...i,redirect:'follow'}),env),log:m=>{throw new Error(m);}})('nba',events,[],fairOver,t);return {nba:JSON.parse(files['evev-nba-prices'])};};
const pick=(o={},t=now)=>({k:'nba|2026-12-31|g|1|Points|Over',sport:'nba',kind:'prop',game:'g',a:'NY',h:'SA',start,player:'A Player',market:'Points',side:'Over',line:20.5,odds:'-105',provider:'Kalshi',tools:{},at:iso(t),first:{odds:'-105',line:20.5,at:iso(t)},...o});
// One refresh: what the recorder adds to `saved`, given the picks known before it.
const refresh=(saved,p,files,t=now,known=[])=>[...saved,...newRows({picks:[p].flat(),at:iso(t),known:new Set(known),have:new Set(saved.map(r=>r.key)),files,fairOver})];
const later=now+15*60000;

test('1, 3, 4: a missing price stays missing, and no later quote or odds change touches the first row',async()=>{
  const one=refresh([],pick(),await board([event({draftkings:market(-110,-110)})]));
  assert.deepEqual([one[0].draftkings,one[0].fanatics,one[0].original],[[-110,T-30],null,true]);
  // Fifteen minutes on, Fanatics has a price and DraftKings moved.
  const files=await board([event({draftkings:market(150,-190,20.5,later-30000),fanatics:market(120,-150,20.5,later-30000)})],later);
  assert.deepEqual(refresh(one,pick({at:iso(later)}),files,later),one);
  // A pick whose own refresh failed to save it is left out, not given the later price.
  assert.deepEqual(refresh([],pick({at:iso(later)}),files,later,['nba|2026-12-31|g|1|Points|Over|20.5']),[]);
});
test('2, 6: only the exact line counts, and a pick that moves is marked as a later line',async()=>{
  const files=await board([event({draftkings:[market(-110,-110,20.5),market(190,-240,24.5)],fanatics:market(-120,-105,21.5)})]), [r]=refresh([],pick(),files);
  assert.deepEqual([r.draftkings[0],r.fanatics],[-110,null],'Fanatics moved to 21.5');
  const moved=pick({at:iso(later),line:24.5,odds:'+180'}), rows=refresh([r],moved,await board([event({draftkings:market(200,-250,24.5,later-30000)})],later),later,[r.key]);
  assert.equal(rows.length,2);assert.deepEqual(rows[0],r);assert.deepEqual([rows[1].original,rows[1].draftkings[0]],[false,200]);
  assert.deepEqual(rows.map(x=>rowKind(x,moved)),['original','later']);
});
test('5: a price the feed stopped updating is marked, and an old board is not used at all',async()=>{
  const files=await board([event({draftkings:market(-110,-110,20.5,now-11*60000),fanatics:market(110,-140)})]), [r]=refresh([],pick(),files);
  assert.deepEqual([r.stale,r.draftkings[1],r.fanatics[0]],[['draftkings'],T-660,110]);assert.deepEqual(rowFaults(r,pick()),[]);
  assert.deepEqual(rowFaults({...r,stale:undefined},pick()),['old price without a mark']);
  const [x]=refresh([],pick({at:iso(now+16*60000)}),files,now+16*60000);assert.deepEqual([x.board,x.draftkings,x.fanatics],[null,null,null]);
});
test('7: running twice adds nothing, and a run that stopped before saving leaves nothing behind',async()=>{
  const files=await board([event({draftkings:market(-110,-110)})]), once=refresh([],pick(),files);
  assert.deepEqual(refresh(once,pick(),files),once);
  // Nothing was saved, neither the pick nor its price: the next run makes the pick and prices it at its own time.
  const t=later, [r]=refresh([],pick({},t),await board([event({draftkings:market(-125,105,20.5,t-30000)})],t),t);
  assert.deepEqual([r.at,r.original,r.draftkings],[t/1000,true,[-125,t/1000-30]]);
});
test('8: nothing is kept once the game started, by either schedule',async()=>{
  const files=await board([event({draftkings:market(-110,-110)})]);
  assert.deepEqual(refresh([],pick({start:iso(now)}),files),[]);
  assert.equal(refresh([],pick(),await board([event({draftkings:market(-110,-110)},{commence_time:iso(now-60000)})]))[0].draftkings,null,'the provider has it started');
});
test('a nickname in one feed is matched here without touching the shared names',async()=>{
  for(const [theirs,ours] of [['Carlton Carrington','Bub Carrington'],['Cameron Thomas','Cam Thomas']]){
    const [r]=refresh([],pick({player:ours}),await board([event({draftkings:market(-110,-110,20.5,now-30000,theirs)})]));assert.equal(r.draftkings?.[0],-110,ours);}
  const two=market(-110,-110,20.5,now-30000,'Cameron Thomas');two.outcomes.push(...market(150,-190,20.5,now-30000,'Cam Thomas').outcomes);two.outcomes.forEach((o,i)=>{o.player_id=i<2?'x':'y';});
  assert.equal(boardLines('nba',[event({draftkings:two})],now).size,0,'two people');
});
test('the check finds duplicates, invalid rows, changed rows and missing closes',async()=>{
  const p=pick(), [r]=refresh([],p,await board([event({draftkings:market(-110,-110)})])), bet={ref:'goingev-1',sport:'nba',at:iso(now),tip:start,prices:{open:{at:T},start:secs(start),check:T,last:{}}};
  function secs(t){return Date.parse(t)/1000;}
  const good=check({rows:[r],picks:[p],ev:[bet],index:{updated:iso(now)},now:secs(start)*1000+2*36e5});
  assert.deepEqual([good.duplicates,good.faults,good.picks.withoutRow,good.coverage.all.draftkings,good.coverage.all.fanatics],[0,{},0,100,0]);
  assert.equal(good.strongBets.closing.fanatics['not saved yet'],1);assert.equal(good.strongBets.waitingHours,2);
  const bad=check({rows:[r,r,{...r,key:'x|1',draftkings:[-110,T+5]},{...r,key:'y|1',at:secs(start)}],picks:[p,pick({k:'z'})],now});
  assert.equal(bad.duplicates,1);assert.ok(bad.faults['price seen after the pick']);assert.ok(bad.faults['made after the start']);assert.equal(bad.picks.withoutRow,1);
  assert.deepEqual(rowFaults(r,pick({first:{...p.first,odds:'-120'}})),['pick odds differ']);
  assert.deepEqual(changes([r,{...r,key:'gone'}],[{...r,odds:1}]),{compared:2,changed:1,lost:1});
});
test('collecting the prices never contacts the odds provider',async()=>{assert.deepEqual(Object.keys(await requestHosts()),['live.goingplaybook.com']);});
test('closing prices are saved when the provider’s daily limit stops the bet results',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'alert-record-')), t=Math.floor(Date.now()/1000), tip=iso((t-600)*1000), q=[-110,t-700,t-640];
  try{
    await mkdir(join(dir,'tracker'));
    const old={ref:'goingev-0',at:iso(now),tip:'2026-12-30T00:00:00Z',sport:'nba',status:'settled',result:'won',profit:1}, file=join(dir,'tracker','ev-record.json');
    await writeFile(file,JSON.stringify([old]));await writeFile(join(dir,'tracker','alert-record.json'),'[{"ref":"a"}]');
    const stub=join(dir,'stub.mjs'), bet={ref:'goingev-1',at:iso((t-7200)*1000),tip,game:'NYK@SAS'}, top={at:iso(now),now:['goingev-1'],log:[{ref:'goingev-1',at:iso(now),american:-110}]}, topFile=join(dir,'tracker','top-picks.json');
    await writeFile(stub,`globalThis.fetch=async u=>{u=String(u);if(u.includes('prop-line'))return new Response('',{status:403});
      return new Response(u.endsWith('/nba/prices')?${JSON.stringify(JSON.stringify({at:t-640,lines:[],bets:{'goingev-1':{start:t-600,check:t-640,last:{draftkings:q}}}}))}:u.endsWith('/nba')?${JSON.stringify(JSON.stringify({tracked:[bet],top}))}:'{}');};`);
    const run=()=>promisify(execFile)(process.execPath,['--import',stub,'scripts/alert-record.mjs'],{env:{...process.env,GOING_DATA:dir,PROPLINE_API_KEY:'x',CLOUDFLARE_API_TOKEN:'t',PROPLINE_SHARED:'',EV_URL:''}});
    await assert.rejects(run,/HTTP 403/);
    const saved=JSON.parse(await readFile(file,'utf8'));
    assert.equal(saved.find(r=>r.ref==='goingev-1').prices.closing.draftkings,'verified');assert.deepEqual(saved.find(r=>r.ref==='goingev-0'),old);
    assert.equal(await readFile(join(dir,'tracker','alert-record.json'),'utf8'),'[{"ref":"a"}]','the alerts wait for the provider');
    assert.deepEqual(JSON.parse(await readFile(topFile,'utf8')),top.log);
    await writeFile(topFile,'[{"ref":');await assert.rejects(run,/HTTP 403/);assert.equal(await readFile(topFile,'utf8'),'[{"ref":','a damaged log stays, and the rest goes on');
    // A damaged record is never replaced by a shorter one.
    await writeFile(file,'[{"ref":');await assert.rejects(run);assert.equal(await readFile(file,'utf8'),'[{"ref":');
  }finally{await rm(dir,{recursive:true,force:true});}
});
