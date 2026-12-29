import test from 'node:test';
import assert from 'node:assert/strict';
import {compactInjuries,injuryStatus} from '../site/feeds.mjs';
import {syncLines} from '../scripts/nfl-kickoffs.mjs';
import {byDay} from '../scripts/book-lag.mjs';
import {todayBox,bookLagPage} from '../site/book-lag-page.mjs';
import {messages} from '../scripts/book-lag-alerts.mjs';
import {nbaFairChain} from '../site/fair-price.mjs';
import {absenceFactor} from '../site/nba-jackpot-players.mjs';
import {nflResult} from '../site/nfl.mjs';
import {current as S} from '../site/ui.mjs';

const now=Date.parse('2026-12-29T01:00:00Z');   // Monday evening, Eastern
const out=(note,date,fantasy='GTD')=>({status:'Out',date,shortComment:note,details:{fantasyStatus:{abbreviation:fantasy}}});
test('a player ESPN still calls Out from his last game is questionable for the next one',()=>{
  assert.equal(injuryStatus(out('McCollum (calf) is listed as questionable for Tuesday’s game.','2026-12-28T22:17Z'),now),'Questionable');
  assert.equal(injuryStatus(out('Duren (hamstring) has been ruled out for Sunday’s game.','2026-12-27T18:33Z'),now),'Questionable');
  assert.equal(injuryStatus(out('Duren (hamstring) has been ruled out for Monday’s game.','2026-12-27T18:33Z'),now),'Out','that game is today');
  assert.equal(injuryStatus(out('He is out.','2026-12-28T18:33Z'),now),'Out','reported today');
  assert.equal(injuryStatus(out('He is out for the season.','2026-11-01T18:33Z','OUT'),now),'Out');
  assert.equal(injuryStatus(out('He did not practice.','2026-12-24T18:33Z','DOUBTFUL'),now),'Doubtful');
  assert.equal(compactInjuries({injuries:[{displayName:'T',injuries:[{athlete:{displayName:'A'},...out('is probable','2026-12-28T22:00Z')}]}]},now).T[0].status,'Questionable');
});
test('open NFL games get today’s lines from ESPN, with the schedule’s own sign',()=>{
  const games=[{espn:'1',sa:null,spread:14.5,total:46.5,am:700,hm:-1100},{espn:'2',sa:20,spread:3},{espn:'3',sa:null,spread:3}];
  const row=(id,status='FUT')=>({id,iso:'2026-12-30T18:00Z',status,odds:{spread:-16.5,total:43.5,am:'+900',hm:null}});
  assert.equal(syncLines(games,[row('1'),row('2'),row('3','LIVE')],now),3);
  assert.deepEqual(games.map(g=>[g.spread,g.total,g.am,g.hm]),[[16.5,43.5,900,-1100],[3,undefined,undefined,undefined],[3,undefined,undefined,undefined]]);
});
const pick=x=>({id:'a',name:'A Player',stat:'Points',side:'Over',line:10.5,book:'Fanatics',american:'+100',price:.5,gap:.03,tip:'2026-12-29T00:00:00Z',date:'2026-12-28',...x});
test('Book Lag: past days add up, and a list says what became of each price',()=>{
  assert.deepEqual(byDay([pick({result:1}),pick({result:0,date:'2026-12-27'}),pick({result:null,void:true})]),[{date:'2026-12-28',picks:2,won:1,lost:0,needed:.5,units:1},{date:'2026-12-27',picks:1,won:0,lost:1,needed:.5,units:-1}]);
  const html=todayBox({today:[pick({}),pick({side:'Under'}),pick({name:'B Player',tip:'2026-12-29T03:00:00Z'}),pick({name:'C Player',void:true})]},'Tip',now);
  assert.match(html,/Playing/);assert.match(html,/Price gone/);assert.match(html,/No action/);assert.equal(html.match(/>Both sides listed</g).length,2);
  const none={n:0,games:0,mean:null,t:null}, record={flags:9,takeable:4,clv:none,outcome:none}, b={clv:.03,t:7};
  const page=bookLagPage({since:'2026-12-19',open:[],today:[],backtest:{draftkings:b,fanatics:b},record,books:{DraftKings:record,Fanatics:record},days:[{date:'2026-12-27',picks:1,won:0,lost:1,needed:.5,units:-1}],recent:[pick({date:'2026-12-27',result:0,clv:.01})]},now);
  assert.match(page,/Dec 27: 0-1, −1\.0 units/);assert.match(page,/of 9 found/);assert.doesNotMatch(page,/undefined|NaN/);
});
test('a Discord field never passes 1,024 characters',()=>{
  const q={sport:'NBA',player:'A Player',market:'Points',side:'Over',line:10.5,book:'Fanatics',american:120,gap:.05,fair:.5,need:.45,bookP:.45,matchup:'A@B',tip:'2026-12-29T03:00:00Z',also:Array.from({length:4},(_,i)=>({side:'Over',line:i,book:'x'.repeat(260),american:100,gap:.02}))};
  const [m]=messages([q]);assert.ok(m.embeds[0].fields[0].value.length<=1024);assert.doesNotMatch(m.embeds[0].fields[0].value,/Also open/);
});
test('missing teammates raise the projection behind the fair price',()=>{
  assert.equal(absenceFactor('pts',{minutes:0,pts:0,reb:0,ast:0}),1);assert.ok(absenceFactor('pts',{minutes:35,pts:25,reb:5,ast:5})>1);
  assert.equal(nbaFairChain(null,'Points',10.5),null);
});
test('My Plays grades catches and attempts, not only yards',()=>{
  const old=S.data, row=(type,pass,rec,rush,done,first)=>{const r=Array(30).fill(null);r[1]=type;r[2]=5;r[3]=1;r[10]=pass;r[11]=rec;r[12]=rush;r[15]=done;r[24]=1;return r;};
  S.data={schedule:[{id:'g',a:'A',h:'B',sa:1,sh:2,date:'2026-12-20'}],events:{g:[row('pass','q','w',null,1),row('pass','q','w',null,0),row('run',null,null,'w',null)]}};
  const got=(id,market)=>nflResult({game:'g',id,market});
  assert.deepEqual(['Receptions','Targets','Rush Attempts','Receiving'].map(m=>got('w',m)),[1,2,1,5]);assert.deepEqual(['Pass Attempts','Completions','Passing'].map(m=>got('q',m)),[2,1,5]);
  S.data=old;
});
test('claims are worked out from the record on the page',async()=>{
  const {forwardSo}=await import('../site/fbs-ensemble.mjs'), {onSchedule}=await import('../scripts/best-estimate.mjs');
  assert.match(forwardSo({spread:{n:9,clv:-1.83},total:{n:8,clv:-1}}),/graded 17 bets so far.*away from our number/);assert.match(forwardSo(null),/no graded bets/);
  assert.deepEqual(onSchedule([{a:'PHI',h:'SF',iso:'2027-01-03T21:05:00.000Z'},{a:'X',h:'Y',iso:'z'}],[{a:'PHI',h:'SF',sa:null,date:'2027-01-03',time:'16:25'}]).map(x=>x.iso),['2027-01-03T21:25:00.000Z','z']);
});
test('a table with a card layout names each cell, and keeps the plain table for a computer',async()=>{
  const {table}=await import('../site/ui.mjs');
  const html=table(['Bet','Price','Why'],[['A','+110','B']],{cards:'TPx'});
  assert.match(html,/class="board standard cards"/);assert.match(html,/data-card="title" data-label="Bet">A/);assert.match(html,/data-card="price"/);assert.match(html,/card-details.*Details/);
  assert.doesNotMatch(table(['Bet'],[['A']]),/data-card|card-details/);
});
