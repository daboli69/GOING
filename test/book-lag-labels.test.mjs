import test from 'node:test';
import assert from 'node:assert/strict';
import {labelPicks} from '../scripts/book-lag-labels.mjs';
import {checksOf,grade,said} from '../scripts/book-lag-alerts.mjs';
import {nbaSeason,nflSeason} from '../scripts/alert-checks.mjs';
import {todayBox} from '../site/book-lag-page.mjs';

const tip='2026-12-29T00:30:00Z', now=Date.parse('2026-12-28T20:00:00Z'), after=Date.parse(tip)+36e5;
const twenty=v=>Array(20).fill(v), rank={opp:'NO',position:'C',rank:28,of:30};
const published={nba:{'a player|Points|10.5|Over':{season:[14,20],recent:.8,recentN:10,...rank}},nbaMatchups:{'a player|Points':rank},nbaSeason:{'a player|Points':[...twenty(20)]}};
const checks={nba:checksOf(published,'nba')};
const pick=(x={})=>({name:'A Player',stat:'Points',side:'Over',line:10.5,american:'-110',tip,...x});
const label=(x,o={})=>{const f=pick(x), next=labelPicks([{sport:'nba',pick:f}],{checks,now,...o});return [f.label,next];};

test('a pick gets the label Discord would give it, and a Discord label always wins',()=>{
  assert.equal(label()[0],'perfect');
  assert.equal(label({},{hurt:()=>true})[0],'good','a questionable player is never a Perfect Match');
  assert.equal(label({side:'Under',line:19.5})[0],'conflict','a line the tracker did not follow is counted from the games');
  assert.equal(label({label:'mixed'})[0],'mixed');
  assert.equal(label({name:'Nobody Known'})[0],'none');
  assert.equal(label({stat:'Double-double',line:.5})[0],'more');
});
test('labels still work when the published data also covers tomorrow’s games',()=>{
  const both={...published,day:'2026-12-28',updated:new Date(now).toISOString(),nbaNext:{day:'2026-12-29',ranks:{},who:{}}};
  const made=checksOf(both,'nba');assert.ok(made.has('nba:next'));
  assert.equal(label({},{checks:{nba:made}})[0],'perfect');
});
test('once the game starts a pick keeps the label it had before it',()=>{
  const [,saved]=label();
  assert.equal(label({},{now:after,saved,checks:{}})[0],'perfect');
  const against={nba:checksOf({nbaMatchups:{'a player|Points':{...rank,rank:2}},nbaSeason:{'a player|Points':twenty(1)}},'nba')};
  assert.equal(label({},{now:after,saved,checks:against})[0],'perfect');
  assert.equal(label({},{now:after,checks})[0],'perfect','flagged just before tip, first build after it');
  assert.equal(label({},{now:after+2*36e5,checks})[0],'none');
  assert.deepEqual(labelPicks([],{checks,saved,now:now+6*864e5}),{},'old labels are dropped');
});
test('season games: too few games give no record, only the opponent rank',()=>{
  const q={sport:'NFL',player:'A Back',market:'Rushing yards',side:'Over',line:100.5,american:900}, by=n=>checksOf({nflMatchups:{'a back|Rushing yards':rank},nflSeason:{'a back|Rushing yards':[120,...Array(n-1).fill(40)]}},'nfl');
  assert.deepEqual(said(q,by(7)),rank);assert.equal(grade(q,said(q,by(7))),'none');
  assert.deepEqual(said(q,by(10)),{...rank,season:[1,10],recent:1/8,recentN:8});
});
test('game values come from the archives, newest first, and namesakes are left out',()=>{
  const row=(d,p)=>['g',d,'A','B','home',30,p,1,2,3];
  const nba={players:{1:['A Player'],2:['Two Same'],3:['Two Same']},pg:{1:[row('2026-12-01',5),row('2026-12-03',9)],2:[row('2026-12-01',5)],3:[]}};
  assert.deepEqual(nbaSeason(nba,['a player','two same','nobody']),{'a player|Points':[9,5],'a player|Threes':[1,1],'a player|Assists':[2,2],'a player|Rebounds':[3,3]});
  const run=y=>{const p=Array(29).fill(null);p[0]='NYG';p[1]='run';p[2]=y;p[3]=50;p[12]='x';p[24]=1;return p;};
  const nfl=nflSeason({players:{x:['A Back']},events:{'2026_01_NYG_DET':[run(4),run(3)],'2026_02_NYG_DET':[run(50)],'2025_01_NYG_DET':[run(99)],'2026_03_NYG_DET':[]}},['a back'],2026);
  assert.deepEqual(nfl['a back|Rushing yards'],[50,7]);assert.deepEqual(nfl['a back|Receptions'],[0,0]);assert.equal(nfl['a back|Passing TDs'],undefined);
});
test('every row of the list shows a label',()=>{
  const html=todayBox({today:[pick({id:1,label:'good',price:.5,gap:.05,flaggedAt:'2026-12-28T19:00:00Z'})],alerts:[pick({name:'B Player',sent:true})]});
  assert.match(html,/Good Match/i);assert.match(html,/No season data/i);assert.doesNotMatch(html,/>Sent</);
});
