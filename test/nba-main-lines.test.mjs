import test from 'node:test';
import assert from 'node:assert/strict';
import {draftKingsMainLines,draftKingsMilestones,missingNbaPropMarkets,nbaMainLineBoard,nbaPropMarketKey} from '../site/nba-main-lines.mjs';
import {buildNbaTicket,defaults,inTicketWindow,legKey,nbaEstimateSource,nbaLegEstimate,nbaTicketValue,noVigChance} from '../site/nba-parlay-engine.mjs';
import {marketChance,marketMargin} from '../site/market-chance.mjs';

const now=Date.parse('2026-11-17T23:15Z');
const game={id:'401910006',a:'UTAH',h:'LAC',iso:'2026-11-18T03:30Z',date:'2026-11-17',status:'FUT'};
const event={id:'35028657',leagueId:'42648',startEventDate:'2026-11-18T03:40Z',status:'NOT_STARTED',
  participants:[{venueRole:'Away',metadata:{shortName:'UTA'}},{venueRole:'Home',metadata:{shortName:'LAC'}}]};
const market={id:'389949000',eventId:event.id,subcategoryId:'12488',marketType:{name:'Points O/U'}};
const quote=(outcomeType,points,american,tags=['MainPointLine'])=>({marketId:market.id,outcomeType,points,displayOdds:{american},tags,
  participants:[{id:'32966',name:'Kris Dunn',type:'Player',venueRole:'HomePlayer'}]});
const offers=[quote('Over',5.5,'−102'),quote('Under',5.5,'−125'),quote('Over',4.5,'-156',['AlternatePointLine'])];
const payload={events:[event],markets:[market],selections:offers};

test('DraftKings capture uses its marked main threshold and exact scheduled matchup',()=>{
  assert.deepEqual(draftKingsMainLines(payload,'Points',[game],now),[{
    player:'Kris Dunn',team:'LAC',market:'Points',line:5.5,date:game.date,a:'UTAH',h:'LAC',
    over:'-102',under:'-125',provider:'DraftKings',capturedAt:new Date(now).toISOString()
  }]);
  assert.deepEqual(draftKingsMainLines(payload,'Points',[{...game,iso:'2026-11-19T03:30Z'}],now),[]);
  assert.deepEqual(draftKingsMainLines(payload,'Points',[{...game,status:'LIVE'}],now),[]);
  assert.deepEqual(draftKingsMainLines({...payload,selections:[offers[0],{...offers[1],points:6.5}]},'Points',[game],now),[]);
  assert.deepEqual(draftKingsMainLines({...payload,selections:offers.slice(2)},'Points',[game],now),[]);
  assert.equal(draftKingsMainLines(payload,'Threes',[game],now),null);
});

test('DraftKings captures quoted pregame milestones as exact alternate Overs',()=>{
  const alt={...market,subcategoryId:'16477',marketType:{name:'Points Milestones'},tags:['SGP']};
  const offer={marketId:market.id,label:'4+',milestoneValue:4,tags:['SGP'],
    displayOdds:{american:'−240'},participants:offers[0].participants};
  const data={events:[event],markets:[alt],selections:[offer,{...offer,milestoneValue:6},
    {...offer,label:'8+',milestoneValue:8,displayOdds:{american:'+180'}},
    {...offer,label:'7+',milestoneValue:7,isSuspended:true},{...offer,label:'9+',milestoneValue:9,tags:[]},
    {...offer,label:'10+',milestoneValue:10,displayOdds:{american:'+90'}}]};
  assert.deepEqual(draftKingsMilestones(data,'Points',[game],now),[{
    player:'Kris Dunn',team:'LAC',market:'Points',line:3.5,milestone:4,date:game.date,a:'UTAH',h:'LAC',
    over:'-240',provider:'DraftKings',capturedAt:new Date(now).toISOString()
  },{
    player:'Kris Dunn',team:'LAC',market:'Points',line:7.5,milestone:8,date:game.date,a:'UTAH',h:'LAC',
    over:'+180',provider:'DraftKings',capturedAt:new Date(now).toISOString()
  }]);
  assert.deepEqual(draftKingsMilestones(data,'Points',[{...game,status:'LIVE'}],now),[]);
  assert.equal(draftKingsMainLines(data,'Points',[game],now),null);
});

test('NBA prop fallback is scoped to open game markets without a recent exchange quote',()=>{
  const next={...game,id:'next',a:'DET',h:'ORL'};
  const live={...game,id:'live',a:'DAL',h:'DEN',status:'LIVE'};
  const quote={date:game.date,a:game.a,h:game.h,provider:'Kalshi',capturedAt:new Date(now).toISOString(),under:'-123'};
  const exchange=[{...quote,market:'Points'},
    {...quote,market:'Rebounds',capturedAt:new Date(now-121*60000).toISOString()},
    {...quote,market:'Assists',under:null},
    {...quote,market:'Threes',date:'2026-11-16'}];
  const missing=missingNbaPropMarkets(game.date,[game,next,live],exchange,now);
  assert.equal(missing.size,7);
  assert.ok(!missing.has(nbaPropMarketKey(game.date,game.a,game.h,'Points')));
  assert.ok(missing.has(nbaPropMarketKey(game.date,game.a,game.h,'Rebounds')));
  assert.ok(missing.has(nbaPropMarketKey(game.date,next.a,next.h,'Points')));
  assert.ok(!missing.has(nbaPropMarketKey(game.date,live.a,live.h,'Points')));
});

test('the mirror keeps milestone snapshots separate and only retains failed alternate categories',async()=>{
  const [main]=draftKingsMainLines(payload,'Points',[game],now);
  const standby={...main,line:3.5,milestone:4,capturedAt:new Date(now-60000).toISOString()};
  delete standby.under;
  const snapshot={date:game.date,checkedAt:main.capturedAt,quotes:[main],failed:[],alternates:[],alternateFailed:[]};
  const read=async()=>snapshot;
  const opts={now,force:true,read,publishedAlternates:[standby]};
  const empty=await nbaMainLineBoard(game.date,[game],[main],opts);
  assert.deepEqual(empty.alternates,[]);
  assert.deepEqual(empty.quotes,[main]);
  snapshot.alternateFailed=[{market:'Points'}];
  const failed=await nbaMainLineBoard(game.date,[game],[main],opts);
  assert.deepEqual(failed.alternates,[standby]);
  const stale={...standby,capturedAt:new Date(now-121*60000).toISOString()};
  const expired=await nbaMainLineBoard(game.date,[game],[main],{...opts,publishedAlternates:[stale]});
  assert.deepEqual(expired.alternates,[]);
});

test('the parlay board gets today’s main lines from the separate feed after an overnight publication gap',async()=>{
  const overnight=Date.parse('2026-11-18T06:00:00Z'), date='2026-11-18';
  const next={...game,date,iso:'2026-11-19T02:00Z'};
  const [line]=draftKingsMainLines(payload,'Points',[game],now);
  const previousQuote={...line,date,capturedAt:new Date(overnight-115*60000).toISOString()};
  const refreshed={...previousQuote,line:6.5,capturedAt:new Date(overnight).toISOString()};
  let calls=0;
  const read=async()=>{
    calls++;
    return {date,checkedAt:refreshed.capturedAt,quotes:[refreshed],failed:[]};
  };
  const board=await nbaMainLineBoard(date,[next],[line,previousQuote],{now:overnight,read});
  assert.deepEqual(board.quotes,[refreshed]);
  assert.equal(board.source,'mirror');
  const later=await nbaMainLineBoard(date,[next],[],{previous:board,now:overnight+60000,read});
  assert.deepEqual(later.quotes,[refreshed]);
  assert.equal(calls,1);
  const published=await nbaMainLineBoard(date,[next],[refreshed],{now:overnight,read});
  assert.equal(published.source,'published');
  assert.equal(calls,1);
  await nbaMainLineBoard(date,[next],[refreshed],{now:overnight,force:true,read});
  assert.equal(calls,2);
  const old=await nbaMainLineBoard(date,[next],[refreshed],{now:overnight,force:true,
    read:async()=>({date,checkedAt:previousQuote.capturedAt,quotes:[previousQuote],failed:[]})});
  assert.equal(old.source,'published');
  assert.deepEqual(old.quotes,[refreshed]);
});

test('successful empty markets remove saved lines while failed markets can reuse recent verified lines',async()=>{
  const [line]=draftKingsMainLines(payload,'Points',[game],now);
  const rebounds={...line,market:'Rebounds'};
  const timedOut={...rebounds,capturedAt:new Date(now-121*60000).toISOString()};
  const snapshot=failed=>({date:game.date,checkedAt:line.capturedAt,quotes:[],failed});
  const read=async()=>snapshot([{market:'Rebounds'}]);
  const opts={now,force:true,read};
  const board=await nbaMainLineBoard(game.date,[game],[line,rebounds,timedOut],opts);
  assert.equal(board.source,'partial');
  assert.deepEqual(board.quotes,[rebounds]);
  const empty=await nbaMainLineBoard(game.date,[game],[line,rebounds],{...opts,read:async()=>snapshot([])});
  assert.equal(empty.source,'mirror');
  assert.deepEqual(empty.quotes,[]);
  const sameDate=await nbaMainLineBoard(game.date,[game],[line,rebounds],{now:now+60000,previous:empty,read:async()=>assert.fail('recent check should be reused')});
  assert.deepEqual(sameDate.quotes,[]);
  const started=await nbaMainLineBoard(game.date,[{...game,status:'LIVE'}],[line],opts);
  assert.equal(started.source,'no-games');
  assert.deepEqual(started.quotes,[]);
});

test('an expired branch response is replaced using the current repository contents',async()=>{
  const [line]=draftKingsMainLines(payload,'Points',[game],now);
  const old={...line,capturedAt:new Date(now-125*60000).toISOString()};
  const snapshot=quote=>({date:game.date,checkedAt:quote.capturedAt,quotes:[quote],failed:[]});
  const current=await nbaMainLineBoard(game.date,[game],[old],{now,read:async()=>snapshot(old),
    recover:async()=>snapshot(line)});
  assert.equal(current.source,'mirror');
  assert.deepEqual(current.quotes,[line]);
  const outage=await nbaMainLineBoard(game.date,[game],[old],{now,read:async()=>snapshot(old), recover:async()=>null});
  assert.equal(outage.source,'unavailable');
  assert.deepEqual(outage.quotes,[]);
  const fromRaw=await nbaMainLineBoard(game.date,[game],[old],{now,read:async()=>snapshot(line),
    recover:async()=>assert.fail('Fresh branch data should need no extra request')});
  assert.deepEqual(fromRaw.quotes,[line]);
});

test('the NBA builder fills from the -190 to -700 price window first, then by price-based chance, keeping the game cap',()=>{
  const leg=(player,game,hits,price,score)=>({player,game,stat:'Points',line:5.5,side:'Over',price,score,form:{season:{hits,n:20}}});
  const inWindow=leg('1','42',12,'-250',5);
  const strongRecord=leg('2','42',19,'+110',10); // A better season record no longer outranks the price.
  const heavy=leg('3','43',14,'-900',8), other=leg('4','44',14,'-150',8);
  const {ticket}=buildNbaTicket([inWindow,strongRecord,heavy,other],{...defaults,legs:3});
  assert.deepEqual(ticket.map(l=>l.player),['1','3','4']);
  assert.ok(Math.abs(nbaLegEstimate(heavy)-marketChance('-900',marketMargin.nba))<1e-12);
});

// Price set from the hit count, so a higher count means a shorter price (all inside the ticket window here).
const mixLeg=(player,game,side,hits)=>({player,game,stat:'Points',line:5.5,side,price:String(-Math.round(100*hits/(100-hits))),score:3,form:{season:{hits,n:90}}});
test('Both chooses the highest-chance mixed NBA ticket at the available size',()=>{
  const settings={...defaults,legs:4};
  const under=[mixLeg('1','a','Under',85),mixLeg('2','b','Under',75),mixLeg('3','c','Under',70)];
  const over=[mixLeg('4','a','Over',71),mixLeg('5','b','Over',74),mixLeg('6','c','Over',68)];
  const {ticket}=buildNbaTicket([...under,...over],settings);
  assert.deepEqual(ticket.map(x=>x.player),['1','5','3']);
  assert.equal(new Set(ticket.map(x=>x.game)).size,3);
  assert.deepEqual(buildNbaTicket(under,{...settings,side:'Under'}).ticket,under);
});

// The window rank is a preference, not a chance. Between equally windowed mixed tickets, the higher estimated
// all-hit chance wins (u1 + o2 at 51.80% over o1 + u2 at 51.49%, which a product of ranks would keep).
test('Both compares mixed tickets by window legs first, then estimated all-hit chance',()=>{
  const leg=(player,game,side,price)=>({date:'2026-12-14',game,player,stat:'Points',side,line:20.5,price,score:0});
  const legs=[leg('o1','g1','Over',-420),leg('u1','g1','Under',-270),leg('o2','g2','Over',-270),leg('u2','g2','Under',-190)];
  assert.ok(legs.every(inTicketWindow));
  const {ticket}=buildNbaTicket(legs,{...defaults,legs:2,side:'Both'});
  assert.deepEqual(ticket.map(l=>l.player).sort(),['o2','u1']);
  const chance=t=>t.reduce((p,l)=>p*nbaLegEstimate(l),1);
  assert.ok(chance(ticket)>chance([legs[0],legs[3]]));
  assert.deepEqual(nbaTicketValue(ticket),[2,chance(ticket)]);
  // More window legs still beats a higher chance: the documented policy is unchanged.
  const wide=[leg('a','g1','Over',-1000),leg('b','g1','Under',-200),leg('c','g2','Over',-1000),leg('d','g2','Under',-200)];
  assert.ok(nbaTicketValue([wide[1],wide[3]])[0]>nbaTicketValue([wide[0],wide[2]])[0]);
});

test('Both respects retained legs and exclusions and keeps the leg count if the sides cannot fit',()=>{
  const settings={...defaults,legs:2};
  const one=mixLeg('1','a','Under',80), two=mixLeg('2','b','Under',75);
  const blocked=mixLeg('3','a','Over',71), other=mixLeg('4','b','Over',60);
  const locked=[legKey(one)];
  const legs=[one,two,blocked,other];
  assert.deepEqual(buildNbaTicket(legs,settings,{locked}).ticket,[one,other]);
  assert.deepEqual(buildNbaTicket(legs,settings,{locked,excluded:new Set([legKey(other)])}).ticket,[one,two]);
  assert.deepEqual(buildNbaTicket([one,two],settings).ticket,[one,two]);
  assert.deepEqual(buildNbaTicket(legs,settings,{locked:[legKey(one),legKey(two)]}).ticket,[one,two]);
});

test('a two-sided quote gives Over and Under estimates that sum to 1; one-sided quotes keep the margin estimate',()=>{
  const over=nbaLegEstimate({price:-130,pairedPrice:110}), under=nbaLegEstimate({price:110,pairedPrice:-130});
  assert.ok(Math.abs(over+under-1)<1e-12);
  assert.ok(Math.abs(over-(130/230)/((130/230)+(100/210)))<1e-12);
  assert.ok(Math.abs(nbaLegEstimate({price:-130})-marketChance(-130,marketMargin.nba))<1e-12);
  assert.equal(noVigChance(-130,'bad'),null);
  assert.deepEqual([nbaEstimateSource({price:-130,pairedPrice:110}),nbaEstimateSource({price:-130}),nbaEstimateSource({price:null,form:{season:{hits:1,n:2}}})],['no-vig','price-less-margin','hit-rate']);
});
