import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MISSING,BEST,readTeam,withMissing,bestEstimate,headline,playerKey,logOuts,gradeOuts,bowlRecord,withFbs} from '../site/fbs-bowls.mjs';
import {listedPlayers,readOuts} from '../scripts/fbs-outs.mjs';
import {withV2} from '../scripts/fbs-playoff.mjs';
import {outsText} from '../site/fbs-ensemble.mjs';

const now=Date.parse('2026-12-29T12:00:00Z'),start='2026-12-29T22:30:00Z';
const players={qb:{id:'1',name:'Quin Starter',value:4},skill:[{id:'2',name:'Ray Runner Jr.',share:.3},{id:'3',name:'Wes Wideout',share:.2}],
  roster:[['1','Quin Starter'],['2','Ray Runner Jr.'],['3','Wes Wideout'],['4','Ben Backup']]};
const books=(n,name,id,key='player_anytime_td',seen='2026-12-29T11:50:00Z')=>Array.from({length:n},(_,i)=>({key:'b'+i,markets:[{key,outcomes:[{name:'Over',description:name,point:.5,player_id:id&&'espn:'+id,last_seen_at:seen}]}]}));

test('the bowl numbers are the ones the research fitted',()=>{
  const r=JSON.parse(readFileSync(new URL('../research/fbs-bowls/results.json',import.meta.url)));
  assert.deepEqual(MISSING,r.B1.bowls.coef);assert.deepEqual(BEST.margin,r.B3.all.coef);assert.deepEqual(BEST.total,r.B4.blend.coef);assert.equal(BEST.sd,r.B5.sd_blend);
});
test('a regular that few books list is out, and a team with few props is not read',()=>{
  const event={bookmakers:[...books(10,'Wes Wideout','3'),...books(3,'Ray Runner',null),...books(1,'Quin Starter','1'),...books(9,'Ben Backup','4','player_pass_yds'),...books(9,'Quin Starter','1','player_pass_yds','2026-12-28T11:00:00Z')]};
  const {listed,passers}=listedPlayers(event,now),t=readTeam(players,listed,passers);
  assert.equal(t.top,10);assert.deepEqual(t.out.map(p=>p.name),['Quin Starter']);assert.equal(t.starter,'Ben Backup');
  assert.equal(readTeam(players,listedPlayers({bookmakers:books(5,'Wes Wideout','3')},now).listed).read,false);
  assert.equal(playerKey('Ray Runner Jr. (CLEM)'),playerKey('Ray Runner'));
  assert.match(outsText({a:t,h:null},'AAA','HHH'),/AAA<\/strong> QB Quin Starter\. Books list Ben Backup at QB/);
});
test('a missing quarterback moves the margin, and nobody missing changes nothing',()=>{
  const f={margin:-3,total:50,wpH:.43},home={out:[{qb:true,value:4}]};
  assert.equal(withMissing(f,null,home).margin,-11.2);assert.equal(withMissing(f,home,null).margin,5.2);assert.equal(withMissing(f,{out:[]},{out:[]}),null);
  const best=bestEstimate(f,{spread:7,total:44});
  assert.equal(best.margin,-6.9);assert.ok(best.wpH<.34&&best.wpH>.32);assert.equal(bestEstimate(f,null),null);
  assert.equal(headline({forecast:f,adjusted:null,best}),best);
});
test('a started game and a thinner board keep the last good reading',()=>{
  const g={id:'9',homeId:'10',awayId:'20',start},read={read:true,top:12,out:[{id:'1',name:'Quin Starter',qb:true,value:4}]};
  const prior={9:{start,at:'x',a:read,h:null}},event={home_team_id:'espn.ncaaf:10',away_team_id:'espn.ncaaf:20',commence_time:start,bookmakers:books(2,'Wes Wideout','3')};
  assert.equal(readOuts([event],[g],{20:players},prior,now)[9].a,read);
  assert.equal(readOuts([event],[g],{20:players},prior,Date.parse(start)+1)[9].at,'x');
});
test('the calls are logged until kickoff and graded on who played',()=>{
  const g={id:'9',start,a:{abbr:'A'},h:{abbr:'H'},forecast:{margin:3},adjusted:{margin:-5},outs:{a:null,h:{out:[{id:'1',name:'Q',qb:true},{id:'2',name:'R'}]}}};
  const log=logOuts(logOuts(null,[g],now),[{...g,adjusted:{margin:9}}],Date.parse(start)+1);
  assert.equal(log.entries.length,1);assert.equal(log.entries[0].adjusted,-5);
  assert.deepEqual(gradeOuts(log,[{id:'9',hs:10,as:20}],{9:['2']}),{games:1,modelMiss:13,adjustedMiss:5,flagged:2,sat:1});
  assert.deepEqual(bowlRecord({entries:[{id:'9',margin:3}]},[{id:'9',type:'POST',hs:10,as:20,spread:4}]),{n:1,miss:13,line:6,right:0,favorite:1,favorites:1});
});
test('the other FBS pages and the bracket carry the same forecast, also when home and away are swapped',()=>{
  const feed={games:[{id:'9',a:{id:'20'},h:{id:'10'},forecast:{margin:3,wpH:.57,total:50},best:{margin:-4,wpH:.4,total:48}}]};
  const g=withFbs({games:[{id:'9',status:'scheduled',home:{id:'20'},away:{id:'10'},forecast:{pHome:.5}}]},feed).games[0].forecast;
  assert.equal(g.pHome,.6);assert.equal(g.homePts,26);assert.equal(g.model.margin,-3);
  const p=withV2(()=>({pHome:.5}),{pairs:{'20|30':10}},feed);
  assert.equal(p({id:'9',away:{id:'20'},home:{id:'10'},neutral:true}).pHome,.4);
  assert.equal(p({id:'x',away:{id:'30'},home:{id:'20'},neutral:true}).margin,-10);
  assert.equal(p({id:'x',away:{id:'1'},home:{id:'2'},neutral:true}).pHome,.5);
});
