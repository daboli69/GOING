import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedNbaPrices,joinNbaBookQuotes} from '../site/nba-sportsbooks.mjs';
import {compareNbaOffers,matchNbaGame,nbaBdlReader,normalizeNbaBdlOffers,validatedNbaSnapshot} from '../scripts/nba-balldontlie.mjs';
import {officialPropResult,openingResult} from '../scripts/nba-balldontlie-replay.mjs';
import {alternateOptions} from '../site/christmas-ladder-alts.mjs';
import {gradeNbaParlayLeg} from '../site/nba-parlay-tracking.mjs';

const date='2026-12-01', now=Date.parse(date+'T22:00:00Z');
const stamp=new Date(now).toISOString(), old=new Date(now-6*60000).toISOString();
const tip='2026-12-02T00:30:00Z';
const game={id:'1234',date,a:'GS',h:'DEN',iso:tip,status:'PRE'};
const event={id:98,datetime:tip,visitor_team:{abbreviation:'GSW'},home_team:{abbreviation:'DEN'}};
const players=new Map([[12,{first_name:'Nikola',last_name:'Jokić',team:{abbreviation:'DEN'}}]]);
const raw={id:19,game_id:98,player_id:12,vendor:'fanatics',prop_type:'points',line_value:'26.5',
  updated_at:stamp,market:{type:'over_under',over_odds:-112,under_odds:+102}};
const reference={book:'Fanatics',player:'Nikola Jokic',team:'DEN',gameId:'1234',date,tip,a:'GS',h:'DEN',
  market:'points',period:'game',line:26.5,kind:'over_under',observedAt:stamp,lineKind:'main',
  referenceSource:'Fanatics test board'};

test('NBA offers preserve exact sides and distinguish period and milestone identity',()=>{
  assert.equal(matchNbaGame(event,[game]),game);
  assert.equal(matchNbaGame(event,[game,{...game,id:16}]),null);
  assert.equal(matchNbaGame({...event,datetime:'2026-12-02T01:30:00Z'},[game]),null);
  const {offers,rejected}=normalizeNbaBdlOffers([raw,{...raw,id:20,prop_type:'points_1q',line_value:'6',
    market:{type:'milestone',odds:190}},{...raw,id:21,prop_type:'mystery_stat'},{...raw,line_value:''}],game,players,stamp);
  assert.deepEqual(offers.slice(0,3).map(o=>[o.side,o.line,o.price,o.period]),[
    ['over',26.5,-112,'game'],['under',26.5,102,'game'],['yes',6,190,'1q']
  ]);
  assert.equal(offers[3].period,'unknown');
  assert.deepEqual(rejected,{'invalid-line-or-timestamp':1});
  assert.equal(normalizeNbaBdlOffers([raw],game,new Map(),stamp).offers[0].player,null);
});

test('the quote audit counts exact line, period, side, price, duplicates and freshness separately',()=>{
  const {offers}=normalizeNbaBdlOffers([raw],game,players,stamp);
  const [over,under]=offers;
  const refs=[{...reference,side:'over',price:-112},{...reference,side:'under',price:110},
    {...reference,side:'under',price:102,line:27.5},{...reference,side:'over',price:-112,period:'1q'}];
  const res=compareNbaOffers([{...over,updatedAt:old},under],refs,[{date,games:8}]);
  assert.deepEqual(res.rows.map(x=>x.reason),['stale','price','missing-provider','missing-provider']);
  assert.equal(res.coverage.some(x=>x.passed),false);
  const dup=compareNbaOffers([...offers,over],refs,[{date,games:8}]);
  assert.equal(dup.rows[0].reason,'duplicate-provider');
  const late=compareNbaOffers(offers,[{...refs[0],observedAt:new Date(now-120001).toISOString()}],[{date,games:8}]);
  assert.equal(late.rows[0].reason,'timing');
});

test('missing credentials and provider failures return status only and never save an offer',async()=>{
  const fail=()=>assert.fail('missing secret should not fetch the provider');
  assert.deepEqual(await nbaBdlReader('',{read:fail})('/nba/v1/games'),{status:'missing-secret'});
  const read=nbaBdlReader('test-key',{spacing:0,read:async(url,options)=>{
    assert.equal(url.origin,'https://api.balldontlie.io');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'test-key');
    return new Response('test-key must not be included',{status:503});
  }});
  const result=await read('/nba/v1/games');
  assert.equal(result.status,503);
  assert.equal(JSON.stringify(result).includes('test-key'),false);
});

test('only proven cohorts can publish exact ready quotes, without replacing another sportsbook',()=>{
  const offers=normalizeNbaBdlOffers([raw],game,players,stamp).offers;
  const refs=[{...reference,side:'over',price:-112},{...reference,side:'under',price:102}];
  const res=compareNbaOffers(offers,refs,[{date,games:8}]);
  assert.deepEqual(validatedNbaSnapshot(res,{cohorts:[]},date,now).quotes,[]);
  const counts={reference:30,matched:30,exact:30,fresh:30};
  const cohort={book:'Fanatics',market:'points',period:'game',kind:'over_under',settlement:'verified',
    verifiedSlates:[{date:'2026-11-27',games:8,...counts},{date:'2026-11-29',games:6,...counts}]};
  const gate={cohorts:[cohort]};
  const publish=validatedNbaSnapshot(res,gate,date,now);
  const board=approvedNbaPrices(publish,'Fanatics',date,[game],now);
  assert.equal(board.main.length,1);
  assert.equal(board.main[0].under,102);
  assert.equal(approvedNbaPrices(publish,'DraftKings',date,[game],now).main.length,0);
  assert.equal(approvedNbaPrices(publish,'Fanatics',date,[game],now+21*60000).main.length,0);
  assert.equal(approvedNbaPrices(publish,'Fanatics',date,[{...game,status:'LIVE'}],now).main.length,0);
  assert.equal(validatedNbaSnapshot({...res,rows:res.rows.map(o=>({...o,lineKind:'unknown'}))},gate,date,now).quotes.length,0);
  assert.equal(validatedNbaSnapshot(res,{cohorts:[{...cohort,settlement:'pending'}]},date,now).quotes.length,0);
  const verified=board.main[0], direct={...verified,provider:'DraftKings',over:-108};
  assert.equal(joinNbaBookQuotes([direct],[{...verified,provider:'DraftKings'}])[0].over,-112);
});

test('Ladder shows today’s Fanatics quotes and parlay prices stay estimates',()=>{
  const leg={sport:'nba',id:'1234',player:'123',market:'Points',side:'Over',line:20.5,price:-120,
    checked:stamp,iso:tip,alternate:true,probability:.8,provider:'Fanatics'};
  const source={date,legs:[leg,{...leg,id:'2345',player:'456',provider:'Fanatics Sportsbook'}, {...leg,id:'3456',player:'789',provider:'DraftKings'},
    {...leg,id:'4567',player:'101',iso:'2026-12-03T00:30:00Z'},
    {...leg,id:'5678',player:'102',checked:new Date(now-46*60000).toISOString()}]};
  source.legs.push({...leg,id:'6789',player:'104',sport:'nfl',provider:'Kalshi'},
    {...leg,id:'7890',player:'105',provider:null});
  const options=alternateOptions(source,date,now);
  assert.equal(options.length,3);
  assert.ok(options.every(o=>o.book==='Fanatics'));
  const ticket=options.find(o=>o.legs.length===2);
  assert.equal(ticket.estimatedPrice,true);
  assert.ok(options.filter(o=>o.legs.length===2).every(o=>o.legs.every(l=>l.provider===o.book)));
});

test('opening replay grades combined stats and counting milestones using the official final',()=>{
  const p={statistics:{minutes:'35:24',points:22,reboundsTotal:12,assists:6,steals:0,blocks:1}};
  const opening={...reference,opening:true,updatedAt:stamp,market:'points_rebounds_assists',side:'over',line:39.5};
  assert.deepEqual(openingResult(opening,p),{value:40,status:'hit'});
  assert.deepEqual(openingResult({...opening,line:40},p),{value:40,status:'push'});
  assert.equal(officialPropResult({...opening,market:'double_double'},p),1);
  assert.deepEqual(openingResult({...opening,market:'double_double',line:.5,kind:'milestone',side:'yes'},p),{value:1,status:'hit'});
  assert.equal(officialPropResult({...opening,market:'assists',period:'1q'},p),null);
  assert.equal(officialPropResult(opening,{statistics:{minutes:'PT00M',points:0,reboundsTotal:0,assists:0}}),null);
  assert.equal(openingResult({...opening,updatedAt:tip},p).status,'opening-not-pregame');
});

test('Fanatics injury protection is not graded from a first-half box total alone',()=>{
  const leg={provider:'Fanatics',player:'123',stat:'Points',side:'Over',line:16.5};
  const players=new Map([['123',{values:{Points:21}}]]);
  assert.equal(gradeNbaParlayLeg(leg,{players},now),leg);
  assert.equal(gradeNbaParlayLeg(leg,{players,afterHalf:new Set(['123'])},now).result,'won');
  assert.equal(gradeNbaParlayLeg(leg,{players:new Map([['123',{dnp:true,values:{}}]])},now).result,'void');
});
