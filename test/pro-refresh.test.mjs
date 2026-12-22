import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveCache,mergeNbaSlate,newerModel,nflDeadlineChanged,quoteAgeChanged} from '../site/pro-refresh.mjs';
import {modelAction,modelStep,setModelFeed,modelPage} from '../site/models.mjs';
import {current as S,dateKey} from '../site/ui.mjs';

test('a failed archive read can recover and simultaneous callers share a valid load',async()=>{
  let now=0, calls=0;
  const load=archiveCache({now:()=>now,ttl:10});
  const data={players:{},games:[1]};
  const read=async()=>++calls===1?null:data;
  await assert.rejects(load('nba',read),/Archive unavailable/);
  const [a,b]=await Promise.all([load('nba',read),load('nba',read)]);
  assert.equal(a,data);
  assert.equal(a,b);
  assert.equal(calls,2);
  now=11;
  assert.equal(await load('nba',async()=>{throw Error('offline');}),data);
  now+=60001;
  assert.equal(await load('nba',async()=>({games:[2]})).then(x=>x.games[0]),2);
});

test('open ensemble pages check a small digest and hold known models through a staggered publish',async()=>{
  const prior={generated_at:'2026-11-16T09:40:00Z',days:{}};
  const current={generated_at:'2026-11-16T09:50:00Z',days:{}};
  const now=Date.parse('2026-11-16T10:00Z');
  const calls=[];
  let summary=prior,feed=prior;
  const read=async file=>{calls.push(file);return file.endsWith('summary.json')?{nba:summary}:feed;};
  assert.equal(await newerModel('nba',prior,read,now),null);
  assert.deepEqual(calls,['models/summary.json']);
  summary=current;
  assert.equal(await newerModel('nba',prior,read,now),null,'summary reached the browser first');
  feed={...current,days:null};
  assert.equal(await newerModel('nba',prior,read,now),null,'broken model is ignored');
  feed=current;
  assert.equal(await newerModel('nba',prior,read,now),current);
});

test('a refreshed model keeps the selected week and game in view',()=>{
  S.mweek=202610;
  const games=['one','two'].map((game_id,i)=>({game_id,season:2026,week:10,away_team:'BAL',home_team:'BUF',
    kickoff_utc:`2026-11-16T1${i}:00Z`,status:i?'scheduled':'final'}));
  setModelFeed('nfl',{generated_at:'2026-11-16T09:50Z',games},'one');
  assert.equal(S.mweek,202610);
  assert.equal(S.game.id,'one');
  assert.equal(S.games.length,2);
});

test('NBA slate refreshes merge odds and new games while retaining newer live scores',()=>{
  const cached={id:'123',a:'BOS',h:'NYK',iso:'2026-11-16T23:00Z',status:'LIVE',sa:55,sh:57,odds:{total:215}};
  const previous=[cached];
  const newer=[{...cached,status:'FUT',sa:null,sh:null,odds:{total:219}},
    {id:'456',a:'TOR',h:'DET',iso:'2026-11-17T01:00Z',status:'FUT'}];
  const slate=mergeNbaSlate(previous,newer);
  assert.equal(slate.length,2);
  assert.deepEqual(slate[0],{...cached,odds:{total:219}});
  assert.equal(mergeNbaSlate(slate,newer),slate);
  assert.equal(mergeNbaSlate(slate,{events:[]}),slate);
  assert.equal(mergeNbaSlate(previous,[{...cached,status:'FINAL',sa:110,sh:115}])[0].status,'FINAL');
});

test('parlay lines are flagged and expire even while the published snapshots stay unchanged',()=>{
  const seen=Date.parse('2026-11-16T08:00Z'), quotes=[{capturedAt:new Date(seen).toISOString()}];
  assert.equal(quoteAgeChanged(quotes,seen+89*60000,seen+91*60000),true);
  assert.equal(quoteAgeChanged(quotes,seen+119*60000,seen+121*60000),true);
  assert.equal(quoteAgeChanged(quotes,seen+121*60000,seen+122*60000),false);
});

test('NFL drafts refresh at the inactives window for the scheduled Eastern kickoff',()=>{
  const games=[{date:'2026-11-16',time:'20:15'}];
  const before=Date.parse('2026-11-16T23:44:30Z'),after=Date.parse('2026-11-16T23:45:30Z');
  assert.equal(nflDeadlineChanged([],games,before,after),true);
  assert.equal(nflDeadlineChanged([],games,after,after+60000),false);
});

test('a forecast page never moves the day or week the other pages use',()=>{
  const saved={...S};
  try{
    Object.assign(S,{day:'2026-12-21',week:16,mday:null,mweek:null,route:{sport:'nba'}});
    const game={gid:1,away:'LAL',home:'MIN',tipoff_utc:'2026-12-17T02:30:00Z',completed:true,away_score:121,home_score:118};
    setModelFeed('nba',{generated_at:'2026-12-18T01:20Z',days:{'2026-12-16':[game],'2026-12-17':[{...game,gid:2}]},games:{}});
    assert.equal(S.mday,'2026-12-17');
    assert.equal(modelStep(-1),true);
    assert.equal(modelAction('field','mday:2026-12-17'),true);
    assert.equal(S.games[0].date,'2026-12-17');
    assert.equal(S.day,'2026-12-21','All Props and the other NBA pages keep their day');
    S.route={sport:'nfl'};
    const nfl=(week,id)=>({game_id:id,season:2026,week,status:'final',away_team:'KC',home_team:'NE',kickoff_utc:'2026-12-1'+(week-14)+'T18:00Z'});
    setModelFeed('nfl',{generated_at:'2026-12-18T01:20Z',games:[nfl(15,'a'),nfl(14,'b')]});
    assert.equal(S.mweek,202615);
    assert.equal(modelStep(-1),true);
    assert.equal(S.week,16,'Best Plays and the other NFL pages keep their week');
  }finally{for(const k of Object.keys(S))delete S[k];Object.assign(S,saved);}
});

test('the forecast pages say when today or the next NFL week has no forecast',()=>{
  const saved={...S};
  try{
    const day=dateKey(),hour=n=>new Date(Date.now()+n*3600000).toISOString();
    const row=(gid,extra={})=>({gid,away:'TOR',home:'WSH',tipoff_utc:hour(1),p_home:.4,...extra});
    const slate=[{id:'1',a:'TOR',h:'WSH',iso:hour(1),status:'FUT'},{id:'2',a:'DAL',h:'GS',iso:hour(2),status:'FUT'}];
    const nba=(days,schedule=slate,on=day)=>{
      Object.assign(S,{route:{sport:'nba'},mday:null,forecastSchedule:schedule,forecastDay:on});
      setModelFeed('nba',{generated_at:hour(-1),days,games:{},meta:{}});return modelPage();
    };
    const old={'2026-12-17':[row('9')]};
    assert.match(nba(old),/There is no forecast yet for today’s 2 games\.<\/strong> This page shows Thursday, December 17\./);
    assert.match(nba(old),/newest forecasts: Thu, Dec 17/);
    S.day='2026-12-21';S.week=16;
    assert.match(nba(old),/period-label">Thu, Dec 17</,'the switcher names the day of the games it lists');
    assert.match(nba({[day]:[row('1')]}),/1 of today’s 2 games has no forecast yet\./);
    assert.match(nba({[day]:[row('1'),row('2',{p_home:null})]}),/1 of today’s 2 games has no forecast yet\./,'a listed game without a chance is still missing');
    assert.match(nba(old,slate.map(g=>({...g,status:'FINAL'}))),/No forecast was published for today’s 2 games\./);
    for(const [why,html] of [['covered',nba({[day]:[row('1'),row('2')]})],['no games',nba(old,[])],['schedule unreadable',nba(old,null)],["another day's schedule",nba(old,slate,'2026-01-01')]])
      assert.doesNotMatch(html,/class="callout"/,why);

    const et=n=>{const [d,t]=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'short'}).format(Date.now()+n*86400000).split(' ');return {date:d,time:t};};
    const game=(week,n,played)=>({id:`2026_${week}_KC_NE_${n}`,week,a:'KC',h:'NE',...et(n),sa:played?20:null,sh:played?17:null});
    const fc=(week,n)=>({game_id:`2026_${week}_KC_NE_${n}`,season:2026,week,status:'scheduled',away_team:'KC',home_team:'NE',kickoff_utc:hour(n*24),forecast:{champion:{p_home:.6}}});
    const schedule=[game(15,-1,true),game(16,2),game(16,3),game(17,9)];
    const nfl=games=>{Object.assign(S,{route:{sport:'nfl'},mweek:null,forecastSchedule:schedule});setModelFeed('nfl',{generated_at:hour(-1),games});return modelPage();};
    assert.match(nfl([fc(15,-1)]),/Week 16 forecasts are not out yet\.<\/strong> The next game kicks off [^<]+ ET\. This page shows Week 15\./);
    assert.match(nfl([fc(15,-1)]),/period-label">Week 15</);
    assert.match(nfl([fc(16,2)]),/1 of 2 upcoming Week 16 games has no forecast yet\./);
    assert.doesNotMatch(nfl([fc(16,2),fc(16,3)]),/class="callout"/,'Week 17 is not due yet');
  }finally{for(const k of Object.keys(S))delete S[k];Object.assign(S,saved);}
});
