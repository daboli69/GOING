import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultGoalCents,editLadderBalance,ladderFightGrade,ladderGrade,ladderOptions,ladderParlayGrade,ladderPace,
  ladderStatus,ladderTracker,lastLadderPick,parseLadderAmount,restartLadder,saveLadderPick,startCents,ladderPickId,
  alternateLadderPace,alternateStart,alternateStartCents,alternateDeadline
} from '../site/christmas-ladder-core.mjs';
import {ladderBoardProps,ladderNbaAlternateQuotes,ladderNbaMainLegs,ladderSuggestionProps,propEvidence,screenedLadderProps} from '../site/christmas-ladder-alts.mjs';
import {ladderAction,ladderPage,refreshLadderResult,saveLadderAmount,saveLadderOdds,saveLadderRestart,saveLadderResult} from '../site/christmas-ladder.mjs';
import {current as S} from '../site/ui.mjs';
import {fanaticsMoneylines,fanaticsPlayerProps} from '../scripts/capture-ladder-fanatics.mjs';

const now=Date.parse('2026-12-01T18:00:00Z'), day='2026-12-01';
const iso='2026-12-02T00:00:00Z', id='401910061';
const book=(home,away,name='Fanatics')=>({name,home,away});
const matchup=(books,gameID=id,start=iso)=>({id:gameID,a:'WSH',h:'CHA',aId:'27',hId:'30',iso:start,books,exchanges:[]});
const market=(games,age=0)=>({checked:new Date(now-age).toISOString(),through:'2026-12-02',games});
const snapshot=games=>({nba:{market:market(games)}});
const grade=(pick,name='STATUS_FINAL',completed=true,away='100',home='110')=>({
  header:{id:pick.id,competitions:[{id:pick.id,status:{type:{name,completed}},competitors:[
    {homeAway:'home',team:{id:pick.hId},score:home},
    {homeAway:'away',team:{id:pick.aId},score:away}
  ]}]}
});

test('the Ladder explains expired NBA quotes and keeps eligibility help collapsed',()=>{
  const leg={sport:'nba',provider:'Fanatics',iso,price:-90};
  const data=checked=>({inputs:{},alternates:{date:day,legs:[{...leg,checked:new Date(checked).toISOString()}]}});
  const expired=ladderPage(data(now-46*60000),now);
  assert.match(expired,/NBA player prop quotes last checked at .* Waiting for fresh prices/);
  assert.match(expired,/<details class="subtle christmas-method"><summary>How picks qualify/);
  assert.doesNotMatch(ladderPage(data(now-10*60000),now),/Waiting for fresh prices/);
});

test('pace adapts to skipped days and the Christmas Day winner must reach the target',()=>{
  const first=ladderPace(day,startCents);
  assert.equal(first.days,25);
  assert.ok(ladderPace('2026-12-02',startCents).multiple>first.multiple);
  assert.deepEqual(ladderPace('2026-12-25',500000),{days:1,multiple:2});
  const christmas=Date.parse('2026-12-25T18:00:00Z');
  const m={checked:new Date(christmas).toISOString(),through:'2026-12-25',
    games:[matchup([book(-110,-110)],id,'2026-12-25T20:00:00Z')]};
  const options=ladderOptions({nba:{market:m}},'2026-12-25',500000,christmas);
  assert.ok(options.every(o=>!o.onPace&&o.payout<defaultGoalCents));
  assert.equal(ladderPace('2026-12-26',startCents).days,0);
});

test('a custom payout target changes the pace, ranked picks and reached state',()=>{
  const favorite=matchup([book(-390,330)],'1');
  const contender=matchup([book(-275,245)]);
  const source=snapshot([favorite,contender]);
  const goal=parseLadderAmount('5000.00');
  assert.equal(goal,500000);
  assert.equal(ladderOptions(source,day,startCents,now,2000000)[0].id,id);
  const [best]=ladderOptions(source,day,startCents,now,goal);
  assert.equal(best.id,'1');
  assert.equal(best.onPace,true);
  assert.ok(ladderPace(day,startCents,goal).multiple<ladderPace(day,startCents).multiple);
  assert.deepEqual(ladderOptions(source,day,startCents,now,startCents),[]);
  assert.equal(saveLadderPick([],best,now,startCents),null);
  assert.equal(saveLadderPick([],best,now,goal)[0].stake,startCents);
});

test('the target and balance accept dollar amounts to the cent, including a zero balance',()=>{
  assert.equal(parseLadderAmount('5000.25'),500025);
  assert.equal(parseLadderAmount('0.01'),1);
  assert.equal(parseLadderAmount('0',{allowZero:true}),0);
  for(const amount of ['', '0', '-25', '42.125', 'Infinity', '99999999999999999'])
    assert.equal(parseLadderAmount(amount),null);
});

test('balance edits rerank the slate and preserve prior and pending picks',()=>{
  const source=snapshot([matchup([book(-390,330)],'1'),matchup([book(-275,245)])]);
  assert.equal(ladderOptions(source,day,startCents,now,2000000)[0].price,-275);
  const opened=editLadderBalance([],10000,now);
  assert.equal(lastLadderPick(opened),undefined);
  const {balance}=ladderStatus(opened);
  const [option]=ladderOptions(source,day,balance,now);
  assert.equal(option.price,-390);
  const saved=saveLadderPick(opened,option,now);
  assert.equal(saved.at(-1).stake,10000);
  assert.equal(editLadderBalance(saved,15000,now),null);
  const won=[opened[0],{...saved[1],result:'won'}];
  const edited=editLadderBalance(won,15000,now);
  assert.equal(lastLadderPick(edited).payout,12564);
  assert.equal(ladderStatus(edited).balance,15000);
  assert.equal(saveLadderPick(edited,option,now),null);
});

test('NBA picks require Fanatics and other leagues accept other sportsbooks',()=>{
  const tooShort=matchup([book(-650,470)],'1');
  const game=matchup([book(-275,245,'Fanatics Sportsbook'),book(-260,236,'DraftKings')]);
  const nonFanatics=matchup([book(-140,125,'DraftKings')],'2');
  const nflBook=matchup([book(-120,102,'DraftKings'),book(-125,105,'FanDuel')],'3');
  const options=ladderOptions({...snapshot([tooShort,game,nonFanatics]),nfl:{market:market([nflBook])}},
    day,startCents,now);
  const [best]=options;
  assert.equal(best.id,id);
  assert.equal(best.side,'home');
  assert.equal(best.price,-275);
  assert.equal(best.book,'Fanatics');
  assert.equal(best.onPace,true);
  const fair=(h,a)=>(-h/(100-h))/((-h/(100-h))+(100/(100+a)));
  assert.ok(Math.abs(best.probability-fair(-275,245))<1e-12);
  assert.ok(!options.some(x=>x.id==='1'&&x.side==='home'));
  assert.ok(options.some(x=>x.sport==='nfl'&&x.book==='DraftKings'&&x.price===-120));
  assert.ok(options.filter(x=>x.sport==='nba').every(x=>x.id!=='2'&&x.book==='Fanatics'));
});

test('stale, one-sided, in-play and wrong-date markets do not produce bets',()=>{
  const books=[book(-260,220)];
  const games=[matchup([book(-260,null)],'1'),matchup(books,'2',new Date(now).toISOString()),
    matchup(books,'3','2026-12-02T06:00:00Z')];
  assert.deepEqual(ladderOptions(snapshot(games),day,startCents,now),[]);
  assert.deepEqual(ladderOptions({nba:{market:market([matchup(books)],46*60000)}},day,startCents,now),[]);
});

test('the dedicated NBA capture joins ESPN IDs and keeps only current paired Fanatics moneylines',()=>{
  const slate=[{...matchup([]),status:'FUT'}];
  const checked=new Date(now-60000).toISOString(), expired=new Date(now-21*60000).toISOString();
  const event=(home=-240,away=192,last_update=checked,extra={})=>({id:77,home_team:'Charlotte Hornets',away_team:'Washington Wizards',commence_time:iso,live:false,
    bookmakers:[['fanatics',home],['draftkings',-205]].map(([key,price])=>({key,markets:[{key:'h2h',last_update,outcomes:[{name:'Charlotte Hornets',price},
      ...(away==null?[]:[{name:'Washington Wizards',price:away}])]}]})),...extra});
  const games=fanaticsMoneylines(slate,[event()],now);
  const input={nba:{market:market([matchup([book(-205,175,'DraftKings')])]),fanatics:market(games)}};
  const [option]=ladderOptions(input,day,startCents,now);
  assert.equal(option.id,id);
  assert.equal(option.price,-240);
  assert.equal(option.checked,checked);
  assert.equal(saveLadderPick([],{...option,book:'DraftKings'},now),null);
  assert.deepEqual(fanaticsMoneylines(slate,[event(-240,192,expired)],now),[]);
  assert.deepEqual(fanaticsMoneylines(slate,[event(-240,null)],now),[]);
  assert.deepEqual(fanaticsMoneylines(slate,[event(-240,192,checked,{live:true})],now),[]);
});

test('one daily pick, full balance, and verified results control the rollover',()=>{
  const [option]=ladderOptions(snapshot([matchup([book(-260,220)])]),day,startCents,now);
  const saved=saveLadderPick([],option,now);
  const [pick]=saved;
  assert.equal(saveLadderPick(saved,option,now),null);
  assert.equal(pick.stake,startCents);
  assert.equal(pick.payout,5538);
  assert.equal(ladderGrade(pick,grade(pick,'STATUS_IN_PROGRESS',false)),null);
  assert.equal(ladderGrade(pick,grade(pick)), 'won');
  assert.equal(ladderGrade(pick,grade(pick,'STATUS_FINAL',true,110,110)),'push');
  assert.equal(ladderGrade(pick,grade(pick,'STATUS_FINAL',true,115,110)),'lost');
  assert.equal(ladderGrade(pick,grade(pick,'STATUS_CANCELED',true)),'void');
  assert.equal(ladderGrade(pick,grade({...pick,id:'999'})),null);
  assert.equal(ladderStatus([{...pick,result:'won'}]).balance,pick.payout);
  assert.equal(ladderStatus([{...pick,result:'lost'}]).balance,0);
  assert.equal(ladderStatus([{...pick,result:'void'}]).balance,startCents);
  assert.equal(saveLadderPick([{...pick,result:'void'}],option,now),null);
});

test('tracker uses one genuinely pregame graded main model pick per game',()=>{
  const row={sport:'nba',kind:'model',game:id,at:new Date(now).toISOString(),start:iso,market:'Winner',
    result:'won',tools:{'nba-model':{prob:.72}}};
  assert.deepEqual(ladderTracker([row,row, {...row,game:'2',at:iso},{...row,game:'3',result:'void'},
    {...row,game:'4',result:'lost'}]),{nba:{7:{won:1,n:2}}});
});

const propLeg=(game,player,price=-400)=>({id:game,player,name:'Example '+player,market:'Points',line:9.5,milestone:10,
  iso,price,probability:.92,checked:new Date(now).toISOString(),provider:'Fanatics'});
test('on-pace NBA alternates and cross-game parlays compete with moneylines',()=>{
  const source=snapshot([matchup([book(-295,272)])]);
  const legs=[propLeg('1','10'),propLeg('2','20'),propLeg('2','22',-900)];
  const options=ladderOptions(source,day,startCents,now,3000000,{date:day,legs});
  const parlay=options[0];
  assert.ok(parlay.onPace);
  assert.equal(parlay.legs.length,2);
  assert.ok(Math.abs(parlay.probability-.84)<1e-12);
  assert.ok(options.filter(o=>o.estimatedPrice).every(o=>o.legs[0].id!==o.legs[1].id));
  assert.ok(options.every(o=>!o.legs?.some(leg=>leg.price<-400)));
  assert.equal(saveLadderPick([],parlay,now),null);
  const [saved]=saveLadderPick([],{...parlay,estimatedPrice:false,price:-350},now);
  assert.equal(saved.payout,5143);
  const singleEligible=ladderOptions(source,day,startCents,now,defaultGoalCents,{date:day,legs:[propLeg('1','10',-325)]});
  assert.equal(singleEligible[0].legs.length,1);
  assert.equal(singleEligible[0].price,-325);
});

test('the minimum price applies to moneylines, individual legs and entered combined odds',()=>{
  const source=snapshot([matchup([book(-401,330)],'1'),matchup([book(-400,325)],'2')]);
  const legs=[propLeg('3','30',-401),propLeg('4','40'),propLeg('5','50',-400)];
  const options=ladderOptions(source,day,startCents,now,defaultGoalCents,{date:day,legs});
  assert.ok(options.some(o=>o.id==='2'&&o.price===-400));
  assert.ok(options.every(o=>o.price>=-400&&o.legs?.every(leg=>leg.price>=-400)!==false));
  const parlay=options.find(o=>o.estimatedPrice);
  assert.ok(parlay);
  assert.equal(saveLadderPick([],{...parlay,estimatedPrice:false,price:-401},now),null);
  assert.ok(saveLadderPick([],{...parlay,estimatedPrice:false,price:-400},now));
});

const propFinal=(leg,score,details={})=>({
  header:{id:leg.id,competitions:[{id:leg.id,status:{type:{name:'STATUS_FINAL',completed:true,...details}}}]},
  plays:[{period:{number:3},scoringPlay:true,participants:[{athlete:{id:leg.player}}]}],
  boxscore:{players:[{statistics:[{labels:['PTS'],athletes:[{athlete:{id:leg.player},stats:[String(score)]}]}]}]}
});
test('parlay rollover uses confirmed odds, with correct loss, pending and void handling',()=>{
  const legs=[propLeg('1','10'),propLeg('2','20')],pick={legs,stake:startCents,price:-350,payout:5143};
  const win=propFinal(legs[0],10), second=propFinal(legs[1],12), lose=propFinal(legs[1],9);
  const voided=propFinal(legs[1],0,{name:'STATUS_CANCELED'});
  assert.equal(ladderParlayGrade(pick,[win,null],now),null);
  assert.deepEqual(ladderParlayGrade(pick,[null,lose],now),{result:'lost'});
  assert.deepEqual(ladderParlayGrade(pick,[win,second],now),{result:'won'});
  assert.deepEqual(ladderParlayGrade(pick,[win,voided],now),{result:'won',payout:5000});
  assert.deepEqual(ladderParlayGrade({legs:[legs[0]],stake:startCents},[win],now),
    {result:'won',value:10,resultSource:'ESPN final'});
});

test('validated calibration needs pregame grades from separate games on multiple dates',()=>{
  const rows=[];
  for(let d=1;d<=9;d++)for(let g=0;g<8;g++){
    const date='2026-11-0'+d;
    const row={alternate:true,provider:'Kalshi',side:'Over',stat:'Points',line:9.5,game:date+'-'+g,date,price:-450,decision:'Eligible',
      tip:date+'T21:00:00Z',capturedAt:date+'T20:00:00Z',observedAt:date+'T20:01:00Z',
      result:g<7?'won':'lost',form:{season:{n:16,rate:1},last10:{rate:1},last5:{hits:5}}};
    rows.push(row,row,{...row,game:row.game+'-late',observedAt:date+'T21:10:00Z'});
  }
  const evidence=propEvidence(rows,'nba')['Kalshi|Points|Over|alt|9'];
  assert.equal(evidence.probability,.875);
  assert.equal(evidence.n,48);
  assert.equal(evidence.testN,24);
  assert.equal(evidence.testWins,21);
  assert.ok(evidence.brier<evidence.baseline);
  assert.deepEqual(propEvidence(rows.slice(0,30),'nba'),{});
});

test('live NBA picks preserve GOING UP context and require their own validated market and side',()=>{
  const q={player:'10',name:'Example Player',game:id,tip:iso,stat:'Points',date:day,provider:'DraftKings',
    line:9.5,milestone:10,side:'Over',alternate:true,price:'-400',capturedAt:new Date(now).toISOString(),
    context:{type:'E',position:'PG'},reasons:['Type E edge +2.0'],form:{season:{n:18,rate:1},last10:{rate:.9},last5:{hits:4}}};
  const evidence={'Kalshi|Points|Over|alt|9':{probability:.92}};
  const [pick]=screenedLadderProps([q],'nba',evidence,now);
  assert.equal(pick.profile.type,'E');
  assert.equal(pick.reasons[0],'Type E edge +2.0');
  assert.deepEqual(screenedLadderProps([q],'nba',{},now),[]);
  assert.deepEqual(screenedLadderProps([{...q,flags:['Questionable']}],'nba',evidence,now),[]);
  assert.deepEqual(screenedLadderProps([{...q,cut:'Defense vs type'}],'nba',evidence,now),[]);
  assert.deepEqual(screenedLadderProps([{...q,alternate:false}],'nba',evidence,now),[]);
});

test('NFL props wait for posted inactives and reject small or uncertain comparable samples',()=>{
  const q={game:'2026_12_CHI_GB',tip:iso,stat:'Rushing',side:'Over',price:'-300',provider:'Kalshi',line:64.5,
    capturedAt:new Date(now).toISOString(),form:{season:{n:8,rate:.75},last8:{n:6}},
    context:{inactivesPosted:true,quarterback:{uncertain:false}}};
  const good={'Kalshi|Rushing|Over|main|7':{probability:.71}};
  assert.equal(screenedLadderProps([q],'nfl',good,now)[0].probability,.71);
  assert.deepEqual(screenedLadderProps([{...q,context:{inactivesPosted:false}}],'nfl',good,now),[]);
  assert.deepEqual(screenedLadderProps([{...q,context:{...q.context,quarterback:{uncertain:true}}}],'nfl',good,now),[]);
  assert.deepEqual(screenedLadderProps([{...q,form:{...q.form,last8:{n:5}}}],'nfl',good,now),[]);
});

test('tomorrow’s quotes cannot affect today’s ranking or enter a parlay',()=>{
  const games=[matchup([book(-200,175)],'10'),matchup([book(-135,115)],'11')];
  const tomorrow='2026-12-02T22:00:00Z';
  const input=snapshot([...games,matchup([book(-110,-110)],'12',tomorrow)]);
  const props={date:day,legs:[{...propLeg('12','90'),iso:tomorrow}]};
  assert.deepEqual(ladderOptions(input,day,startCents,now,defaultGoalCents,props),
    ladderOptions(snapshot(games),day,startCents,now));
  assert.deepEqual(ladderOptions(input,'2026-12-02',startCents,now),[]);
});

test('UFC options use fresh two-sided prices and the matched GOING FIGHTS bout',()=>{
  const fight={id:'123',status:'scheduled',fighters:[{id:'1',name:'One'},{id:'2',name:'Two'}],
    market:{checked:new Date(now).toISOString(),provider:'Fanatics',moneyline:{1:-210,2:175}},
    forecast:{prob:[.7,.3]},forecastAt:new Date(now-60000).toISOString()};
  const card={id:'111',date:day,start:iso,bouts:[fight]};
  const [pick]=ladderOptions({},day,startCents,now,defaultGoalCents,null,{cards:[card]});
  assert.equal(pick.sport,'ufc');
  assert.equal(pick.team,'One');
  assert.equal(pick.modelChance,.7);
  assert.equal(ladderFightGrade(pick,{cards:[{...card,bouts:[{...fight,status:'final',winner:'1'}]}]}),'won');
  assert.equal(ladderOptions({},day,startCents,now,defaultGoalCents,null,{cards:[{...card,bouts:[
    {...fight,market:{...fight.market,provider:'DraftKings'}}]}]})[0].book,'DraftKings');
  assert.deepEqual(ladderOptions({},day,startCents,now,defaultGoalCents,null,{cards:[{...card,start:new Date(now).toISOString()}]}),[]);
});

test('the NBA board shows exact Fanatics props at −400 or longer without creating a Ladder pick',()=>{
  const checked=new Date(now).toISOString(), slate=[{...matchup([]),status:'FUT'}];
  const row=(name,price,description='Example Player',player_team='Charlotte Hornets')=>({name,price,point:25.5,description,player_id:description,player_team,last_seen_at:checked});
  const markets=[{key:'player_points_rebounds_assists',last_update:checked,outcomes:[row('Over',-401),row('Under',-400),row('Over',-110,'Someone Else','Boston Celtics')]}];
  const events=[{id:77,home_team:'Charlotte Hornets',away_team:'Washington Wizards',commence_time:iso,live:false,bookmakers:[{key:'fanatics',markets},{key:'draftkings',markets}]}];
  const props=fanaticsPlayerProps(slate,events,now);
  const fanatics={checked,through:day,games:[],props};
  const [prop]=ladderBoardProps(fanatics,day,now);
  assert.equal(props.length,1);
  assert.equal(prop.player,'Example Player');
  assert.equal(prop.line,25.5);
  assert.deepEqual(prop.prices,{Under:-400});
  assert.deepEqual(ladderBoardProps(fanatics,day,now+21*60000),[]);
  assert.deepEqual(ladderOptions({nba:{fanatics}},day,startCents,now),[]);
  assert.match(ladderPage({inputs:{nba:{fanatics}}},now),/Fanatics NBA player props/);
});


test('the alternate board prefers Fanatics at the exact milestone and uses fresh eligible fallback prices',()=>{
  const checked=new Date(now).toISOString(), games=[{...matchup([]),status:'FUT'}];
  const raw={player:'Example Player',a:'WAS',h:'CHA',date:day,market:'Points',capturedAt:checked,
    provider:'DraftKings',line:9.5,milestone:10,over:'-300'};
  const exchange={...raw,provider:'Kalshi',milestone:undefined,under:'-150'};
  const prop={game:id,player:raw.player,a:'WSH',h:'CHA',iso,checked,book:'Fanatics',market:'points',
    line:10,kind:'milestone',prices:{Yes:-400}};
  const fanatics={checked,through:day,props:[prop]};
  const draft=[raw,{...raw,line:11.5,milestone:12,over:'-401'},{...raw,line:12.5,milestone:13,over:'+100'},
    {...raw,line:13.5,milestone:14,capturedAt:new Date(now-21*60000).toISOString()},
    {...raw,date:'2026-12-02'},{...raw,h:'PHI'}];
  const kalshi=[exchange,{...exchange,line:10.5,over:'-400'},{...exchange,line:14.5,over:null}];
  const prices=ladderNbaAlternateQuotes(fanatics,games,[draft,kalshi],day,now);
  assert.deepEqual(prices.map(q=>[q.provider,q.milestone,q.over]),[
    ['Fanatics',10,-400],['Kalshi',11,-400],['DraftKings',13,100]]);
  const tooShort={...fanatics,props:[{...prop,prices:{Yes:-401}}]};
  assert.ok(ladderNbaAlternateQuotes(tooShort,games,[draft,kalshi],day,now)
    .some(q=>q.provider==='DraftKings'&&q.milestone===10));
  assert.deepEqual(ladderNbaAlternateQuotes(fanatics,[{...games[0],status:'LIVE'}],[draft,kalshi],day,now),[]);
  const html=ladderPage({inputs:{nba:{fanatics}},nbaBoard:{day,games,sources:[draft,kalshi]}},now);
  assert.match(html,/NBA alternate player props/);
  assert.match(html,/Kalshi exchange/);
  assert.match(html,/DraftKings/);
});

test('eligible fallback alternates can be logged as singles, and parlays stay at a single sportsbook',()=>{
  const alt=(game,player,provider)=>({...propLeg(game,player),provider,alternate:true,side:'Over'});
  const legs=[alt('1','10','DraftKings'),alt('2','20','DraftKings'),alt('3','30','Kalshi'),alt('4','40','Kalshi'),
    alt('5','50','Fanatics'),{...alt('6','60','DraftKings'),alternate:false}];
  const options=ladderOptions({},day,startCents,now,defaultGoalCents,{date:day,legs});
  const [parlay]=options.filter(o=>o.estimatedPrice);
  assert.equal(options.filter(o=>o.estimatedPrice).length,1);
  assert.equal(parlay.book,'DraftKings');
  assert.ok(saveLadderPick([],{...parlay,estimatedPrice:false},now));
  assert.equal(saveLadderPick([],{...parlay,estimatedPrice:false,legs:[parlay.legs[0],legs[2]]},now),null);
  assert.equal(saveLadderPick([],{...parlay,estimatedPrice:false,book:'Kalshi',legs:legs.slice(2,4)},now),null);
  assert.ok(saveLadderPick([],options.find(o=>o.book==='Kalshi'),now));
  assert.ok(!options.some(o=>o.legs.some(leg=>leg.id==='6')));
});


test('Today’s options gives qualifying player props a spot even when moneylines lead the combined ranking',()=>{
  const moneylines=Array.from({length:11},(_,i)=>matchup([book(-400,390)],String(i+1)));
  const inputs=snapshot(moneylines);
  const leg=(player,provider,price)=>({...propLeg(id,player,price),provider,alternate:true,side:'Over',
    probability:.69,form:{hits:14,n:20},calibration:{provider:'Kalshi',testWins:12,testN:15}});
  const alternates={date:day,legs:[leg('10','DraftKings',-310),leg('20','Kalshi',-270),leg('30','DraftKings',-401)]};
  const combined=ladderOptions(inputs,day,startCents,now,defaultGoalCents,alternates);
  assert.ok(combined.slice(0,10).every(option=>!option.legs));
  const html=ladderPage({inputs,alternates},now);
  const propSection=html.split('>Player prop suggestions</h3>')[1].split('>Game lines</h3>')[0];
  assert.match(propSection,/<small>DraftKings<\/small><strong>-310/);
  assert.match(propSection,/<small>Kalshi exchange<\/small><strong>-270/);
  assert.doesNotMatch(propSection,/-401/);
  assert.equal((propSection.match(/>Save pick</g)||[]).length,2);
  const expired=ladderPage({inputs,alternates},now+21*60000);
  assert.match(expired,/No eligible player prop suggestions/);
  assert.doesNotMatch(expired,/Kalshi exchange<\/small>/);
});


test('restarting after a loss keeps the ledger and makes a new rung available the same day',()=>{
  const [option]=ladderOptions(snapshot([matchup([book(-260,220)])]),day,startCents,now);
  const [pending]=saveLadderPick([],option,now);
  assert.equal(restartLadder([pending],2000,50000,now),null);
  const loss={...pending,result:'lost'};
  assert.equal(restartLadder([loss],2000,2000,now),null);
  const restarted=restartLadder([loss],2000,50000,now);
  assert.deepEqual(restarted[0],loss);
  assert.equal(restarted[1].goal,50000);
  assert.deepEqual(ladderStatus(restarted),{balance:2000,pending:null});
  assert.equal(lastLadderPick(restarted),undefined);
  assert.equal(saveLadderPick(restarted,option,now,50000).at(-1).stake,2000);
});

test('NBA standard suggestions keep the main threshold and side when matched to Fanatics',()=>{
  const checked=new Date(now).toISOString();
  const leg={game:id,name:'Example M. Player',stat:'Points',line:10.5,side:'Over',provider:'DraftKings',price:-120};
  const q={game:id,player:'Example M Player',iso,checked,book:'Fanatics',market:'points',line:10.5,
    kind:'over_under',prices:{Over:-150,Under:130}};
  const quotes={checked,through:day,props:[q]};
  assert.deepEqual(ladderNbaMainLegs([leg],quotes,day,now),[{...leg,provider:'Fanatics',price:-150,capturedAt:checked}]);
  assert.deepEqual(ladderNbaMainLegs([{...leg,line:11.5}],quotes,day,now),[]);
  assert.deepEqual(ladderNbaMainLegs([leg],{...quotes,props:[{...q,prices:{Under:130}}]},day,now),[]);
});

test('eligible NFL builder legs can use exact Kalshi singles and carry the source estimate',()=>{
  const q={game:'2026_12_CHI_GB',tip:iso,stat:'Rushing',side:'Over',price:'-300',provider:'Kalshi',line:44.5,
    alternate:true,referenceLine:50.5,name:'Example RB',player:'rb1',capturedAt:new Date(now).toISOString(),
    form:{season:{n:8,hits:7,rate:.875},last8:{n:8,rate:.875}},context:{inactivesPosted:true}};
  const [leg]=screenedLadderProps([q],'nfl',{},now,()=>.625);
  assert.equal(leg.builder,true);
  assert.equal(leg.calibration,null);
  const [option]=ladderOptions({},day,startCents,now,defaultGoalCents,{date:day,legs:[leg]});
  assert.equal(option.book,'Kalshi');
  assert.equal(option.probability,.625);
  assert.ok(saveLadderPick([],option,now));
  assert.deepEqual(screenedLadderProps([{...q,context:{}}],'nfl',{},now,()=>.625),[]);
  assert.deepEqual(screenedLadderProps([{...q,side:'Under'}],'nfl',{},now,()=>.625),[]);
});


test('Restart Ladder is prominent in the green header and protects pending picks',()=>{
  const html=ladderPage({inputs:{}},now);
  const hero=html.split('</section>')[0];
  assert.match(hero,/class="pill christmas-restart-button" data-act="christmasRestart"[^>]*>Restart Ladder<\/button>/);
  const [option]=ladderOptions(snapshot([matchup([book(-260,220)])]),day,startCents,now);
  const [pending]=saveLadderPick([],option,now);
  assert.equal(restartLadder([pending],2500,100000,now),null);
  const settled={...pending,result:'won'};
  const restarted=restartLadder([settled],2500,100000,now);
  assert.deepEqual(restarted[0],settled);
  assert.deepEqual(ladderStatus(restarted),{balance:2500,pending:null});
  assert.equal(lastLadderPick(restarted),undefined);
});

function ladderStorage(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), saved=new Map(), filters=S.f;
  const key='suite:christmas-ladder-2026';
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:name=>saved.get(name),setItem:(name,value)=>saved.set(name,value)
  }});
  S.f={};
  t.after(()=>{
    S.f=filters;
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  return ()=>JSON.parse(saved.get(key)||'[]');
}

test('the full pool includes standard and builder props and rolls the confirmed odds into the next rung',async t=>{
  const history=ladderStorage(t);
  const oldPrice=new Date(now-50*60000).toISOString();
  const standard={...propLeg(id,'10'),name:'Example Guard',sport:'nba',provider:'DraftKings',alternate:false,side:'Over',
    milestone:undefined,form:{hits:14,n:20},checked:oldPrice};
  const builder={...standard,provider:'Kalshi',alternate:true,builder:true,line:6.5,price:-480};
  const pool=[standard,builder,{...standard,id:'3',iso:'2026-12-03T00:00Z'},{...standard,id:'4',iso:new Date(now-1000).toISOString()}];
  const data={inputs:{},alternates:{date:day,legs:[],pool}};
  const list=ladderOptions({},day,startCents,now,defaultGoalCents,data.alternates);
  assert.equal(list.length,2);
  const selected=list.find(o=>o.book==='DraftKings');
  assert.equal(saveLadderPick([],selected,now),null);
  assert.match(ladderPage(data,now),/Full player prop pool/);
  assert.match(ladderPage(data,now),/Last quoted/);
  S.f.christmasType='alts';
  assert.doesNotMatch(ladderPage(data,now),/>DraftKings<\/span>/);
  S.f.christmasType='';
  assert.equal(ladderAction('christmasPick',selected.key,data,now,'+125'),true);
  let [pick]=history();
  assert.equal(pick.legs[0].line,standard.line);
  assert.equal(pick.quotedPrice,standard.price);
  assert.equal(pick.payout,9000);
  assert.equal(saveLadderOdds(ladderPickId(pick),'-200'),true);
  [pick]=history();
  assert.equal(pick.payout,6000);
  assert.equal(await refreshLadderResult(Date.parse(iso)+3600000,async()=>propFinal(standard,14)),true);
  assert.equal(history()[0].resultSource,'ESPN final');
  assert.equal(ladderStatus(history()).balance,6000);
  const nextDay='2026-12-02', tomorrow=Date.parse(nextDay+'T18:00Z');
  const next=ladderOptions({},nextDay,6000,tomorrow,defaultGoalCents,{date:nextDay,pool:[
    {...standard,iso:'2026-12-02T23:30Z',checked:new Date(tomorrow).toISOString()}
  ]})[0];
  assert.equal(saveLadderPick(history(),{...next,price:-300,priceSource:'user-entered'},tomorrow).at(-1).stake,6000);
  assert.equal(saveLadderResult(ladderPickId(pick),'lost',Date.parse(iso)+3600000),true);
  assert.equal(ladderStatus(history()).balance,0);
  assert.match(ladderPage(data,now),/Manual/);
  assert.equal(await refreshLadderResult(Date.parse(iso)+3600000,async()=>{throw new Error('manual result needs no auto-check');}),undefined);
  assert.equal(saveLadderResult(ladderPickId(pick),'push',Date.parse(iso)+3600000),true);
  assert.equal(ladderStatus(history()).balance,startCents);
});

test('an NFL Ladder leg can settle from its matching ESPN final when the tracker has no record',async t=>{
  const history=ladderStorage(t);
  const leg={...propLeg('2026_13_CHI_GB','rb10'),sport:'nfl',name:'Example Rusher',team:'GB',side:'Over',
    line:28.5,milestone:undefined,market:'Rushing',provider:'Kalshi',form:{hits:9,n:12},
    trackerKey:'exact-test-leg',fixture:{espn:'401234567',a:'CHI',h:'GB',date:day,time:'19:00'}};
  const data={inputs:{},alternates:{date:day,legs:[],pool:[leg]}};
  const [option]=ladderOptions({},day,startCents,now,defaultGoalCents,data.alternates);
  assert.equal(ladderAction('christmasPick',option.key,data,now,'-250'),true);
  const completed={id:leg.fixture.espn,status:{type:{name:'STATUS_FINAL',completed:true}},competitors:[
    {homeAway:'away',team:{abbreviation:'CHI'},score:'10'},{homeAway:'home',team:{abbreviation:'GB'},score:'24'}
  ]};
  const summary={header:{competitions:[completed]},boxscore:{players:[
    {team:{abbreviation:'GB'},statistics:[{name:'rushing',keys:['rushingAttempts','rushingYards'],totals:['14','65'],athletes:[
      {athlete:{id:'espn10',displayName:leg.name},stats:['14','65']}
    ]}]}
  ]}};
  const after=Date.parse(iso)+3600000;
  assert.equal(await refreshLadderResult(after,async()=>({header:{competitions:[{...completed,id:'wrong'}]}}),async()=>null),false);
  assert.equal(ladderStatus(history()).pending.legs[0].line,28.5);
  assert.equal(await refreshLadderResult(after,async url=>{
    assert.match(url,/football\/nfl\/summary\?event=401234567$/);
    return summary;
  },async()=>null),true);
  assert.equal(history()[0].value,65);
  assert.equal(history()[0].result,'won');
  assert.equal(ladderStatus(history()).balance,5600);
});

test('the alternate pace plans around near-even wins and compresses to one required payout on Christmas',()=>{
  const opening=alternateLadderPace(alternateStart,alternateStartCents);
  assert.equal(opening.days,24);
  assert.equal(opening.rungs,9);
  assert.ok(Math.abs(opening.multiple**9-500)<1e-9);
  assert.equal(alternateLadderPace('2026-12-05',4000).rungs,8);
  assert.deepEqual(alternateLadderPace('2026-12-25',20000),{days:1,rungs:1,multiple:50});
  assert.deepEqual(alternateLadderPace('2026-12-26',20000),{days:0,rungs:0,multiple:null});
});

test('alternate mode uses current singles across sportsbooks, independent of the original book filter',()=>{
  const kickoff='2026-12-02T23:30Z', time=Date.parse('2026-12-02T18:00Z');
  const stamp=new Date(time).toISOString(), nba=books=>({checked:stamp,through:alternateStart,
    games:[matchup(books,id,kickoff)]});
  const inputs={nba:{fanatics:nba([book(-120,105)]),market:nba([book(-110,102,'DraftKings')])}};
  const poolLeg={...propLeg(id,'102',-130),iso:kickoff,sport:'nba',side:'Over',form:{hits:6,n:10},checked:stamp};
  const pool={date:alternateStart,pool:[poolLeg,{...poolLeg,player:'103',checked:new Date(time-21*60000).toISOString()}]};
  const options=ladderOptions(inputs,alternateStart,2000,time,defaultGoalCents,pool,null,true);
  assert.equal(options.length,4);
  assert.ok(options.some(o=>o.book==='DraftKings'&&o.price===-110&&o.marketBased));
  assert.ok(options.some(o=>o.book==='Fanatics'&&o.price===105&&o.marketBased));
  assert.ok(options.some(o=>o.legs?.[0].player==='102'&&!o.marketBased));
  assert.ok(options.slice(0,-1).every((o,i)=>!i||o.paceScore<=options[i-1].paceScore));
  assert.equal(options.at(-1).legs[0].player,'103');
  assert.equal(options.at(-1).referenceOnly,true);
  assert.ok(!options.some(o=>o.estimatedPrice));
  assert.ok(!ladderOptions(inputs,alternateStart,2000,time).some(o=>o.book==='DraftKings'));
});

test('both Ladder histories survive switching and an alternate cash return settles in the correct log',async t=>{
  const originalHistory=ladderStorage(t);
  const alternateHistory=()=>JSON.parse(localStorage.getItem('suite:christmas-ladder-2026-alternate')||'[]');
  const kickoff='2026-12-02T23:30Z', time=Date.parse('2026-12-02T18:00Z'), checked=new Date(time).toISOString();
  const data={inputs:{nba:{fanatics:{checked,through:alternateStart,games:[matchup([book(-110,100)],id,kickoff)]}}}};
  assert.equal(saveLadderAmount('balance','32',time),true);
  ladderAction('christmasMode','alternate',data,time);
  let html=ladderPage(data,time);
  assert.match(html,/Alternate Ladder<\/button>/);
  assert.match(html,/Reference odds<\/small><strong>-100/);
  assert.doesNotMatch(html,/>Restart Ladder<\/button>|>Edit rollover balance<\/button>/);
  assert.equal(saveLadderAmount('balance','200',time),false);
  assert.equal(saveLadderRestart('20','10000',time),false);
  const [option]=ladderOptions(data.inputs,alternateStart,2000,time,defaultGoalCents,null,null,true);
  assert.equal(saveLadderPick([],{...option,estimatedPrice:true,legs:[{},{}],priceSource:'user-entered'},
    time,defaultGoalCents,true),null);
  assert.equal(ladderAction('christmasPick',option.key,data,time,'-110','44.35'),true);
  const [saved]=alternateHistory();
  assert.equal(saved.stake,2000);
  assert.equal(saved.payout,4435);
  assert.equal(saveLadderOdds(ladderPickId(saved),'-105','45.00'),true);
  const contest=grade({...saved,hId:'30',aId:'27'},'STATUS_FINAL',true,saved.side==='away'?'110':'100',saved.side==='home'?'110':'100');
  const after=Date.parse(kickoff)+4*3600000;
  let finish;
  const settling=refreshLadderResult(after,()=>new Promise(resolve=>{finish=resolve;}),undefined,'alternate');
  ladderAction('christmasMode','original',data,after);
  finish(contest);
  assert.equal(await settling,true);
  assert.equal(ladderStatus(originalHistory()).balance,3200);
  assert.equal(ladderStatus(alternateHistory(),true).balance,4500);
  assert.match(ladderPage(data,after),/>Restart Ladder<\/button>/);
  S.f={};
  assert.match(ladderPage(data,after),/\$32/);
  ladderAction('christmasMode','alternate',data,after);
  assert.equal(saveLadderResult(ladderPickId(saved),'lost',after),true);
  assert.match(ladderPage(data,after),/This \$20 run ended with a loss/);
  assert.equal(saveLadderRestart('20','10000',after),false);
  assert.equal(ladderStatus(originalHistory()).balance,3200);
  assert.match(ladderPage(data,alternateDeadline),/Alternate Christmas Ladder/);
});

test('changing the Alternate Ladder goal recalculates pace and progress and preserves the original goal',t=>{
  const history=ladderStorage(t);
  const time=Date.parse('2026-12-02T18:00Z'), data={inputs:{}};
  assert.equal(saveLadderAmount('target','7500',time),true);
  ladderAction('christmasMode','alternate',data,time);
  assert.match(ladderPage(data,time),/>Edit payout target<\/button>/);
  assert.match(ladderPage(data,time),/Planned wins left<\/small><strong>9<\/strong>/);
  assert.equal(saveLadderAmount('target','1000.00',time),true);
  S.f={};
  const changed=ladderPage(data,time);
  assert.match(changed,/One \$20 run toward \$1,000/);
  assert.match(changed,/Planned wins left<\/small><strong>6<\/strong>/);
  assert.match(changed,/value="2" aria-label="Progress toward \$1,000"/);
  assert.equal(saveLadderAmount('target','20',time),true);
  assert.match(ladderPage(data,time),/Your starting balance already meets this target/);
  ladderAction('christmasMode','original',data,time);
  assert.match(ladderPage(data,time),/Roll your balance toward \$7,500/);
  assert.deepEqual(history(),[]);
});

test('old and newly generated pools exclude Anytime TD No in both Christmas modes',()=>{
  const time=Date.parse('2026-12-02T18:00Z'), checked=new Date(time).toISOString();
  const leg={...propLeg('2026_13_SF_DAL','wr1',-250),sport:'nfl',market:'Anytime TD',milestone:undefined,side:'Under',
    iso:'2026-12-03T01:00Z',line:.5,provider:'Kalshi',form:{hits:8,n:10},checked};
  const yes={...leg,side:'Over',price:220}, receiving={...leg,market:'Receiving',line:45.5};
  const snapshot={date:alternateStart,legs:[leg,{...leg,side:'No'},yes,receiving],pool:[leg,yes,receiving]};
  const generated=ladderSuggestionProps([leg,yes,receiving].map(l=>({...l,stat:l.market,game:l.id,tip:l.iso,
    capturedAt:l.checked,form:{season:l.form}})),'nfl',()=>.6);
  assert.deepEqual(generated.map(l=>[l.market,l.side]),[['Anytime TD','Over'],['Receiving','Under']]);
  for(const alternate of [false,true]){
    const options=ladderOptions({},alternateStart,2000,time,defaultGoalCents,snapshot,null,alternate);
    assert.ok(options.some(o=>o.legs[0].market==='Anytime TD'&&o.legs[0].side==='Over'));
    assert.ok(options.some(o=>o.legs[0].market==='Receiving'&&o.legs[0].side==='Under'));
    assert.ok(!options.some(o=>o.legs[0].market==='Anytime TD'&&o.legs[0].side!=='Over'));
    assert.equal(saveLadderPick([],{...options[0],price:leg.price,legs:[leg],priceSource:'user-entered'},time,defaultGoalCents,alternate),null);
  }
});

test('after Christmas the page shows a finished record, and a pending pick can still be settled',t=>{
  ladderStorage(t);
  const start=Date.parse('2026-12-20T17:00Z'), after=Date.parse('2026-12-26T17:00Z');
  assert.match(ladderPage({inputs:{}},after),/This ladder has finished\. No picks were saved/);
  assert.equal(saveLadderAmount('balance','75',start),true);
  const html=ladderPage({inputs:{}},after);
  assert.match(html,/Final balance<\/small><strong>\$75/);
  assert.match(html,/href="[^"]*ladders\/"/);
  assert.doesNotMatch(html,/Restart Ladder<\/button>|Edit rollover balance|Refresh<\/button>/);
});
