import test from 'node:test';
import assert from 'node:assert/strict';
import {nbaName} from '../site/nba-names.mjs';
import {normName} from '../site/quote-core.mjs';
import {marketName} from '../scripts/market-data.mjs';
import {kalshiOver} from '../site/market-chance.mjs';
import {absentSource,voidAbsentPlayer} from '../scripts/nba-inactive-backfill.mjs';
import {makeTickets,nextNight,gradeLog} from '../scripts/auto-tickets.mjs';
import {nbaLegEstimate,nbaEstimateSource} from '../site/nba-parlay-engine.mjs';

test('NBA nicknames and suffixes match across feeds',()=>{
  for(const same of [nbaName,normName,marketName]){
    assert.equal(same('Alexandre Sarr'),same('Alex Sarr'));
    assert.equal(same("Nah'Shon Hyland"),same('Bones Hyland'));
    assert.equal(same('Nicolas Claxton'),same('Nic Claxton'));
    assert.equal(same('Airious Bailey'),same('Ace Bailey'));
    assert.notEqual(same('Olivier Sarr'),same('Alex Sarr'));
  }
  assert.equal(nbaName('Craig Porter Jr.'),nbaName('Craig Porter'));
  assert.equal(nbaName('Isaiah Stewart II'),nbaName('Isaiah Stewart'));
  assert.equal(nbaName('Ivica Zubac'),'ivicazubac');
  assert.notEqual(nbaName('Lauri Markkanen'),'laurimarkkan');
});

test('Kalshi’s fair chance needs a tight two-sided quote at the same line',()=>{
  const q=(over,under,line=5.5,provider='Kalshi')=>[{provider,line,over,under}];
  assert.ok(Math.abs(kalshiOver(q(-150,145),5.5)-.6/(.6+100/245))<1e-9);
  assert.equal(kalshiOver(q(-150,145),6.5),null);
  assert.equal(kalshiOver(q(-150,110),5.5),null,'too wide');
  assert.equal(kalshiOver(q(-150,null),5.5),null);
  assert.equal(kalshiOver(q(-150,145,5.5,'DraftKings'),5.5),null);
  assert.equal(nbaLegEstimate({price:-150,pairedPrice:120,kalshiFair:.55}),.55);
  assert.equal(nbaEstimateSource({price:-150,pairedPrice:120,kalshiFair:.55}),'kalshi');
});

test('a DraftKings leg is void a day later when the player is not in the complete box score',()=>{
  const now=Date.parse('2026-12-27T12:00:00Z'), players=new Map(Array.from({length:20},(_,i)=>[String(i),{}]));
  const leg={provider:'DraftKings',player:'99',team:'BOS',tip:'2026-12-26T00:00:00Z'}, box={a:'BOS',h:'NY',players};
  assert.equal(voidAbsentPlayer(leg,box,now).resultSource,absentSource);
  for(const [l,b,at] of [[{...leg,player:'3'},box,now],[{...leg,provider:'Kalshi'},box,now],[{...leg,team:'LAL'},box,now],[leg,undefined,now],
    [leg,{...box,players:new Map([...players].slice(0,10))},now],[leg,box,Date.parse('2026-12-26T06:00:00Z')],[{...leg,result:'won'},box,now]])
    assert.notEqual(voidAbsentPlayer(l,b,at).resultSource,absentSource);
});

const quote=(player,matchup,tip,american=-120)=>({status:'ok',sport:'NBA',book:'Fanatics',player,matchup,tip,market:'Points',line:9.5,side:'Over',american,
  fair:.52,gap:0,flags:[],check:{verdict:'Supports'}});
test('auto tickets use each player once per book, and belong to the night their games start',()=>{
  const tip='2026-12-28T00:00:00Z', games=['A@B','C@D','E@F','G@H','I@J'];
  const quotes=games.flatMap(g=>[1,2,3].map(n=>quote(g+n,g,tip)));
  const tickets=makeTickets(quotes);
  assert.ok(tickets.length>=2);
  const used=tickets.flatMap(t=>t.legs.map(l=>l.player));
  assert.equal(new Set(used).size,used.length);
  const mixed=nextNight([...quotes,quote('late','K@L','2026-12-29T01:00:00Z')],'2026-12-27T20:00:00Z');
  assert.equal(mixed.date,'2026-12-27');assert.equal(mixed.quotes.length,quotes.length);
  assert.equal(nextNight([quote('x','K@L','2026-12-29T01:00:00Z')],'2026-12-28T05:30:00Z').date,'2026-12-28');
  const log=[{date:'2026-12-24',night:'2026-12-25',legs:[{key:'k',american:-110}]}];
  assert.equal(gradeLog(log,new Map([['2026-12-25|k',true]]))[0].status,'won');
});
