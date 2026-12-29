import test from 'node:test';
import assert from 'node:assert/strict';
import {bet,drawBet,drawPick} from '../site/bet-slip.mjs';
import {playOf} from '../site/my-slip.mjs';
import {nbaResult} from '../site/nba.mjs';
import {nflResult} from '../site/nfl.mjs';
import {current as S} from '../site/ui.mjs';

const now=Date.parse('2026-12-28T20:00:00Z'), tip='2026-12-29T00:30:00Z';
const un=s=>JSON.parse(s.replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
const spec=html=>un(html.match(/data-bet="([^"]*)"/)[1]), leg=html=>un(html.match(/data-add="([^"]*)"/)[1]);
const offer={at:new Date(now).toISOString(),tip,f:[-115,'o','m','e']};

test('the + beside a price carries the bet in words, and only while a book has it',()=>{
  const x=spec(bet({sport:'nba',player:'Nikola Jokic',market:'Points',side:'Under',line:27.5,tip,game:'DEN@LAL',book:'Fanatics',price:-110}));
  const l=leg(drawBet(x,offer,now));assert.equal(l.label,'Nikola Jokic Under 27.5 points');assert.equal(l.start,tip);
  assert.doesNotMatch(drawBet(x,{at:offer.at,tip},now),/bet-add/);assert.doesNotMatch(drawBet(x,offer,Date.parse(tip)+1),/bet-add/);
  assert.equal(leg(drawBet(spec(bet({sport:'nba',player:'A B',market:'Points',milestone:20,tip,book:'Fanatics'})),offer,now)).line,19.5);
  assert.equal(leg(drawBet(spec(bet({sport:'nba',player:'LAL',market:'Spread',side:'Under',line:4.5,tip,game:'DEN@LAL',book:'Fanatics'})),offer,now)).label,'DEN +4.5');
  assert.doesNotMatch(drawBet(spec(bet({sport:'nba',player:'A B',market:'Points',line:20.5,tip,live:true,book:'Fanatics'})),offer,now),/bet-add/);
});
test('a trend pick can go on the slip',()=>{
  const main={at:offer.at,tip,f:{s:4.5,sa:[-110,'o','m','e'],sh:[-110,'p','m','e'],t:220.5,o:[-108,'q','n','e']}};
  const pick=(market,side)=>leg(drawPick({q:{s:'nba',d:'2026-12-28',g:'DEN@LAL'},a:'DEN',h:'LAL',pick:{market,side}},main,now));
  assert.equal(pick('ats','away').label,'DEN +4.5');assert.equal(pick('ats','home').label,'LAL −4.5');assert.equal(pick('ou','over').label,'DEN @ LAL Over 220.5');
});
test('saved slip bets are graded by name, teams and date',()=>{
  S.data={players:{9:['Nikola Jokić','C']},pg:{9:[['g','2026-12-28','DEN','LAL','away',36,31,2,9,11,14]]},tg:{LAL:[['g','2026-12-28','DEN','home',110,104]]}};
  const save=(m,line,side='Over',more={})=>nbaResult(playOf({q:{s:'nba',m,d:'2026-12-28',g:'DEN@LAL',k:[]},player:'Nikola Jokic',side,line,...more}));
  assert.equal(save('Points',27.5),31);assert.equal(save('First basket',.5),undefined);
  assert.equal(save('Spread',4.5,'DEN',{a:'DEN',h:'LAL'}),-6);assert.equal(save('Total',220.5,'Under',{a:'DEN',h:'LAL'}),214);
  S.data={players:{},events:{},schedule:[{id:'2026_17_BAL_CIN',date:'2026-12-31',a:'BAL',h:'CIN',sa:20,sh:27,status:'FINAL'}]};
  assert.equal(nflResult(playOf({q:{s:'nfl',m:'Moneyline',d:'2026-12-31',g:'BAL@CIN',k:[]},player:'BAL @ CIN',a:'BAL',h:'CIN',side:'CIN',line:0})),7);
  S.data=null;
});
test('the other book shows only when it pays clearly more at the same line',()=>{
  const own=spec(bet({sport:'nba',player:'A B',market:'Points',line:20.5,tip,book:'Fanatics',price:-115}));
  assert.match(drawBet(own,{...offer,d:[-105,'x']},now),/pays more/);assert.doesNotMatch(drawBet(own,{...offer,d:[-113,'x']},now),/pays more/);
  assert.match(drawBet(own,{at:offer.at,tip,d:[-105,'x']},now),/not up now.*has it/);
  assert.doesNotMatch(drawBet({...own,book:'DraftKings'},{...offer,d:[110,'x']},now),/pays more/,'a Jackpot leg stays at Fanatics');
});
test('Tonight lists the day’s games and only picks still open',async()=>{
  const {tonightGames,openPlays}=await import('../site/tonight.mjs');
  const f={name:'A B',stat:'Points',side:'Over',line:20.5,book:'Fanatics',american:100,tip}, late={...f,name:'C D',tip:'2026-12-28T19:00:00Z'};
  const d={games:{nba:{games:[{a:'DEN',h:'LAL',iso:tip},{a:'BOS',h:'NYK',iso:'2026-12-30T00:30:00Z'}]}},lag:{nba:{open:[f,late],today:[f,late]}}};
  assert.deepEqual(tonightGames(d,now).map(g=>g.a),['DEN']);assert.deepEqual(openPlays(d,now).map(x=>x.name),['A B']);
});
