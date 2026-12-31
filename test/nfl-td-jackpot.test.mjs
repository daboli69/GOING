import test from 'node:test';
import {marketChance,marketMargin} from '../site/market-chance.mjs';
import assert from 'node:assert/strict';
import {findJackpotTickets,jackpotCandidates,jackpotLegKey,jackpotLegs,jackpotPrice,makeJackpotTicket,jackpotReplacements,jackpotTicketKey,jackpotBeforeKickoff,jackpotSlates,tdDefenseProfile} from '../site/nfl-td-jackpot.mjs';

import {tdBoardData} from '../site/nfl.mjs';
import {checkPrices,live,tdJackpotAction,tdJackpotPage,withLive} from '../site/nfl-td-jackpot-page.mjs';
import {drawTicket} from '../site/bet-slip.mjs';
import {fitTdCoScoring} from '../site/nfl-td-jackpot-estimates.mjs';
import {sameGameChance} from '../site/nfl-td-joint.mjs';
import {current as S} from '../site/ui.mjs';

const jackpotTickets=(rows,source)=>findJackpotTickets(jackpotLegs(rows,source),{minimumOdds:2000});
const now=Date.parse('2026-11-21T18:00Z');
const priceFor=p=>p>=.5?String(-Math.round(100*p/(1-p))):'+'+Math.round(100*(1-p)/p);
const sunday={id:'2026_11_BUF_MIA',date:'2026-11-22',time:'20:20',a:'BUF',h:'MIA'};
const row=(id,game=sunday,anytime=.3)=>({id,p:{name:'Player '+id},team:game.a,game,anytime});
const fixture=(id)=>({...sunday,id,a:'Away '+id,h:'Home '+id});
const quote=(p,patch={})=>({date:p.game.date,a:p.game.a,h:p.game.h,player:p.p.name,market:'Anytime TD',line:.5,
  over:'+200',provider:'Kalshi',capturedAt:'2026-11-21T17:30Z',...patch});

test('jackpot uses Eastern Sunday before kickoff and excludes inactive or closed games',()=>{
  assert.ok(jackpotBeforeKickoff(sunday,now)); // Sunday night kickoff falls on Monday UTC.
  assert.equal(jackpotBeforeKickoff(sunday,Date.parse('2026-11-23T01:20Z')),false);
  assert.equal(jackpotBeforeKickoff({...sunday,date:'2026-11-23'},now),false);
  assert.equal(jackpotBeforeKickoff({...sunday,status:'Postponed'},now),false);
  const rows=jackpotCandidates([row('a'),{...row('b'),status:'Out'},{...row('c'),status:'Questionable'}],[],{},now);
  assert.deepEqual(rows.map(x=>x.id),['a','c']);
});

const thanksgiving=[
  {id:'2026_12_CHI_DET',date:'2026-11-26',time:'13:00',a:'CHI',h:'DET'},
  {id:'2026_12_PHI_DAL',date:'2026-11-26',time:'16:30',a:'PHI',h:'DAL'},
  {id:'2026_12_KC_BUF',date:'2026-11-26',time:'20:20',a:'KC',h:'BUF'}
];
const beforeThanksgiving=Date.parse('2026-11-25T18:00Z');
const thursdayQuote=(p,i)=>quote(p,{over:i===2?'+175':'+100',capturedAt:'2026-11-25T17:30Z'});

test('Thursday includes all three Thanksgiving games and uses Eastern kickoff boundaries',()=>{
  const thursday=thanksgiving.map((game,i)=>row('thursday'+i,game));
  const sundayRow=row('sunday',{...sunday,date:'2026-11-29'});
  const fridayRow=row('friday',{...sunday,date:'2026-11-27'});
  const rows=[...thursday,sundayRow,fridayRow];
  assert.deepEqual(jackpotCandidates(rows,[],{},beforeThanksgiving,'Thursday').map(r=>r.id),thursday.map(r=>r.id));
  assert.deepEqual(jackpotCandidates(rows,[],{},beforeThanksgiving).map(r=>r.id),['sunday']);
  const thursdayNightInUtc=Date.parse('2026-11-27T01:20Z');
  assert.equal(jackpotBeforeKickoff(thanksgiving[2],thursdayNightInUtc-1,'Thursday'),true);
  assert.equal(jackpotBeforeKickoff(thanksgiving[2],thursdayNightInUtc,'Thursday'),false);
  assert.equal(jackpotBeforeKickoff({...thanksgiving[0],status:'Postponed'},beforeThanksgiving,'Thursday'),false);
  const quotes=thursday.map(thursdayQuote);
  const candidates=jackpotCandidates(rows,quotes,{},beforeThanksgiving,'Thursday');
  const eligible=jackpotLegs(candidates,'reference');
  const {minimumOdds}=jackpotSlates.Thursday;
  assert.equal(minimumOdds,1000);
  const [ticket]=findJackpotTickets(eligible,{minimumOdds});
  assert.equal(ticket.decimal,11);
  assert.equal(jackpotSlates.Sunday.minimumOdds,1000);
  assert.equal(findJackpotTickets(eligible,{minimumOdds:2000}).length,0);
  assert.equal(findJackpotTickets(eligible.slice(1),{minimumOdds}).length,0);
  assert.equal(jackpotLegs(candidates,'fanatics').length,0);
  const substitutes=[{...row('replacement',thanksgiving[2]),reference:{over:'+175'}},
    {...row('below',thanksgiving[2]),reference:{over:'+174'}}];
  const original=ticket.legs.find(leg=>leg.row.game.id===thanksgiving[2].id);
  const replacements=jackpotReplacements(ticket,jackpotLegKey(original),jackpotLegs(substitutes,'reference'),minimumOdds);
  assert.deepEqual(replacements.map(x=>x.leg.row.id),['replacement']);
});

test('the jackpot page switches days without mixing drafts and labels Thursday as research',t=>{
  t.mock.method(Date,'now',()=>beforeThanksgiving);
  const old={...S};
  const thursday=thanksgiving.map((game,i)=>({...row('thursday'+i,game),counts:{},opp:game.h}));
  const other={...row('sunday',{...sunday,date:'2026-11-29'}),counts:{},opp:'MIA'};
  const quotes=thursday.map(thursdayQuote);
  try{
    Object.assign(S,{year:2026,week:12,route:{sport:'nfl'},f:{jackpotDay:'Thursday'},odds:quotes,data:{schedule:[]},tdLog:null});
    const html=tdJackpotPage({rows:[...thursday,other]});
    assert.match(html,/value="Thursday" selected/);
    assert.match(html,/Top Thursday TD parlays/);
    assert.match(html,/Thursday scorers/);
    assert.doesNotMatch(html,/Player sunday/);
    assert.match(html,/\+1000 projected odds/);
    const draft=S.f.jackpotState.slates.Thursday;
    S.f.jackpotDay='Sunday';
    const sundayPage=tdJackpotPage({rows:[...thursday,other]});
    assert.match(sundayPage,/combined odds of \+1000 or higher/);
    assert.match(sundayPage,/Building a ticket requires three pregame Sunday games/);
    assert.match(sundayPage,/Player sunday/);
    assert.doesNotMatch(sundayPage,/Player thursday/);
    S.f.jackpotDay='Thursday';
    assert.match(tdJackpotPage({rows:thursday}),/\+1000 projected odds/);
    assert.equal(S.f.jackpotState.slates.Thursday,draft);
    assert.equal(tdJackpotAction('tdJackpotRegenerate','["thursday"]',{rows:thursday}),true);
    assert.match(tdJackpotPage({rows:thursday}),/player rules and \+1000 minimum/);
  }finally{Object.assign(S,old);}
});

test('Thursday ranks every supported format by estimated hit chance at the +1000 reference floor',()=>{
  const candidates=Array.from({length:9},(_,i)=>({...row(String(i),thanksgiving[Math.floor(i/3)],.72-i*.06),
    reference:{over:priceFor(.72-i*.06),yes:.35}}));
  const coScoring={games:20,factors:{'2 team':1.10,'3 team':1.15}};
  const pool=jackpotLegs(candidates,'reference',{exactAsk:true});
  const picks=findJackpotTickets(pool,{minimumOdds:1000,coScoring,limit:100});
  assert.deepEqual(new Set(picks.map(t=>t.format)),new Set(['SGP','SGPx','One per game']));
  assert.ok(picks.every((t,i)=>t.decimal>=11&&(!i||picks[i-1].chance>=t.chance)));
  // Three teammates split TDs, so a ticket across games now outranks the same-team SGP.
  assert.notEqual(picks[0].format,'SGP');
  // Same-game chances come from the joint TD model: three teammates split TDs, so the chance falls below the product
  // and the payout stays at the reference price.
  const chances=[.72,.66,.60].map(x=>marketChance(priceFor(x),marketMargin.nflTd)),g=pool[0].row.game;
  const modeled=sameGameChance(chances.map(chance=>({team:g.a,chance})),[g.a,g.h],{});
  const sgp=makeJackpotTicket(pool.slice(0,3),1000,coScoring);
  assert.ok(Math.abs(sgp.chance-modeled)<1e-12);
  assert.ok(sgp.chance<chances.reduce((p,x)=>p*x,1));
  assert.ok(Math.abs(sgp.decimal-1/.35**3)<1e-12);
  // Without both teams the fitted factors still apply.
  const loose=pool.slice(0,3).map(leg=>({...leg,row:{...leg.row,game:{...leg.row.game,a:undefined,h:undefined}}}));
  const split=makeJackpotTicket(loose,1000,{factors:{'3 team':.8}}),plain=makeJackpotTicket(loose,1000,{factors:{'3 team':1}});
  assert.ok(Math.abs(split.chance-.8*plain.chance)<1e-12);
  assert.ok(Math.abs(split.decimal-plain.decimal)<1e-12);
  assert.equal(makeJackpotTicket([pool[0],pool[0],pool[1]],1000,coScoring),null);

  const unplaced=leg=>({...leg,row:{...leg.row,game:{...leg.row.game,a:undefined,h:undefined}}});
  const nearCut=[{...unplaced(pool[0]),decimal:1/.4},{...unplaced(pool[1]),decimal:1/.4},{...pool[3],decimal:1/.55}];
  assert.ok(makeJackpotTicket(nearCut,1000,{factors:{'2 team':1}}));
  assert.equal(makeJackpotTicket(nearCut,1000,coScoring),null); // Positive dependence shortens the payout.
  assert.equal(makeJackpotTicket(nearCut,1000,{factors:{}}),null);
  // With both teams known, teammates split TDs: no payout cut, and the pair's chance falls below the product.
  const placed=makeJackpotTicket([{...pool[0],decimal:1/.4},{...pool[1],decimal:1/.4},{...pool[3],decimal:1/.55}],1000,coScoring);
  assert.ok(placed&&Math.abs(placed.decimal-1/(.4*.4*.55))<1e-9);
  assert.ok(makeJackpotTicket([pool[0],pool[3],pool[6]],1000,{factors:{}}));
});

function priorBoard(i){
  const date='2026-11-'+String(12+i).padStart(2,'0');
  return {game:'prior-'+i,date,a:'CHI',h:'DET',tip:date+'T18:00Z',capturedAt:date+'T17:00Z',graded:date+'T22:00Z',
    players:['a','b','c','d'].map((id,j)=>[id,id,j<3?'CHI':'DET','RB',.3]),tds:i%2?[]:['a','b','c','d']};
}

test('the joint scoring fit excludes same-day, late and ungraded forecasts and shrinks co-hits',()=>{
  const valid=Array.from({length:10},(_,i)=>priorBoard(i));
  const extra=[{...priorBoard(0),game:'late',capturedAt:'2026-11-12T19:00Z'},
    {...priorBoard(0),game:'not-graded',graded:null},{...priorBoard(0),game:'same-day',date:'2026-11-22'}];
  const fit=fitTdCoScoring([...valid,...extra],'2026-11-22',beforeThanksgiving);
  assert.equal(fit.games,10);
  assert.ok(fit.factors['2 team']>1&&fit.factors['2 team']<1.1);
  assert.ok(fit.factors['3 mixed']>1&&fit.factors['3 mixed']<1.1);
  assert.deepEqual(fitTdCoScoring(valid.slice(0,3),'2026-11-22',beforeThanksgiving).factors,{});
});

test('Thursday renders one automatic board without game, format or manual price fields',t=>{
  t.mock.method(Date,'now',()=>beforeThanksgiving);
  const old={...S};
  const rows=Array.from({length:9},(_,i)=>{
    const game=thanksgiving[Math.floor(i/3)];
    return {...row('scorer'+i,game,.72-i*.06),counts:{},opp:game.h};
  });
  const quotes=rows.map(p=>quote(p,{over:priceFor(p.anytime),yes:.35,capturedAt:'2026-11-25T17:30Z'}));
  try{
    Object.assign(S,{year:2026,week:12,route:{sport:'nfl'},f:{jackpotDay:'Thursday'},odds:quotes,data:{schedule:[]},
      tdLog:{live:Array.from({length:10},(_,i)=>priorBoard(i))}});
    const html=tdJackpotPage({rows});
    const tickets=markup=>markup.split('Top Thursday TD parlays')[1].split('Thursday scorers')[0];
    assert.match(tickets(html),/projected odds · SGP/);
    assert.match(tickets(html),/estimated chance all three score/);
    assert.match(tickets(html),/Scorer0/i);
    assert.doesNotMatch(html,/data-field="jackpotPrice:|jackpotSlipPrice|jackpotFormat|jackpotGame/);
    S.odds=quotes.slice(1);
    assert.doesNotMatch(tickets(tdJackpotPage({rows})),/Scorer0/i); // A withdrawn quote removes the leg without regenerating.
    S.f.jackpotDay='Sunday';
    const sunday=rows.slice(0,3).map((r,i)=>({...r,game:{...thanksgiving[i],date:'2026-11-29'}}));
    assert.match(tdJackpotPage({rows:sunday}),/Fanatics price for/);
    assert.equal(tdJackpotAction('tdJackpotRegenerate','["thursday"]',{rows:sunday}),false);
  }finally{Object.assign(S,old);}
});

test('source prices require the exact fixture, timestamp and anytime scoring line',()=>{
  const p=row('a');
  const bad=[quote(p,{capturedAt:'2026-11-21T15:30Z'}),quote(p,{capturedAt:'2026-11-21T18:01Z'}),
    quote(p,{h:'NYJ'}),quote(p,{id:'wrong'}),quote(p,{line:1.5}),quote(p,{market:'First TD'})];
  let [candidate]=jackpotCandidates([p],bad,{},now);
  assert.equal(candidate.reference,null);
  assert.equal(candidate.fanatics,null);
  [candidate]=jackpotCandidates([p],[quote(p),quote(p,{provider:'Fanatics Sportsbook',over:'+175'})],{},now);
  assert.equal(candidate.reference.over,'+200');
  assert.equal(candidate.fanatics.over,'+175');
  [candidate]=jackpotCandidates([p],[quote(p)],{[p.game.id+'|a']:'+240'},now);
  assert.deepEqual(candidate.fanatics,{over:240,entered:true});
  const collision={...p,id:'other'};
  assert.ok(jackpotCandidates([p,collision],[quote(p)],{},now).every(r=>r.reference==null));
  const exact=jackpotCandidates([p,collision],[quote(p,{id:p.id})],{},now);
  assert.equal(exact.find(r=>r.id===p.id).reference.over,'+200');
  assert.equal(jackpotPrice('200oops'),null);
  assert.equal(jackpotPrice('+99'),null);
});

test('tickets take exactly three unique players and games, clear +2000 and never mix sources',()=>{
  const odds=(p,over)=>({...p,fanatics:{over}});
  const picks=[
    odds(row('a',fixture('1'),.5),'+200'),
    odds(row('same game',fixture('1'),.9),'+1000'),
    odds(row('b',fixture('2')),'+100'),
    odds(row('c',fixture('3')),'+250'),
    {...row('ref',fixture('4')),reference:{over:'+1000'}},
    {...odds(row('questionable',fixture('5'),.9),'+1000'),status:'Questionable'}
  ];
  const tickets=jackpotTickets(picks,'fanatics');
  assert.deepEqual(tickets.map(t=>t.legs.map(l=>l.row.id)),[['same game','b','c'],['a','b','c']]);
  assert.equal(tickets[1].decimal,21);
  assert.equal(jackpotTickets([picks[0],picks[2],odds(row('c',fixture('3')),'+249')],'fanatics').length,0);
  assert.equal(jackpotTickets([picks[0],picks[2],odds(row('a',fixture('3')),'+250')],'fanatics').length,0);
  assert.equal(jackpotTickets(picks,'reference').length,0);
});

test('defensive weakness counts only earlier completed offensive TDs and keeps receiving roles distinct',()=>{
  const g={...sunday,week:10,sa:14,sh:0};
  const old={...g,id:'2026_09_BUF_MIA',week:9},older={...old,id:'2026_08_BUF_MIA',week:8};
  const upcoming={...g,id:'2026_12_BUF_MIA',week:12};
  const td=(t,type,yards,id,defense=false)=>Object.assign([],{0:t,1:type,3:yards,8:t,9:id,22:defense});
  const plays=[td('BUF','pass',12,'1'),td('BUF','run',5,'2'),td('BUF','run',4,'2',true)];
  const {teams,ranked}=tdDefenseProfile([g,old,older,upcoming],{[g.id]:plays,[old.id]:plays,[older.id]:plays,[upcoming.id]:plays},{1:['Receiver','TE'],2:['Runner','RB']},2026,11);
  assert.equal(ranked,2);
  const allowed=teams.get('MIA');
  assert.equal(allowed.games,3);
  assert.deepEqual(allowed.counts,{rush:3,goalLine:3,pass:3,redZonePass:3,RB:0,WR:0,TE:3});
  assert.equal(allowed.metrics.TE.rank,1);
  assert.equal(teams.get('BUF').counts.pass,0);
});

test('blocking and regeneration exclude players or existing combinations from both price pools',()=>{
  const players=['a','b','c','d','e'].map(id=>({...row(id,fixture(id)),fanatics:{over:'+200'},reference:{over:'+200'}}));
  const prefs={blocked:new Set(['a'])};
  for(const source of ['fanatics','reference']){
    const pool=jackpotLegs(players,source,prefs);
    const initial=findJackpotTickets(pool,{limit:1});
    const keys=new Set(initial.map(t=>jackpotTicketKey(t.legs)));
    const newTickets=findJackpotTickets(pool,{skip:keys});
    assert.equal(newTickets.length,3);
    for(const ticket of newTickets){
      assert.ok(!keys.has(jackpotTicketKey(ticket.legs)));
      assert.ok(ticket.legs.every(leg=>leg.row.id!=='a'));
    }
  }
});

test('swap keeps two legs and only offers eligible players that preserve +2000',()=>{
  const p=(id,game,over,chance,status)=>({...row(id,fixture(game),chance),status,fanatics:{over}});
  const rows=[p('a','1',200,.7),p('b','2',200,.6),p('c','3',200,.5),p('value','4',250,.4),
    p('cheap','5',100,.4),p('same-game','2',250,.4),p('doubtful','6',250,.4,'Doubtful'),p('questionable','7',250,.4,'Questionable')];
  const pool=jackpotLegs(rows,'fanatics');
  const [ticket]=findJackpotTickets(pool,{minimumOdds:2000});
  const old=jackpotLegKey(ticket.legs[2]);
  const choices=jackpotReplacements(ticket,old,pool,2000);
  assert.deepEqual(choices.map(({leg,ticket})=>[leg.row.id,ticket.legs.map(l=>l.row.id)]),[['value',['a','b','value']]]);
  assert.equal(jackpotReplacements(ticket,old,jackpotLegs(rows,'fanatics',{minimum:.45}),2000).length,0);
  const optIn=jackpotLegs(rows,'fanatics',{questionable:true});
  assert.ok(optIn.some(leg=>leg.row.id==='questionable'));
  assert.ok(!optIn.some(leg=>leg.row.id==='doubtful'));
});

test('TD Board gives the remaining rushers a larger share when official inactives override general injuries',()=>{
  const previous={...S};
  try{
    const team=sunday.a;
    const rush=(id,td=false)=>Object.assign([],{0:team,1:'run',3:3,6:1,7:'Touchdown',8:td?team:null,9:td?id:null,12:id});
    const past={...sunday,id:'2026_10_BUF_MIA',week:10,date:'2026-11-15',sa:20,sh:7};
    Object.assign(S,{route:{sport:'nfl'},year:2026,week:11,f:{},games:[{...sunday,total:45,spread:0}],extra:null,
      odds:[],models:null,weather:null,data:{
        schedule:[past],events:{[past.id]:[rush('starter'),rush('starter',true),rush('backup')]},
        players:{starter:['Lead Back','RB'],backup:['Backup Back','RB']}
      },
      injuries:{'Buffalo Bills':[{name:'Lead Back',status:'Questionable'}]},
      nflAvailability:null
    });
    const before=tdBoardData().rows.find(r=>r.id==='backup');
    assert.equal(before.jackpotModel,before.anytime,'the Jackpot’s test keeps the number it began with');
    S.nflAvailability={games:{[sunday.id]:{BUF:[{name:'Lead Back',status:'Inactive'}]}}};
    const refreshed=tdBoardData().rows;
    const after=refreshed.find(r=>r.id==='backup');
    assert.ok(!refreshed.some(r=>r.id==='starter'));
    assert.ok(after.anytime>before.anytime);
    assert.deepEqual(after.availability.missing.map(x=>x.name),['Lead Back']);
    assert.equal(after.availability.inactivesPosted,true);
  }finally{Object.assign(S,previous);}
});

test('ticket sets spread players across tickets and the set chance matches inclusion and exclusion',async()=>{
  const {pickJackpotSet,jackpotSetChance,jackpotExposure}=await import('../site/nfl-td-jackpot.mjs');
  // Six games, three players each, with chances falling from 45% to 19%.
  const pool=Array.from({length:18},(_,i)=>{
    const game=fixture('g'+(i%6)),chance=.45-.015*i;
    return {row:{...row('p'+i,game),anytime:chance},price:Number(priceFor(chance*.8)),decimal:1/(chance*.8),chance,basis:'market'};
  }).sort((a,b)=>b.chance-a.chance);
  const old=findJackpotTickets(pool,{limit:4,minimumOdds:2000});
  const set=pickJackpotSet(pool,{limit:4,minimumOdds:2000});
  assert.equal(set.length,4);
  assert.ok(Math.max(...jackpotExposure(set).values())<=2);
  assert.ok(jackpotExposure(set).size>jackpotExposure(old).size);
  assert.ok(jackpotSetChance(set)>jackpotSetChance(old));
  assert.deepEqual(jackpotTicketKey(set[0].legs),jackpotTicketKey(old[0].legs)); // The first ticket is still the likeliest.
  // Two tickets sharing two legs: P(A or B) = P(A)+P(B)-P(all four legs).
  const [a,b,c,d]=pool.filter((_,i)=>i<4&&i!==3).concat(pool[9]).map(leg=>leg);
  const t1={legs:[a,b,c],chance:a.chance*b.chance*c.chance},t2={legs:[a,b,d],chance:a.chance*b.chance*d.chance};
  assert.ok(Math.abs(jackpotSetChance([t1,t2])-(t1.chance+t2.chance-a.chance*b.chance*c.chance*d.chance))<1e-12);
  const single=pickJackpotSet(pool,{limit:4,minimumOdds:2000,maxPerPlayer:1});
  assert.equal(jackpotExposure(single).size,12);
  const kept=[set[0]],rest=pickJackpotSet(pool,{limit:3,minimumOdds:2000,kept});
  assert.ok(rest.every(t=>jackpotTicketKey(t.legs)!==jackpotTicketKey(set[0].legs)));
  assert.ok(Math.max(...jackpotExposure([...kept,...rest]).values())<=2);
});

test('players with no Kalshi price use the TD model with about half the odds',async()=>{
  const {tdChance,noMarketChance}=await import('../site/nfl-td-jackpot.mjs');
  const odds=p=>p/(1-p);
  assert.ok(Math.abs(odds(noMarketChance(.2))/odds(.2)-Math.exp(-.7))<1e-12);
  assert.deepEqual(tdChance({anytime:.2}),{chance:noMarketChance(.2),basis:'model'});
  assert.equal(tdChance({anytime:.2,reference:{over:'+300'}}).basis,'market');
});

import {estimatedFanaticsDecimal} from '../site/nba-jackpot-players.mjs';
test('Sunday Kalshi suggestions count each leg at its expected Fanatics price so tickets still reach +1000 there',()=>{
  const mk=(id,g,over)=>({id,p:{name:'P'+id},team:'A',opp:'B',game:{id:g},reference:{over},anytime:.3});
  const rows=[mk(1,'g1','+150'),mk(2,'g2','+150'),mk(3,'g3','+150')];
  const plain=jackpotLegs(rows,'reference'), fan=jackpotLegs(rows,'reference',{asFanatics:true});
  assert.equal(plain[0].decimal,2.5);
  assert.ok(fan[0].decimal<plain[0].decimal&&Math.abs(fan[0].decimal-estimatedFanaticsDecimal(fan[0].chance))<1e-12);
  assert.equal(fan[0].kalshiDecimal,2.5);
  // 2.5^3 = 15.6 at Kalshi clears +1000; at the expected Fanatics price it must still clear it to be suggested.
  const [t]=findJackpotTickets(fan,{minimumOdds:1000});
  assert.ok(!t||t.decimal>=11);
});

test('Fanatics tickets follow the prices Fanatics has now, and a price nobody could confirm stays as saved',async()=>{
  const game=i=>({id:'g'+i,a:'CHI',h:'DET',date:'2026-11-22'}), rows=[1,2,3,4].map(i=>({id:'p'+i,p:{name:'Player '+i},game:game(i),fanatics:{over:'+150'}}));
  rows[3].fanatics.entered=true;
  const unsaved={...rows[0],id:'p9',fanatics:null};   // no saved list: the live price is enough
  try{
    await checkPrices(rows,{read:async()=>[{f:120,d:130},{f:null,d:100},null,{f:200,d:null}],now:()=>1000});
    assert.deepEqual(withLive(rows,2000).map(r=>r.fanatics&&Number(r.fanatics.over)),[120,null,150,150]);   // moved, gone, no answer, typed by the visitor
    assert.deepEqual(withLive(rows,1000+6*60000).map(r=>Number(r.fanatics.over)),[150,150,150,150]);   // old answers are not used
    await checkPrices([unsaved],{read:async()=>[{f:-155,d:null}],now:()=>1000});
    assert.equal(withLive([unsaved],2000)[0].fanatics.over,-155);
    await checkPrices(rows,{read:async()=>[null,null,null,null]});
    assert.equal(live.failed,true);
  }finally{live.by.clear();Object.assign(live,{at:null,tried:0,failed:false});}
});

test('a Fanatics ticket says on a computer that its slip only opens on a phone',()=>{
  const ticket={legs:[{label:'A'}],books:['f','d'],name:'parlay'}, replies=[{f:[100,'1','2','3'],d:[100,'x',null,'4'],g:'g'}];
  assert.equal(drawTicket(ticket,replies,0,true).match(/On a computer, Fanatics/g).length,1);
  assert.doesNotMatch(drawTicket(ticket,replies,0,false),/On a computer/);
});
