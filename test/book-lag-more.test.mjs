import test from 'node:test';
import assert from 'node:assert/strict';
import {readBoard} from '../scripts/propline.mjs';
import {replay} from '../scripts/propline-replay.mjs';
import {bookQuotes,marketsOf,stats} from '../scripts/propline-quotes.mjs';
import {grade,messages,newPlays,openPlays,said,tracker} from '../scripts/book-lag-alerts.mjs';
import {gameValues} from '../scripts/alert-checks.mjs';
import {summary} from '../scripts/alert-record.mjs';
import {backtest,records} from '../scripts/book-lag-more.mjs';
import {betName,isMore,more} from '../site/book-lag-names.mjs';
import {bookLagPage,moreBox} from '../site/book-lag-page.mjs';

const now=Date.parse('2026-12-28T18:00:00Z'), stamp=new Date(now-60000).toISOString(), tip='2026-12-29T00:30:00Z';
const m=(key,outcomes,extra={})=>({key,period:null,team:null,last_update:stamp,outcomes:outcomes.map(([name,point,price,description=''])=>({name,point,price,description,last_seen_at:stamp})),...extra});
const event=books=>({id:7,away_team:'New Orleans Pelicans',home_team:'Toronto Raptors',commence_time:tip,live:false,bookmakers:Object.entries(books).map(([key,markets])=>({key,markets}))});
const read=(books,sport='nba')=>bookQuotes(sport,[event(books)],{now,injuries:{},table:more[sport]}).quotes;

test('a spread, moneyline and totals are matched to Kalshi’s same line from either team’s side',()=>{
  const quotes=read({
    fanatics:[m('spreads',[['TOR Raptors',-4.5,-110],['NO Pelicans',4.5,-105]]),m('h2h',[['Toronto Raptors',null,-150],['New Orleans Pelicans',null,130]]),
      m('totals',[['Over',221.5,-110],['Under',221.5,-110]]),m('totals',[['Over',110.5,-110],['Under',110.5,-110]],{team:'New Orleans Pelicans'}),
      m('totals',[['Over',112.5,100],['Under',112.5,-120]],{period:'h1'})],
    kalshi:[m('spreads',[['New Orleans Pelicans',4.5,-125],['Toronto Raptors',-4.5,122]]),m('h2h',[['Toronto Raptors',null,-163],['New Orleans Pelicans',null,156]]),
      m('totals',[['Over',221.5,102],['Under',221.5,-104]]),m('totals',[['Over',110.5,-122],['Under',110.5,120]],{team:'New Orleans Pelicans'}),
      m('totals',[['Over',112.5,-115],['Under',112.5,112]],{period:'h1'})]});
  const by=Object.fromEntries(quotes.map(q=>[betName(q),q]));
  assert.deepEqual(Object.keys(by).sort(),['NO +4.5','NO Over 110.5 team points','NO Under 110.5 team points','NO moneyline','NO@TOR 1st half Over 112.5 points','NO@TOR 1st half Under 112.5 points',
    'NO@TOR Over 221.5 points','NO@TOR Under 221.5 points','TOR -4.5','TOR moneyline']);
  // Kalshi: Pelicans +4.5 between 55.0% and 55.6%. Fanatics' -105 is 51.2%.
  assert.ok(Math.abs(by['NO +4.5'].fair-.553)<.002);assert.ok(Math.abs(by['NO +4.5'].gap-.041)<.002);assert.ok(by['TOR -4.5'].gap<0);
  assert.ok(Math.abs(by['NO moneyline'].fair-.385)<.005);
  assert.ok(quotes.every(q=>q.status==='ok'&&q.more));
});
test('a quarter line is never compared with the full game, and a one-sided Kalshi line is not a price',()=>{
  const q=read({fanatics:[m('totals',[['Over',55.5,100],['Under',55.5,-120]],{period:'q1'})],kalshi:[m('totals',[['Over',55.5,-900],['Under',55.5,850]])]});
  assert.ok(q.every(x=>x.fair==null));
  assert.ok(read({fanatics:[m('h2h',[['Toronto Raptors',null,-150]])],kalshi:[m('h2h',[['Toronto Raptors',null,-163]])]}).every(x=>x.fair==null));
});
test('2+ touchdowns is the 1.5 line, however the book writes it',()=>{
  const e={...event({fanatics:[m('player_2plus_td',[['A Back',null,900,'A Back']])],kalshi:[m('player_2plus_td',[['Yes',null,600,'A Back'],['No',null,-650,'A Back']])]}),away_team:'New York Giants',home_team:'Detroit Lions'};
  const [q]=bookQuotes('nfl',[e],{now,injuries:{},table:more.nfl}).quotes;
  assert.equal(q.line,1.5);assert.equal(betName(q),'A Back to score 2+ TDs');assert.ok(q.gap>.03);
});
const play=(x={})=>({sport:'NBA',more:true,status:'ok',tip,matchup:'NO@TOR',player:'TOR',market:'Spread',side:'Under',line:4.5,book:'Fanatics',american:-105,fair:.553,gap:.041,spread:.006,ageMin:0,flags:[],
  source:{event:'7',market:'spreads',selection:'NO Pelicans',point:4.5,period:null,team:null},...x});
test('an added type needs a 3-point gap; the original stats still need 2',()=>{
  assert.equal(openPlays([play({gap:.029})],now).length,0);assert.equal(openPlays([play({gap:.03})],now).length,1);
  assert.equal(openPlays([play({gap:.021,more:undefined,market:'Points'})],now).length,1);
});
test('an added type is labelled as untested, never as a match, and shows the season record when there is one',()=>{
  const pra=play({player:'A Player',market:'Pts+Reb+Ast',side:'Over',line:29.5,american:100,source:{event:'7',market:'player_points_rebounds_assists'}});
  const checks=new Map([['nba|a player|Pts+Reb+Ast',{games:[...Array(8).fill(40),...Array(12).fill(20)]}]]);
  assert.equal(grade(pra,said(pra,checks)),'more');assert.deepEqual(said(pra,checks),{season:[8,20],recent:.8,recentN:10});
  const [card]=messages(newPlays([pra,play()],{},now),checks);
  assert.match(card.text,/NEW TYPE, STILL TESTING: NO \+4\.5, Fanatics -105/);assert.match(card.text,/A Player Over 29\.5 Pts\+Reb\+Ast.*hit in 8 of 20/);
  assert.match(card.text,/not shown a profit/);assert.doesNotMatch(card.text,/undefined|PERFECT|NO SEASON|\. \. /);
  for(const f of card.embeds[0].fields)assert.doesNotMatch(f.value,/\n\n|undefined/);
});
test('alerts on added types are registered the way the provider names them, and counted apart',async()=>{
  const sent=[];await tracker(async(_,__,bets)=>{sent.push(...bets);return {bets:[]};},{handle:''})([play(),
    play({market:'Team total',player:'NO',side:'Over',line:110.5,source:{event:'7',market:'totals',selection:'Over',point:110.5,period:null,team:'New Orleans Pelicans'}}),
    play({market:'1st half total',player:'NO@TOR',side:'Under',line:112.5,source:{event:'7',market:'totals',selection:'Under',point:112.5,period:'h1',team:null}}),
    play({market:'Double-double',player:'A Big',side:'Over',line:.5,source:{event:'7',market:'player_double_double'}})]);
  const strip=({ref,stake,sport_key,event_id,price,...x})=>x;
  assert.deepEqual(sent.map(strip),[{market:'spreads',selection:'NO Pelicans',point:4.5},{market:'totals',selection:'Over',side:'Over',point:110.5,team:'New Orleans Pelicans'},
    {market:'totals',selection:'Under',side:'Under',point:112.5,period:'h1'},{market:'player_double_double',selection:'A Big',side:'Yes'}]);
  const row=(market,sport='nba')=>({ref:market,at:stamp,sport,market,price:100,result:'won',profit:1}), s=summary([row('player_points'),row('spreads'),row('player_steals'),row('h2h','nfl')]);
  assert.deepEqual([s.nba.sent,s.nbaMore.sent,s.nfl.sent,s.nflMore.sent],[1,2,0,1]);
});
test('season games come from the archive, newest first',()=>{
  const row=(day,p,a,r,min=30)=>['g'+day,'2026-12-'+String(day).padStart(2,'0'),'TOR','NO','home',min,p,1,a,r];
  const v=gameValues({players:{1:['Big Man']},pg:{1:[row(1,10,1,12),row(3,20,2,5),row(2,9,1,9),row(4,0,0,0,0)]}},3);
  assert.deepEqual(v,{'big man|Pts+Reb+Ast':[27,19,23],'big man|Double-double':[0,0,1]});
});
test('the replay grades a game line from its own result, including the half',()=>{
  const start=Date.parse(tip), t=min=>new Date(start-min*60000).toISOString();
  const book=(key,market,rows,extra={})=>({key,markets:[{key:market,period:null,team:null,...extra,outcomes:rows.map(([name,point,price])=>({name,description:'',snapshots:[{price,point,recorded_at:t(300)}],last_seen_at:tip}))}]});
  const lines=[['Toronto Raptors',-4.5,130],['New Orleans Pelicans',4.5,-125]];
  const history={id:7,away_team:'New Orleans Pelicans',home_team:'Toronto Raptors',commence_time:tip,bookmakers:[book('fanatics','spreads',[['NO Pelicans',4.5,-105]],{period:'h1'}),book('kalshi','spreads',lines,{period:'h1'})]};
  const done=period=>({key:'spreads',period,team:null,outcomes:[{name:'NO Pelicans',description:'',point:4.5,resolution:period?'won':'lost',actual_value:-2}]});
  const [p,...rest]=replay(history,{...history,bookmakers:[{key:'fanatics',markets:[done('h1'),done(null)]}]},{stats:more.nba,sport:'nba'});
  assert.equal(rest.length,0);assert.deepEqual([p.stat,p.side,p.line,p.result,p.book],['1st half spread','Under',4.5,'won','Fanatics']);
});
test('one request asks for every market and period',async()=>{
  const calls=[];await readBoard(async(path,params)=>{calls.push(params);return [];},'nba',marketsOf({...stats.nba,...more.nba}),'kalshi','all');
  assert.equal(calls.length,1);assert.equal(calls[0].period,'all');assert.equal(calls[0].markets.filter(x=>x==='totals').length,1);assert.ok(calls[0].markets.includes('player_points'));
  assert.ok(isMore('Steals')&&!isMore('Points'));
});
test('the page shows the added types as unproven, with no data and with some',()=>{
  const d={games:0,since:'2026-12-28',checked:stamp,backtest:backtest.nba,record:records([]),recent:[],open:[{name:'TOR',matchup:'NO@TOR',stat:'Spread',side:'Under',line:4.5,book:'Fanatics',american:-105,kalshiMid:.553,gap:.041,tip,flags:[]}]};
  const html=moreBox(d);
  assert.match(html,/No profit shown yet/);assert.match(html,/NO \+4\.5/);assert.doesNotMatch(html,/undefined|NaN|null/);
  assert.equal(moreBox(null),'');
  const none={mean:null,t:null,games:0,n:0};
  assert.doesNotMatch(bookLagPage({backtest:{draftkings:{games:1,clv:.03,t:7},fanatics:{games:1,clv:.03,t:3},holdout:{clv:.03,t:8}},record:{takeable:0,clv:none,outcome:none},open:[],since:'2026-12-19',more:null}),/More bet types/);
});
