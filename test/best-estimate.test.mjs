import test from 'node:test';
import assert from 'node:assert/strict';
import {bestEstimate,newsGap,withoutForecast} from '../site/best-estimate.mjs';
import {carry,estimates} from '../scripts/best-estimate.mjs';
import {modelPage,setModelFeed} from '../site/models.mjs';
import {current as S} from '../site/ui.mjs';

const now=Date.parse('2026-12-28T15:00:00Z'), fresh='2026-12-28T14:58:00Z';
const market=(key,outcomes,extra={})=>({key,line_type:'main',last_update:fresh,outcomes,...extra});
const event=(markets,extra={})=>({id:1,home_team:'Boston Celtics',away_team:'Cleveland Cavaliers',commence_time:'2026-12-29T01:00:00Z',
  bookmakers:[{key:'pinnacle',markets}],...extra});
const win=market('h2h',[{name:'Cleveland Cavaliers',price:300},{name:'Boston Celtics',price:-400}]);

test('the main line becomes a home chance without the margin, a home margin and a total',()=>{
  const [r]=estimates('nba',[event([win,
    market('spreads',[{name:'Boston Celtics',price:-110,point:-9.5},{name:'Cleveland Cavaliers',price:-110,point:9.5}]),
    market('totals',[{name:'Under',price:-110,point:221.5},{name:'Over',price:-110,point:221.5}])])],now);
  assert.equal(r.a+r.h,'CLEBOS');assert.equal(r.p,+(.8/1.05).toFixed(4));
  assert.equal(r.margin,9.5);assert.equal(r.total,221.5);
});
test('period lines, dropped alternates, suspended, old and mismatched prices are not used',()=>{
  const none=m=>assert.deepEqual(estimates('nba',[event([m])],now),[]);
  none({...win,period:'1st Half'});none({...win,line_type:'alternate'});none({...win,suspended_at:fresh});
  none({...win,last_update:'2026-12-28T12:00:00Z'});none({...win,outcomes:win.outcomes.slice(0,1)});
  assert.deepEqual(estimates('nba',[event([win],{commence_time:'2026-12-28T14:00:00Z'})],now),[],'started');
  const [r]=estimates('nba',[event([win,market('spreads',[{name:'Boston Celtics',price:-110,point:-9.5},{name:'Cleveland Cavaliers',price:-110,point:8.5}])])],now);
  assert.equal(r.margin,null);
});
test('the last price before the start stays for a started game, and an old price for an upcoming one goes',()=>{
  const row=(iso,checked)=>({a:'CLE',h:'BOS',iso,checked,p:.7});
  assert.equal(carry([],[row('2026-12-28T14:00:00Z','2026-12-28T13:55:00Z')],now).length,1);
  assert.equal(carry([],[row('2026-12-27T14:00:00Z','2026-12-27T13:55:00Z')],now).length,0);
  assert.equal(carry([],[row('2026-12-29T01:00:00Z','2026-12-28T10:00:00Z')],now).length,0);
  assert.equal(carry([row('2026-12-29T01:00:00Z',fresh)],[row('2026-12-29T01:00:00Z','2026-12-28T14:00:00Z')],now)[0].checked,fresh);
});
const game={a:'CLE',h:'BOS',iso:'2026-12-29T01:00Z'};
const board={nba:[{a:'CLE',h:'BOS',iso:'2026-12-29T01:00:00Z',p:.77,margin:10,total:222,checked:fresh}]};
const markets={checked:fresh,games:[{a:'CLE',h:'BOS',iso:'2026-12-29T01:00:00.000Z',noVig:.75,count:1,books:[{name:'DraftKings',spread:-9.5,total:221.5}]}]};
test('Pinnacle first, then the sportsbook odds the site already had, never an old price or another day’s game',()=>{
  assert.equal(bestEstimate('nba',game,{board,markets,now}).source,'Pinnacle');
  const dk=bestEstimate('nba',game,{markets,now});
  assert.deepEqual([dk.source,dk.p,dk.margin,dk.total],['DraftKings',.75,9.5,221.5]);
  assert.equal(bestEstimate('nba',game,{board,now:now+4*3600000}),null);
  assert.equal(bestEstimate('nba',{...game,iso:'2026-12-30T01:00Z'},{board,markets,now}),null);
  assert.equal(bestEstimate('nba',game,{board,now:Date.parse('2026-12-29T03:00Z')}),null,'last price came hours before the start');
  assert.equal(bestEstimate('nba',game,{now}),null);
});
test('games the models have not forecast are listed once, with odds from either source',()=>{
  const later={a:'GSW',h:'PHX',iso:'2026-12-29T02:00:00Z',noVig:.75,count:1,books:[{name:'DraftKings',spread:-9.5,total:219}]};
  const all={board,markets:{...markets,games:[...markets.games,later]},now};
  assert.deepEqual(withoutForecast('nba',[],all).map(x=>[x.h,x.estimate.source]),[['BOS','Pinnacle'],['PHX','DraftKings']]);
  assert.deepEqual(withoutForecast('nba',[game],all).map(x=>x.h),['PHX']);
});
test('the news note starts at ten points',()=>{
  assert.equal(newsGap({p:.6},.69),null);assert.ok(newsGap({p:.6},.7)>0);assert.ok(newsGap({p:.6},.45)<0);assert.equal(newsGap(null,.9),null);
});
test('NFL and NBA pages show the estimate beside an unchanged model',()=>{
  const iso=new Date(Date.now()+6*3600000).toISOString(), checked=new Date().toISOString(), route=S.route;
  S.f={};S.bestEstimates={nfl:[{a:'BAL',h:'BUF',iso,p:.72,margin:6.5,total:47,checked}]};S.nflMarkets=null;S.route={sport:'nfl'};
  setModelFeed('nfl',{generated_at:checked,games:[{game_id:'x',season:2026,week:17,away_team:'BAL',home_team:'BUF',kickoff_utc:iso,status:'scheduled',market:{at_forecast:{p_home_novig:.7,spread_home:6}},forecast:{champion:{p_home:.55,margin_home:1.5}}}]},'x');
  const nfl=modelPage();
  for(const text of ['Best estimate','72.0%','Pinnacle odds, margin removed','BUF by 6.5','Total 47','BUF 55%','BUF by 6<','grid six','Check the news.','gives BAL a 45% chance; the sportsbook’s odds say 28%'])assert.ok(nfl.replace(/<img[^>]*>\s*/g,'').includes(text),text);
  S.bestEstimates.nfl.push({a:'NYG',h:'DAL',iso,p:.6,margin:3,total:50,checked});
  assert.ok(modelPage().includes('Best estimates for games without a model forecast yet'));
  S.bestEstimates=null;
  const without=modelPage();
  assert.ok(without.includes('No price')&&!without.includes('Check the news.')&&!without.includes('odds, margin removed'));
  S.route={sport:'nba'};S.nbaMarkets=null;S.nbaModelAccuracy=null;
  const day=iso.slice(0,10), row={gid:'1',away:'CLE',home:'BOS',tipoff_utc:iso,p_home:.70}, est=p=>({nba:[{a:'CLE',h:'BOS',iso,p,margin:9,total:220,checked}]});
  setModelFeed('nba',{generated_at:checked,meta:{},days:{[day]:[row]},games:{1:{away:'CLE',home:'BOS',has_forecast:true,headline:{p_home:.70,p_favored:.70,favored:'BOS'}}}},'1');
  S.bestEstimates=est(.78);assert.ok(modelPage().includes('78.0%')&&!modelPage().includes('Check the news.'));
  S.bestEstimates=est(.85);assert.ok(modelPage().replace(/<img[^>]*>\s*/g,'').includes('gives CLE a '));
  S.nbaReport={checked,injuries:{'Cleveland Cavaliers':[{name:'Donovan Mitchell',status:'Out',date:checked},{name:'Evan Mobley',status:'Day-To-Day',date:checked}]}};
  assert.ok(modelPage().includes('Listed for CLE in the last week, out: Donovan Mitchell; questionable: Evan Mobley.'));
  S.nbaReport=null;S.route=route;
});
