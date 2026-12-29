import test from 'node:test';
import {bookChance,nbaPriceRatio} from '../site/market-chance.mjs';
import assert from 'node:assert/strict';
import {setChance,fanaticsQuoteMaxAge,findNbaJackpot,matchupReads,preferMatchups,jackpotEntryPlan,nightPlan,jackpotTarget,jackpotEntryValue,jackpotRules,jackpotLegRange,jackpotLongshot,jackpotProps,nbaJackpotQuotes,nbaJackpotTicketKey} from '../site/nba-jackpot-engine.mjs';
import {nbaJackpotAction,nbaJackpotPage} from '../site/nba-jackpot-page.mjs';
import {current as S} from '../site/ui.mjs';

const date='2026-11-25', now=Date.parse(date+'T15:00Z'), tip=date+'T23:00Z';
const leg=(key,game,chance,decimal,options={})=>({key,game,marketKey:key,chance,decimal,kind:'prop',...options});

test('the jackpot search honors the three-leg and +2000 minimums and rejects opposing outcomes',()=>{
  const a=leg('a','a',.85,5), b=leg('b','b',.68,4.5);
  const opposed=leg('opp','a',.9,15,{marketKey:'a'});
  const other=leg('c','c',.64,1.8);
  const result=findNbaJackpot([a,b,opposed,other]);
  assert.equal(result.limited,false);
  assert.deepEqual(result.ticket.legs.map(x=>x.key).sort(),['b','c','opp']);
  assert.ok(Math.abs(result.ticket.chance-.9*.68*.64)<1e-12);
  assert.equal(findNbaJackpot([a,b]).ticket,null);
  const favorite=Array.from({length:7},(_,i)=>leg('fav'+i,'game'+i,.9,1.6));
  assert.equal(findNbaJackpot(favorite).ticket.legs.length,7);
  assert.equal(findNbaJackpot(favorite.slice(0,6)).ticket,null);
  assert.equal(findNbaJackpot(favorite,{limit:1}).limited,true);
});

test('the bounded search with a Fanatics quote yields the same best cross-game solution as exhaustive enumeration',()=>{
  const odds=[-50,21,993,17,42]; // Stable seeds for several slate shapes and quote mixes.
  for(const seed of odds){
    const pool=Array.from({length:10},(_,i)=>leg('x'+i,'g'+i%6,
      .35+((i*137+Math.abs(seed))%100)/200,1.1+((i*59+Math.abs(seed))%200)/50,
      {provider:i%4===0?'Fanatics':'DraftKings'}));
    const expected=[];
    for(let mask=1;mask<(1<<pool.length);mask++){
      const subset=pool.filter((_,i)=>mask&(1<<i));
      if(subset.length<3||new Set(subset.map(x=>x.game)).size<subset.length||!subset.some(x=>x.provider==='Fanatics'))continue;
      const price=subset.reduce((p,x)=>p*x.decimal,1), chance=subset.reduce((p,x)=>p*x.chance,1);
      if(price<21)continue;
      expected.push({chance,price,key:nbaJackpotTicketKey(subset)});
    }
    expected.sort((a,b)=>b.chance-a.chance||b.price-a.price);
    const actual=findNbaJackpot(pool,{count:3,requiredBook:'Fanatics'}).tickets.map(t=>nbaJackpotTicketKey(t.legs));
    assert.deepEqual(actual,expected.slice(0,3).map(t=>t.key));
    const more=findNbaJackpot(pool,{count:3,requiredBook:'Fanatics',skip:new Set(actual)}).tickets.map(t=>nbaJackpotTicketKey(t.legs));
    assert.deepEqual(more,expected.slice(3,6).map(t=>t.key));
  }
});

test('Fanatics tickets are found even when long-priced DraftKings alternates would exhaust the search first',()=>{
  const anchor=leg('fanatics','fanatics',.60,1.8,{provider:'Fanatics'});
  const alternates=Array.from({length:20},(_,i)=>leg('dk'+i,'game'+i,.85,5,{provider:'DraftKings'}));
  const result=findNbaJackpot([...alternates,anchor],{requiredBook:'Fanatics',limit:4});
  assert.equal(result.ticket.legs.length,3);
  assert.ok(result.ticket.legs.includes(anchor));
  assert.ok(result.ticket.decimal>=21);
  assert.ok(result.examined<=4);
});

test('a same-game grouping needs enough earlier shared games and prices positive co-hits conservatively',()=>{
  const one=leg('p1','one',.65,5,{player:'1',team:'ATL',date,stat:'Points',line:8.5,side:'Over'});
  const two=leg('p2','one',.65,5.5,{player:'2',team:'ATL',date,stat:'Rebounds',line:4.5,side:'Over'});
  const three=leg('p3','other',.7,2);
  const log=(i,day,played)=>['past'+i,day,'ATL','BOS','home',30,played?14:6,0,0,played?7:3];
  const prior=Array.from({length:10},(_,i)=>log(i,'2026-11-'+String(1+i).padStart(2,'0'),i<5));
  const today=log(10,date,true);
  const ticket=findNbaJackpot([one,two,three],{logs:{1:[...prior,today],2:[...prior,today]},sameGame:true}).ticket;
  const shared=ticket.groups.find(group=>group.game==='one');
  assert.equal(shared.n,10);
  assert.equal(shared.hits,5);
  assert.ok(ticket.decimal>=21&&ticket.decimal<55);
  assert.ok(Math.abs(ticket.chance-.65**2*.7)<1e-12);
  assert.equal(findNbaJackpot([one,{...two,decimal:2},three],{logs:{1:prior,2:prior},sameGame:true}).ticket,null);
  assert.equal(findNbaJackpot([one,two,three],{logs:{1:prior.slice(0,7),2:prior},sameGame:true}).ticket,null);
});

const results=[6,6,6,14,14,14,14,14,14,14];
function propRow(i){
  return {date,player:{id:String(i),name:'Player '+i,team:'ATL',pos:'SG'},game:{id:'game'+i,iso:tip,h:'ATL',status:'FUT'},
    stat:'Points',avg:11.6,opp:'BOS',spread:4,total:226,reads:[12],type:'A',typeRank:{rank:29,end:29,total:30},
    typeDeltas:[2,2,2,2,2,2],out:false,injuryReport:true,absences:[],
    form:{season:results,last10:results,last5:results.slice(-5),venue:results,home:results,away:[]},
    quote:{provider:'Fanatics',line:8.5,over:-110,under:-110,capturedAt:date+'T14:45Z'}};
}

test('player candidates reuse Suggested Parlays and keep the minutes adjustment in the model estimate only',()=>{
  const row=propRow(1);
  const history=results.map((points,i)=>['prior'+i,'2026-11-'+String(i+1).padStart(2,'0'),'ATL','BOS','home',i<5?20:30,points]);
  const [adjusted]=jackpotProps([row],[],{1:history},now);
  const [base]=jackpotProps([row],[],{},now);
  assert.ok(adjusted.modelChance>base.modelChance&&adjusted.modelChance-base.modelChance<=.025);
  assert.equal(adjusted.chance,base.chance);
  assert.ok(Math.abs(base.priceChance-bookChance(row.quote.over,row.quote.provider))<1e-12);
  assert.match(adjusted.reasons.join(' '),/Recent minutes 30\.0 vs 20\.0/);
  assert.ok(adjusted.reasons.some(reason=>reason.includes('5/5 at similar minutes')));
  assert.deepEqual(jackpotProps([{...row,out:true}],[],{1:history},now),[]);
  assert.deepEqual(jackpotProps([{...row,uncertain:'Questionable'}],[],{1:history},now),[]);
});

function milestone(i){
  const row=propRow(i);
  return {...row,quote:{...row.quote,provider:'DraftKings',line:5.5,milestone:6,over:-170,under:null}};
}

test('Fanatics quotes require the exact pregame fixture, a current timestamp, and a supported player market',()=>{
  const game={...propRow(1).game,a:'BOS'}, checked=date+'T14:45Z';
  const prop={game:game.id,iso:tip,player:'Player 1',team:'ATL',market:'points',book:'Fanatics',checked};
  const main={...prop,kind:'over_under',line:8.5,prices:{Over:-475,Under:310}};
  const alternate={...prop,kind:'milestone',line:6,prices:{Yes:-170,No:147}};
  const data={through:date,checked,props:[main,alternate,{...main,game:'another game'},{...main,iso:date+'T22:00Z'},
    {...main,line:7},{...main,market:'points_q1'},{...main,checked:date+'T15:01Z'},{...main,checked:date+'T08:59Z'},
    {...alternate,prices:{No:147}},{...main,book:'DraftKings'},null]};
  const quotes=nbaJackpotQuotes(data,[game],date,now);
  assert.deepEqual(quotes.map(({line,over,under,milestone,provider})=>({line,over,under,milestone,provider})),[
    {line:8.5,over:-475,under:310,milestone:undefined,provider:'Fanatics'},
    {line:5.5,over:-170,under:undefined,milestone:6,provider:'Fanatics'}
  ]);
  assert.deepEqual(nbaJackpotQuotes({...data,checked:date+'T08:59Z'},[game],date,now),[]);
  assert.deepEqual(nbaJackpotQuotes(data,[{...game,status:'LIVE'}],date,now),[]);
  assert.deepEqual(nbaJackpotQuotes(data,[game],'2026-11-26',now),[]);
});

test('Jackpot uses Fanatics for exact over/unders and milestones, with unmatched DraftKings and Kalshi lines as references',()=>{
  const main=propRow(1), dk=milestone(1), backup=milestone(2);
  const fanatics={...dk,quote:{...dk.quote,provider:'Fanatics',over:-225}};
  const dkMain={...main,quote:{...main.quote,provider:'DraftKings'}};
  const kalshi={...milestone(3),quote:{...milestone(3).quote,provider:'Kalshi'}};
  const pool=(rows,alts)=>jackpotProps(rows,alts,{},now,[dkMain]);
  // Fanatics' two-sided main line also offers its Under, which enters on the hard checks alone.
  assert.deepEqual(pool([main,fanatics,dkMain],[dk,backup,kalshi]).map(x=>[x.name,x.line,x.price,x.provider,x.side]),[
    ['Player 1',5.5,-225,'Fanatics','Over'],['Player 2',5.5,-170,'DraftKings','Over'],['Player 3',5.5,-170,'Kalshi','Over'],
    ['Player 1',8.5,-110,'Fanatics','Over'],['Player 1',8.5,main.quote.under,'Fanatics','Under']
  ]);
  const equivalent={...fanatics,quote:{...fanatics.quote,milestone:undefined}};
  assert.deepEqual(pool([equivalent],[dk]).map(x=>x.provider),['Fanatics']);
  const stale={...fanatics,quote:{...fanatics.quote,capturedAt:date+'T08:59Z'}};
  assert.deepEqual(pool([stale],[dk]).map(x=>x.provider),['DraftKings']);
  const underOnly={...equivalent,quote:{...equivalent.quote,over:null,under:-105}};
  assert.deepEqual(pool([underOnly],[dk]).map(x=>x.provider+' '+x.side),['DraftKings Over','Fanatics Under'],'an Under-only Fanatics quote is an Under leg');
  const underRow={...main,avg:5,reads:[5],typeRank:{rank:2,end:2,total:30},typeDeltas:[-2,-2,-2,-2,-2],
    form:{...main.form,season:results.map(x=>20-x),last10:results.map(x=>20-x),venue:results.map(x=>20-x)}};
  const [under]=pool([underRow],[]);
  assert.equal(under.side,'Under');
  assert.equal(under.price,underRow.quote.under);
  assert.deepEqual(pool([dkMain],[dkMain,kalshi]).map(x=>x.provider),['Kalshi']);
});

test('a seven-leg builder ticket can reach the minimum from verified quotes even when main lines are missing',()=>{
  const alternates=Array.from({length:7},(_,i)=>milestone(i+1));
  const eligible=jackpotProps([],alternates,{},now);
  assert.equal(eligible.length,7);
  assert.ok(eligible.every(leg=>leg.milestone===6&&leg.side==='Over'&&leg.price===-170));
  const ticket=findNbaJackpot(eligible).ticket;
  assert.equal(ticket.legs.length,7);
  assert.ok(ticket.decimal>=21);
  assert.equal(findNbaJackpot(eligible.slice(1)).ticket,null);
  const unverified={...alternates[0],quote:{...alternates[0].quote,milestone:null}};
  assert.deepEqual(jackpotProps([],[unverified],{},now),[]);
});

test('quoted plus-money alternates can form a three-leg ticket above their main line and season average',()=>{
  const rows=[propRow(1),propRow(2),propRow(3)];
  const form=[10,10,10,10,10,10,14,14,14,14];
  const alternates=rows.map(row=>({...row,form:{...row.form,season:form,last10:form,venue:form},
    quote:{...row.quote,provider:'DraftKings',line:12.5,milestone:13,over:'+180',under:null}}));
  const pool=jackpotProps(rows,alternates,{},now);
  const ticket=findNbaJackpot(pool).ticket;
  assert.equal(ticket.legs.length,3);
  assert.ok(ticket.decimal>=21);
  assert.ok(ticket.legs.every(leg=>leg.price==='+180'&&leg.line===12.5&&leg.milestone===13));
  assert.ok(ticket.legs.every(leg=>Math.abs(leg.priceChance-bookChance('+180','DraftKings'))<1e-10&&leg.basis==='DraftKings'));
  assert.ok(ticket.legs.every(leg=>Math.abs(leg.modelChance-(4+10/2.8)/20)<1e-10));
  const stale={...alternates[0],quote:{...alternates[0].quote,capturedAt:date+'T12:59Z'}};
  assert.deepEqual(jackpotProps([],[stale],{},now),[]);
});

test('the jackpot regenerates after blocking an exact leg or whole player and restores blocks after reload',t=>{
  const previous={day:S.day,route:S.route,f:S.f}, stored=new Map();
  const localStorageDescriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)}});
  t.after(()=>{
    Object.assign(S,previous);
    if(localStorageDescriptor)Object.defineProperty(globalThis,'localStorage',localStorageDescriptor);
    else delete globalThis.localStorage;
  });
  Object.assign(S,{day:date,route:{sport:'nba'},f:{}});
  const alternates=Array.from({length:8},(_,i)=>milestone(i+1));
  const last=alternates.at(-1), fanatics={...last,quote:{...last.quote,provider:'Fanatics'}};
  const render=()=>nbaJackpotPage({rows:[fanatics],alternates,logs:{}},now);
  assert.match(nbaJackpotPage({rows:[],alternates,logs:{}},now),/No current Fanatics prop quotes/);
  assert.match(render(),/8 legs/,'eight -170 legs clear the +2200 target; seven only clear +2000');
  assert.match(render(),/reference legs need Fanatics verification/);
  assert.match(render(),/No Fanatics price at the last update; about [+-]\d+ expected there/);
  assert.match(render(),/Alternative tickets/);
  const [first]=jackpotProps([],alternates,{},now);
  const shown=html=>html.split('Best estimated +2000 parlay')[1];
  assert.match(shown(render()),/Player 1 Over 5\.5 Points/);
  assert.equal(nbaJackpotAction('nbaJackpotBlockLeg',JSON.stringify([first.key,'Player 1 Over 5.5 Points'])),true);
  assert.match(render(),/Unblock Player 1 Over 5\.5 Points/);
  assert.doesNotMatch(shown(render()),/Player 1 Over/);
  S.f={};
  assert.doesNotMatch(shown(render()),/Player 1 Over/);
  nbaJackpotAction('nbaJackpotBlockPlayer','["2","Player 2"]');
  assert.match(render(),/No \+2000 ticket with at least 3 player props/);
  nbaJackpotAction('nbaJackpotUnblockLeg',first.key);
  assert.match(shown(render()),/Player 1 Over/);
  assert.doesNotMatch(shown(render()),/Player 2 Over/);
  nbaJackpotAction('nbaJackpotClear','');
  assert.doesNotMatch(render(),/Clear all blocks/);
  nbaJackpotAction('nbaJackpotBlockPlayer','["8","Player 8"]');
  const [main,fallback]=render().split('DraftKings and Kalshi reference tickets');
  assert.match(main,/Your blocks excluded every eligible Fanatics leg/);
  assert.match(fallback,/7 legs/);
  assert.doesNotMatch(fallback,/Player 8 Over/);
});

test('expired Fanatics prices keep fresh DraftKings estimates visible in a separate, reversible fallback',t=>{
  const previous={day:S.day,route:S.route,f:S.f};
  Object.assign(S,{day:date,route:{sport:'nba'},f:{['nba-jackpot-legs:'+date]:[],'nba-jackpot-players':[]}});
  t.after(()=>Object.assign(S,previous));
  const alternates=Array.from({length:9},(_,i)=>milestone(i+1));
  const anchor=alternates[0];
  // Captured 30 minutes before the DraftKings references, so it expires while they are still fresh.
  const fanatics={...anchor,quote:{...anchor.quote,provider:'Fanatics',
    capturedAt:new Date(Date.parse(anchor.quote.capturedAt)-fanaticsQuoteMaxAge+60*60000).toISOString()}};
  const render=(at,row=fanatics)=>nbaJackpotPage({rows:[row],alternates,logs:{}},at);
  const cutoff=Date.parse(fanatics.quote.capturedAt)+fanaticsQuoteMaxAge;
  assert.match(render(cutoff),/\-170 Fanatics/);
  assert.doesNotMatch(render(cutoff),/DraftKings and Kalshi reference tickets/);

  const expiredAt=cutoff+1;
  const [main,fallback]=render(expiredAt).split('DraftKings and Kalshi reference tickets');
  assert.match(main,/No current Fanatics prop quotes/);
  assert.doesNotMatch(main,/Estimated combined odds/i);
  assert.match(fallback,/These estimates use DraftKings and Kalshi prices only/);
  assert.match(fallback,/8 legs/);
  const skip=findNbaJackpot(jackpotProps([],alternates,{},expiredAt),{count:3,minimum:jackpotTarget}).tickets
    .map(ticket=>nbaJackpotTicketKey(ticket.legs));
  nbaJackpotAction('nbaJackpotNext',JSON.stringify(skip));
  const next=render(expiredAt);
  assert.match(next,/Back to top tickets/);
  const firstLegList=html=>html.match(/<ol class="parlay-pool">.*?<\/ol>/)?.[0];
  assert.notEqual(firstLegList(next),firstLegList(fallback));

  const updated={...fanatics,quote:{...fanatics.quote,capturedAt:new Date(expiredAt).toISOString()}};
  assert.match(render(expiredAt,updated),/\-170 Fanatics/);
  assert.doesNotMatch(render(expiredAt,updated),/DraftKings and Kalshi reference tickets/);
  assert.doesNotMatch(render(expiredAt,updated),/Back to top tickets/);
  assert.doesNotMatch(render(Date.parse(anchor.quote.capturedAt)+120*60000+1),/Find more reference tickets/);
});

test('game lines cannot qualify a ticket or outrank a qualifying player-prop ticket',()=>{
  const a=leg('a','a',.65,5), b=leg('b','b',.60,4.5), c=leg('c','c',.70,1.5);
  const gameLines=['Moneyline','Spread','Total'].map(stat=>leg(stat,stat,.98,10,{kind:'game',stat}));
  assert.equal(findNbaJackpot([...gameLines,a,b]).ticket,null);
  assert.deepEqual(findNbaJackpot([...gameLines,a,b,c]).ticket.legs.map(x=>x.key).sort(),['a','b','c']);
});

test('a slate where no leg passes the full checks falls back to the promo rules and the hard checks',t=>{
  const previous={day:S.day,route:S.route,f:S.f};
  Object.assign(S,{day:date,route:{sport:'nba'},f:{['nba-jackpot-legs:'+date]:[],'nba-jackpot-players':[]}});
  t.after(()=>Object.assign(S,previous));
  // A line above the season average fails "Line vs average", one of the soft checks.
  const above=i=>{const row=propRow(i);return {...row,quote:{...row.quote,line:12.5,over:'+180',under:-220}};};
  const rows=[1,2,3,4].map(above);
  assert.deepEqual(jackpotProps(rows,[],{},now).filter(x=>x.side==='Over'),[],'no Over passes the full checks');
  assert.ok(jackpotProps(rows,[],{},now).every(x=>x.side==='Under'),'Fanatics main-line Unders enter on the hard checks');
  const relaxed=jackpotProps(rows,[],{},now,[],{relaxed:true});
  assert.equal(relaxed.filter(x=>x.side==='Over').length,4);
  const html=nbaJackpotPage({rows,alternates:[],logs:{}},now);
  assert.match(html,/use only the promo rules/);
  assert.match(html,/\+180 Fanatics/);
  // Hard checks still apply in the fallback.
  const out=rows.map(row=>({...row,out:true}));
  assert.deepEqual(jackpotProps(out,[],{},now,[],{relaxed:true}),[]);
  const started={...rows[0],game:{...rows[0].game,iso:date+'T14:00Z'}};
  assert.deepEqual(jackpotProps([started],[],{},now,[],{relaxed:true}),[]);
});

test('leg prices stay from -400 to +400 when a ticket can reach +2000 that way, and widen only when none can',()=>{
  const long=leg('long','g1',.048,20), locks=[2,3,4].map(i=>leg('lock'+i,'g'+i,.97,1.03));
  const even=[5,6,7,8,9].map(i=>leg('even'+i,'g'+i,.5,1.95));
  const banded=findNbaJackpot([long,...locks,...even],{legRange:jackpotLegRange}).ticket;
  assert.ok(banded.legs.every(x=>x.decimal>=1.25&&x.decimal<=5));
  assert.ok(banded.legs.length>=4&&banded.decimal>=21);
  assert.equal(findNbaJackpot([long,...locks],{legRange:jackpotLegRange}).ticket,null);
  assert.ok(findNbaJackpot([long,...locks]).ticket.legs.some(x=>x.key==='long'));
});

test('the longshot mix takes exactly one leg from +400 to +1500 and keeps the rest inside the default range',()=>{
  const longs=[leg('l1','g1',.11,8),leg('l2','g2',.1,9)], locks=[3,4].map(i=>leg('lock'+i,'g'+i,.97,1.03));
  const mid=[5,6,7,8].map(i=>leg('mid'+i,'g'+i,.6,1.6));
  const result=findNbaJackpot([...longs,...locks,...mid],{legRange:jackpotLongshot.range,long:jackpotLongshot.long,count:5});
  assert.ok(result.tickets.length>0);
  for(const ticket of result.tickets){
    assert.equal(ticket.legs.filter(x=>x.decimal>5).length,1);
    assert.ok(ticket.legs.every(x=>x.decimal>=1.25));
    assert.ok(ticket.decimal>=21);
  }
});

test('same-game tickets can mix both teams: each team is measured on its own shared games, opponents as independent',()=>{
  const mk=(key,player,team,stat)=>leg(key,'one',.6,3.2,{player,team,date,stat,line:8.5,side:'Over'});
  const a1=mk('a1','1','ATL','Points'), a2=mk('a2','2','ATL','Rebounds'), b1=mk('b1','3','BOS','Points');
  const log=(i,team,day,v)=>['g'+team+i,day,team,'X','home',30,v,0,0,v];
  const days=Array.from({length:10},(_,i)=>'2026-11-'+String(1+i).padStart(2,'0'));
  const atl=days.map((d,i)=>log(i,'ATL',d,i<6?12:4)), bos=days.map((d,i)=>log(i,'BOS',d,i<6?12:4));
  const ticket=findNbaJackpot([a1,a2,b1],{logs:{1:atl,2:atl,3:bos},sameGame:true}).ticket;
  assert.ok(ticket,'a ticket with legs from both teams is found');
  assert.deepEqual(new Set(ticket.legs.map(x=>x.team)),new Set(['ATL','BOS']));
  const group=ticket.groups[0];
  assert.equal(group.parts.length,1);
  assert.equal(group.parts[0].team,'ATL');
  assert.equal(group.parts[0].n,10);
});

test('any injury tag keeps a player out of the Jackpot pool, because a voided leg disqualifies the entry',()=>{
  const row=propRow(1);
  assert.ok(jackpotProps([row],[],{},now).length);
  for(const tag of ['Day-To-Day','DTD','Doubtful','Questionable'])assert.deepEqual(jackpotProps([{...row,uncertain:tag}],[],{},now),[]);
});

test('the five-entry plan uses disjoint players and the entry value follows the pool rules',()=>{
  const mk=(key,game,chance,decimal)=>leg(key,game,chance,decimal,{player:key,team:'T'+key,date,stat:'Points',line:8.5,side:'Over'});
  const pool=Array.from({length:12},(_,i)=>mk('p'+i,'g'+i,.34,2.8));
  const plan=jackpotEntryPlan(pool,{entries:5});
  assert.equal(plan.tickets.length,4,'12 players make four 3-leg tickets at 2.8^3 = 21.95');
  const players=plan.tickets.flatMap(t=>t.legs.map(x=>x.player));
  assert.equal(new Set(players).size,players.length);
  const c=.34**3;
  assert.ok(Math.abs(plan.independent-(1-(1-c)**4))<1e-12);
  // All-points entries share the league-wide points swing: tickets rise and fall together, but each ticket's legs move
  // together too, so the chance at least one hits stays close to the independent figure.
  assert.ok(Math.abs(plan.anyHit/plan.independent-1)<.06);
  assert.deepEqual(plan.mix,{Points:12});
  const v=jackpotEntryValue(plan.tickets[0]);
  assert.equal(v.stake,jackpotRules.minStake);
  assert.ok(Math.abs(v.parlay-5*(c*2.8**3-1))<1e-9);
  assert.ok(Math.abs(v.shareAt(100)-c*1000)<1e-9);
  assert.ok(Math.abs(v.breakeven*-v.parlay-c*jackpotRules.pool)<1e-6);
  assert.equal(jackpotEntryValue({chance:.06,decimal:21}).breakeven,Infinity);
});

test('bothTeams keeps only tickets with legs from both sides of the game',()=>{
  // No shared-game logs here, so each team's legs sit in separate games; the rule is per ticket.
  const mk=(key,team,game,chance,decimal)=>leg(key,game,chance,decimal,{player:key,team,date,stat:'Points',line:8.5,side:'Over'});
  const pool=[mk('a1','ATL','g1',.6,3),mk('a2','ATL','g2',.6,3),mk('a3','ATL','g3',.6,3),mk('b1','BOS','g1',.5,3)];
  const ticket=findNbaJackpot(pool,{bothTeams:true}).ticket;
  assert.ok(ticket);
  assert.ok(ticket.legs.some(x=>x.team==='BOS')&&ticket.legs.some(x=>x.team==='ATL'));
  assert.equal(findNbaJackpot(pool.slice(0,3),{bothTeams:true}).ticket,null);
});

test('a ticket takes at most one leg per player, since Fanatics will not parlay two props from one player',()=>{
  const mk=(key,player,game,chance,decimal)=>leg(key,game,chance,decimal,{player,team:'T'+game,date,stat:key,line:1.5,side:'Under'});
  const pool=[mk('reb','9','g1',.6,3),mk('ast','9','g2',.6,3),mk('x','1','g3',.55,3),mk('y','2','g4',.5,3)];
  const ticket=findNbaJackpot(pool).ticket;
  assert.ok(ticket);
  assert.equal(ticket.legs.filter(x=>x.player==='9').length,1);
  assert.equal(findNbaJackpot(pool.slice(0,3)).ticket,null);
});

test('jackpot legs read each book through its measured price curve: heavy favorites and longshots are not near-free',()=>{
  const flat=p=>1/(1+Math.exp(-(Math.log(p/(1-p))-.05)));
  assert.ok(Math.abs(bookChance(-1100,'Fanatics')-1100/1200*nbaPriceRatio.Fanatics[0])<1e-12);
  assert.ok(bookChance(-1100,'Fanatics')<flat(1100/1200)-.04,'a -1100 Fanatics leg loses about 5% of its chance, not 0.5%');
  assert.ok(Math.abs(bookChance(1000,'Fanatics')-100/1100*nbaPriceRatio.Fanatics[8])<1e-12);
  assert.equal(bookChance(-110,'Some Book'),null);
});

test('matchups break near-ties only: within 2% of the best chance the strongest reads go first',()=>{
  const good={posRank:{rank:28,end:28,total:30},typeRank:{rank:27,end:27,total:30},readsFor:5,readsAgainst:1};
  const mk=(id,ctx)=>({key:id,side:'Over',line:10.5,avg:ctx?12:8,context:ctx||{posRank:{rank:2,end:2,total:30}}});
  assert.equal(matchupReads(mk('a',good)).length,4);
  assert.equal(matchupReads(mk('b')).length,0);
  const best={legs:[mk('b'),mk('c'),mk('d')],chance:.050,decimal:21};
  const close={legs:[mk('e',good),mk('f',good),mk('g')],chance:.0495,decimal:21};
  const far={legs:[mk('h',good),mk('i',good),mk('j',good)],chance:.045,decimal:21};
  const [first]=preferMatchups([best,close,far]);
  assert.equal(first.chance,.0495,'1% less likely but better matchups: preferred');
  assert.equal(first.matchupOver.chance,.050);
  assert.equal(preferMatchups([best,far])[0],best,'10% less likely: never preferred, whatever the matchups');
});

test('night effects: a one-stat set swings together night to night, while its chance at least one hits stays close to independence',()=>{
  const lg=(k,stat,side='Over')=>({key:k,stat,side,chance:.4,player:k});
  const t=(legs)=>({legs,chance:legs.reduce((a,l)=>a*l.chance,1)});
  const reb=[0,1,2,3,4].map(i=>t([lg('r'+i+'a','Rebounds'),lg('r'+i+'b','Rebounds'),lg('r'+i+'c','Rebounds')]));
  const independent=1-(1-.064)**5;
  assert.ok(Math.abs(setChance(reb)/independent-1)<.06);
  // A rebounding night 1.5 standard deviations below average sinks every rebound ticket at once.
  const bad={Rebounds:-1.5*.051}, ticketBad=(.4-1.5*.051)**3;
  assert.ok(ticketBad<.6*.064);
});

test('same-game parlays count, but the Jackpot builds cross-game first and uses same-game legs only as a fallback',()=>{
  assert.equal(jackpotRules.sameGameEligible,true);
  const log=(i,day,played)=>['past'+i,day,'ATL','BOS','home',30,played?14:6,0,0,played?7:3];
  const prior=Array.from({length:10},(_,i)=>log(i,'2026-11-'+String(1+i).padStart(2,'0'),i<5));
  const today=log(10,date,true), logs={1:[...prior,today],2:[...prior,today]};
  const one=leg('p1','one',.65,5,{player:'1',team:'ATL',date,stat:'Points',line:8.5,side:'Over'});
  const two=leg('p2','one',.65,5.5,{player:'2',team:'ATL',date,stat:'Rebounds',line:4.5,side:'Over'});
  const three=leg('p3','other',.7,2), four=leg('p4','third',.6,3);
  const cross=findNbaJackpot([one,two,three,four],{logs});
  assert.equal(new Set(cross.ticket.legs.map(l=>l.game)).size,cross.ticket.legs.length,'one leg per game when that reaches +2000');
  assert.ok(!cross.sameGameFallback);
  const small=findNbaJackpot([one,two,three],{logs});
  assert.equal(small.sameGameFallback,true);
  assert.ok(small.ticket.legs.filter(l=>l.game==='one').length===2,'small slate: same-game legs fill the ticket');
});

test('the night plan aims for +2200, prefers legs another book prices, and gives each up only to fill five entries',()=>{
  const make=(i,outside,decimal=3)=>({key:'k'+i,kind:'prop',marketKey:'m'+i,game:'g'+i,player:'p'+i,team:'A',stat:['Points','Assists','Threes','Rebounds'][i%4],side:'Over',line:4.5,provider:'Fanatics',
    price:Math.round((decimal-1)*100),decimal,bookDecimal:decimal,chance:.93/decimal,outside,reasons:[],context:{}});
  // Three legs at 3.0 pay 27, over the target. Fifteen checked legs fill five entries, so no unchecked leg is needed.
  const checked=Array.from({length:15},(_,i)=>make(i,true)), unchecked=Array.from({length:15},(_,i)=>({...make(i+20,false),chance:.34}));
  const full=nightPlan([...checked,...unchecked],{requiredBook:'Fanatics'});
  assert.equal(full.tickets.length,5);
  assert.ok(full.tickets.every(t=>t.decimal>=jackpotTarget&&t.legs.every(l=>l.outside)));
  assert.equal(nightPlan([...checked.slice(0,6),...unchecked],{requiredBook:'Fanatics'}).tickets.length,5,'unchecked legs fill the night');
  // Three legs at 2.8 pay 21.95: over the promo minimum, under the target. They still count when nothing better exists.
  const short=nightPlan(Array.from({length:3},(_,i)=>make(i,true,2.8)),{requiredBook:'Fanatics'});
  assert.equal(short.tickets.length,1);assert.ok(short.tickets[0].decimal<jackpotTarget);
});
test('a Fanatics price older than 90 minutes is not used',()=>{assert.equal(fanaticsQuoteMaxAge,90*60000);});
