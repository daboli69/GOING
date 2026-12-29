import test from 'node:test';
import assert from 'node:assert/strict';
import {slipLink} from '../site/bet-links.mjs';
import {ask,bet,bookMark,drawBet,drawLines,drawPick,drawTicket,gameBets,linePick,teamBet,ticket} from '../site/bet-slip.mjs';
import {slipGames,slipSender} from '../scripts/bet-slips.mjs';
import {messages} from '../scripts/book-lag-alerts.mjs';
import {find,save} from '../workers/live-prices/slips.mjs';
import {handle} from '../workers/live-prices/index.mjs';

const now=Date.parse('2026-12-28T22:30:00Z'), at=new Date(now).toISOString(), tip='2026-12-29T00:30:00Z', day='2026-12-28';
const out=(name,price,point=null,id='1',more={})=>({name,description:'',price,point,book_outcome_id:'o'+id,book_market_id:'m'+id,last_seen_at:at,...more});
const player=(name,price,point,id,who='Nikola Jokić')=>out(name,price,point,id,{description:who,player_id:who});
const market=(key,outcomes,more={})=>({key,description:key,last_update:at,period:null,suspended_at:null,team:null,outcomes,...more});
const event=(markets,{home='Toronto Raptors',away='New York Knicks',start=tip,live=false}={})=>({id:'9',home_team:home,away_team:away,commence_time:start,live,is_outright:false,
  bookmakers:[{key:'fanatics',book_event_id:'77',markets},{key:'draftkings',book_event_id:'88',markets:markets.map(m=>({...m,outcomes:m.outcomes.map(o=>({...o,book_outcome_id:'0A'+o.book_outcome_id+'#x_1',book_market_id:null,price:o.price-5}))}))}]});
const board=[event([market('h2h',[out('Toronto Raptors',-150,null,'1'),out('New York Knicks',130,null,'2')]),
  market('spreads',[out('Toronto Raptors',-110,-4.5,'3'),out('New York Knicks',-110,4.5,'4'),out('Toronto Raptors',150,-8.5,'5'),out('New York Knicks',-190,8.5,'6')]),
  market('totals',[out('Over',-110,220.5,'7'),out('Under',-112,220.5,'8')]),
  market('player_points',[player('Over',-115,27.5,'9'),player('Under',-105,27.5,'10'),player('30+ Points',140,null,'11')]),
  market('player_first_basket',[out('Nikola Jokić',500,null,'12',{description:'Nikola Jokić'})],{description:'1st Points Scorer'})])];
const read={markets:['h2h','spreads','totals','player_points','player_first_basket'],period:'all'};
function memory(){
  const games=new Map(), seen=new Map();
  return {games:s=>[...games.values()].filter(x=>x.s===s).map(x=>x.x),putGame:(id,s,_,x)=>games.set(id,{s,x}),dropGame:id=>games.delete(id),seen:s=>seen.get(s)??null,putSeen:(s,x)=>seen.set(s,x)};
}
const filled=(events=board,more=read,t=now,store=memory())=>{const games=slipGames('nba',events,{...more,now:t});save(store,{sport:'nba',at:new Date(t).toISOString(),seen:games.map(g=>g.id),games});return store;};
const joker={sport:'nba',player:'Nikola Jokic',market:'Points',side:'Over',line:27.5,tip};

test('slip links: one leg, a parlay, and none when a number is missing',()=>{
  assert.equal(slipLink('d',[['0A#1_2'],['0B']]),'https://sportsbook.draftkings.com/?outcomes=0A%231_2+0B');
  const url=new URL(slipLink('f',[['5','6','7'],['8','9','7']]));
  assert.deepEqual(JSON.parse(url.searchParams.get('deep_link_sub1')),{legs:[{eventId:'7',marketId:'6',selectionId:'5'},{eventId:'7',marketId:'9',selectionId:'8'}]});
  assert.equal(slipLink('f',[['5',null,'7']]),null);assert.equal(slipLink('d',[]),null);
});
test('a bet on a page finds the same bet at each book',()=>{
  const store=filled(), one=b=>find(store,[ask(b)],now)[0];
  assert.deepEqual(one(joker).f,[-115,'o9','m9','77']);assert.deepEqual(one(joker).d,[-120,'0Ao9#x_1',null,'88']);
  assert.equal(one({...joker,side:'Under'}).f[1],'o10');
  assert.equal(one({...joker,line:null,milestone:30}).f[1],'o11','"30+" is its own price');
  assert.equal(one({...joker,line:29.5}).f[1],'o11','Over 29.5 is the same bet as 30+');
  assert.equal(one({sport:'nba',player:'Nikola Jokic',market:'First basket',tip}).f[1],'o12','"1st Points Scorer" is not a first-quarter bet');
  assert.deepEqual(one({...joker,line:26.5}),{f:{line:27.5},d:{line:27.5},at,tip,g:'nba|2026-12-28|NYK@TOR'},'the book moved');
  assert.equal(one({...joker,tip:'2026-12-30T00:30:00Z'}),null,'another day is another game');
  assert.equal(ask({...joker,market:'Turnovers'}),null);assert.equal(ask({...joker,sport:'nhl'}),null);assert.equal(ask({...joker,line:null}),null);
});
test('team bets take the right side, with either spelling of a team',()=>{
  const store=filled(), one=b=>find(store,[ask(b)],now)[0].f[1], g={sport:'nba',a:'NY',h:'TOR',tip};
  assert.equal(one(teamBet({...g,team:'TOR',line:-4.5})),'o3');assert.equal(one(teamBet({...g,team:'NY',line:4.5})),'o4');
  assert.equal(one(teamBet({...g,team:'NYK',market:'Moneyline'})),'o2');assert.equal(one(teamBet({...g,team:'TOR',market:'Moneyline'})),'o1');
  assert.equal(one({sport:'nba',player:'NY@TOR',market:'Total',side:'Under',line:220.5,tip}),'o8');
  const main=find(store,[{s:'nba',main:true,g:'NYK@TOR',d:day}],now)[0], html=drawLines({a:'NY',h:'TOR'},main,now);
  assert.equal(main.f.s,4.5,'the line nearest an even bet');assert.match(html,/TOR -4\.5<\/span> −110/);assert.match(html,/NY \+4\.5/);assert.match(html,/Over 220\.5/);
});
test('a trend shows Fanatics’ own line for the side it backs',()=>{
  const main=find(filled(),[{s:'nba',main:true,g:'NYK@TOR',d:day}],now)[0], show=(market,pick)=>{
    const spec=JSON.parse(linePick('nba','NY','TOR',{market,pick,tip}).match(/data-lines="([^"]*)"/)[1].replaceAll('&quot;','"'));
    assert.equal(spec.q.g,'NYK@TOR');return drawPick(spec,main,now);};
  assert.match(show('ats','NY'),/o4.*alt="Fanatics".*NY \+4\.5<\/span> −110/);assert.match(show('ats','TOR'),/TOR -4\.5<\/span> −110/);
  assert.match(show('su','NY'),/NY to win<\/span> \+130/);assert.match(show('su','TOR'),/TOR to win<\/span> −150/);
  assert.match(show('ou','Under'),/Under 220\.5<\/span> −112/);assert.match(show('ou','Over'),/Over 220\.5<\/span> −110/);
  assert.doesNotMatch(show('su','NY'),/DraftKings/);
  assert.match(drawPick({a:'NY',h:'TOR',pick:{market:'ou',side:'over'}},{at}),/not up now/);assert.equal(drawPick({a:'NY',h:'TOR',pick:{market:'ou',side:'over'}},null),null);
  assert.equal(linePick('fbs','A','B',{market:'su',pick:'A'}),'');
});
test('a bet that is gone, an old board and a finished game give no link',()=>{
  const store=filled();
  filled([event([market('player_points',[player('Under',-105,27.5,'10')])])],{markets:['player_points']},now,store);
  assert.equal(find(store,[ask(joker)],now)[0].f,undefined);
  assert.ok(find(store,[{s:'nba',main:true,g:'NYK@TOR'}],now)[0].f.home,'markets the second read did not ask for are kept');
  assert.equal(find(store,[ask(joker)],now+4*36e5)[0],null,'not read for hours');
  save(store,{sport:'nba',at:new Date(now+12*36e5).toISOString(),seen:[],games:[]});assert.equal(store.games('nba').length,0);
  assert.throws(()=>find(store,Array(81).fill(ask(joker))));assert.throws(()=>save(store,{sport:'nba'}));
  assert.deepEqual(find(store,[null,{s:'nba',m:'Points',k:'x'}],now),[null,null]);
});
test('what the page draws',()=>{
  const store=filled(), r=find(store,[ask(joker)],now)[0];
  const both=drawBet({book:'Kalshi',price:-108},r,now);
  assert.match(both,/alt="Kalshi"[^>]*>−108/);assert.match(both,/fanatics\.onelink\.me[^>]*>.*alt="Fanatics"[^>]*>−115/);assert.match(both,/sportsbook\.draftkings\.com/);
  const own=drawBet({own:'f',book:'Fanatics',price:105},r,now);
  assert.match(own,/−115 <small>was \+105/);assert.doesNotMatch(own,/DraftKings/);
  const promo=drawBet({own:'f',book:'DraftKings',price:-120},r,now);assert.match(promo,/alt="Fanatics"[^>]*>−115/);assert.doesNotMatch(promo,/was|DraftKings/,'a Jackpot leg opens at Fanatics whoever set the page’s price');
  assert.match(drawBet({own:'f',book:'DraftKings',price:-120},{at}),/alt="DraftKings".*not up now/);
  assert.match(drawBet({own:'f',book:'Fanatics',price:105},{f:{line:28.5}}),/line is now 28\.5/);assert.match(drawBet({own:'f'},{at}),/not up now/);
  assert.equal(drawBet({own:'f'},null),null,'an unknown game leaves the page as it was');
  assert.match(bet({...joker,player:'<b>"A'}),/data-bet="[^"<>]*"/);assert.equal(bet({sport:'nhl',player:'A',market:'Goals'}),'');
  assert.match(bet({sport:'fbs',player:'A',market:'Spread',book:'FanDuel',price:-110}),/alt="FanDuel"/);assert.match(bookMark('Pinnacle'),/>PN</);
  assert.equal(gameBets('nhl','A','B'),'');assert.equal(ticket([{sport:'nhl',player:'A'}]),'');
});
test('a moved price says what the bet returns now, and Kalshi is marked as reference',()=>{
  const r=find(filled(),[ask(joker)],now)[0];
  assert.match(drawBet({own:'f',book:'Fanatics',price:105,fair:.5},r,now),/was \+105, −6\.5% now/);
  assert.match(drawBet({book:'Kalshi',price:-108},r,now),/for reference/);assert.doesNotMatch(drawBet({book:'FanDuel',price:-108},r,now),/for reference/);
});
test('a moved line is the one with both sides; a lone alternate is only the closest',()=>{
  const at2=lines=>find(filled([event([market('player_points',lines)])],{markets:['player_points']}),[ask({...joker,line:20.5})],now)[0].f;
  assert.deepEqual(at2([player('Over',-115,27.5,'9'),player('Under',-105,27.5,'10'),player('Over',-900,19.5,'11')]),{line:27.5});
  assert.deepEqual(at2([player('Over',-900,19.5,'11')]),{line:19.5,near:true});
  assert.match(drawBet({own:'f'},{f:{line:19.5,near:true}}),/closest line is 19\.5/);
});
test('a parlay opens in one tap and says which legs are missing',()=>{
  const store=filled(), legs=[{...joker,label:'Jokic over 27.5'},{...joker,line:20.5,label:'Jokic over 20.5'}].map(l=>({q:ask(l),label:l.label}));
  const r=find(store,legs.map(l=>l.q),now), part=drawTicket({legs,books:['f'],name:'parlay'},r,now);
  assert.match(part,/Open 1 of 2 legs at Fanatics/);assert.match(part,/Not up at Fanatics now: Jokic over 20\.5 \(line is now 27\.5\)/);
  const same=drawTicket({legs:[legs[0],legs[0]],books:['f','d'],name:'parlay'},[r[0],r[0]],now);
  assert.match(same,/Open this parlay at Fanatics/);assert.doesNotMatch(same,/<b> [+−]/,'legs from one game are not multiplied');
  assert.match(drawTicket({legs:[legs[0],legs[0]],books:['f'],name:'parlay'},[r[0],{...r[0],g:'other'}],now),/<b> \+250/);
  assert.match(drawTicket({legs:[legs[1]],books:['f'],name:'parlay'},[null]),/not posted this bet/);
});
test('the Worker: anyone may ask, only GOING may write, and the sender sends only what changed',async()=>{
  const store=memory(), env={WRITE_KEY:'k',BOARD:{idFromName:n=>n,get:n=>(assert.equal(n,'slips'),{saveSlips:b=>{try{return {ok:save(store,JSON.parse(b))};}catch(e){return {error:e.message};}},findSlips:b=>{try{return JSON.stringify(find(store,JSON.parse(b),now));}catch{return null;}}})}};
  const call=(path,init)=>handle(new Request('https://live.goingplaybook.com'+path,init),env);
  assert.equal((await call('/slips',{method:'PUT',body:'{}'})).status,401);assert.equal((await call('/bets')).status,405);
  assert.equal((await call('/bets',{method:'POST',body:'nope'})).status,400);assert.equal((await call('/bets',{method:'POST',body:'x'.repeat(20001)})).status,413);
  const sent=[], logs=[];let t=now, up=true;
  const send=slipSender({token:'secret',now:()=>t,log:x=>logs.push(x),post:async(u,init)=>{sent.push(JSON.parse(init.body));if(!up)return new Response('',{status:500});return call('/slips',{...init,headers:{authorization:'Bearer k'}});}});
  assert.equal(await send('nba',board,read),1);assert.equal(await send('nba',board,read),0);assert.equal(sent[1].games.length,0);assert.equal(sent[1].seen.length,1);
  const r=await call('/bets',{method:'POST',body:JSON.stringify([ask(joker)]),headers:{origin:'https://goingplaybook.com'}});
  assert.equal(r.headers.get('access-control-allow-origin'),'https://goingplaybook.com');assert.equal((await r.json())[0].f[1],'o9');
  up=false;t+=30*60000;assert.equal(await send('nba',board,read),null,'a failure is reported, not thrown');assert.match(logs[0],/HTTP 500/);assert.doesNotMatch(logs.join(),/secret/);
  assert.equal(await slipSender({token:''})('nba',board,read),null);
});
test('Discord alerts carry the link and stay under the size limit',()=>{
  const play=(i,slip)=>({sport:'NBA',side:'Over',line:12.5,market:'Points',player:'A Long Player Name '+i,american:105,fair:.52,gap:.032,book:i%2?'DraftKings':'Fanatics',matchup:'AAA@BBB',tip,ageMin:0,fairAgeMin:4,
    also:Array(4).fill({side:'Over',line:14.5,book:'DraftKings',american:120,gap:.03}),...(slip?{slip:['2069017142','843310838','6355851']}:{})});
  const cards=messages(Array.from({length:23},(_,i)=>play(i,true)));
  assert.equal(cards.flatMap(c=>c.plays).length,23);
  for(const {embeds:[e]} of cards){
    assert.ok(e.fields.reduce((n,f)=>n+f.name.length+f.value.length,e.title.length+e.footer.text.length)<6000);
    for(const f of e.fields)assert.ok(f.value.length<=1024);
  }
  assert.match(cards[0].embeds[0].fields[0].value,/\[Open this bet at (Fanatics|DraftKings)\]\(https:/);
  assert.doesNotMatch(messages([play(1,false)])[0].embeds[0].fields[0].value,/Open this bet/);
});
test('once a game has started, only NBA Live still links its bets',()=>{
  const store=filled(), r=find(store,[ask(joker)],now)[0], main=find(store,[{s:'nba',main:true,g:'NYK@TOR'}],now)[0], later=Date.parse(tip)+60000;
  const html=drawBet({own:'f',book:'Fanatics',price:105},r,later);
  assert.match(html,/\+105/);assert.match(html,/Started/);assert.doesNotMatch(html,/href|−115/);
  assert.match(drawBet({own:'f',book:'Fanatics',price:105,live:true},r,later),/href/);
  assert.equal(drawLines({a:'NY',h:'TOR'},main,later),null);assert.equal(drawPick({a:'NY',h:'TOR',pick:{market:'ou',side:'over'}},main,later),null);
  assert.match(drawTicket({legs:[{q:ask(joker),label:'A'},{q:ask(joker),label:'B'}],books:['f'],name:'parlay'},[r,{...r,tip:'2026-12-30T00:30:00Z'}],later),/Open 1 of 2 legs.*A \(game started\)/);
});
test('a bet type that later reads skip gets old by itself, and a game with every bet pulled loses its links',()=>{
  const store=filled(), basket=ask({sport:'nba',player:'Nikola Jokic',market:'First basket',tip}), loop={markets:['h2h','player_points']};
  const save2=(events,more,t)=>filled(events,more,t,store), min=60000;
  const part=[{...board[0],bookmakers:board[0].bookmakers.map(b=>({...b,markets:b.markets.filter(m=>m.key!=='player_first_basket')}))}];
  for(let k=1;k<=70;k++)save2(part,loop,now+k*min);
  assert.ok(find(store,[ask(joker)],now+70*min)[0].f,'read every minute');assert.equal(find(store,[basket],now+70*min)[0].f,undefined,'last read 70 minutes ago');
  assert.ok(find(store,[basket],now+50*min)[0].f);
  save2([{...board[0],bookmakers:[]}],loop,now+71*min);
  assert.equal(find(store,[ask(joker)],now+71*min)[0].f,undefined);
});
test('a Jackpot ticket under its minimum says so',()=>{
  const at=new Date().toISOString(), tip=new Date(Date.now()+36e5).toISOString(), leg=(g,a)=>({at,tip,g,f:[a,'o','m','e']});
  const spec={legs:[{label:'A'},{label:'B'}],books:['f'],name:'parlay',min:2000};
  assert.match(drawTicket(spec,[leg('x',300),leg('y',300)]),/Under \+2000 at these prices/);
  assert.doesNotMatch(drawTicket(spec,[leg('x',400),leg('y',400)]),/Under/);
});
