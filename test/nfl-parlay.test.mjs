import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,buildNflTicket,evaluate,nflBuilderLegs,defaults,shrunk,correlation,ticketRules,warnings,badWeather,favoredUnder,ticketChance} from '../site/nfl-parlay-engine.mjs';
import {buildTicket,ticketMath,legKey} from '../site/parlay-core.mjs';
import {buildSameGame,defenseProfiles,evaluateSameGame,sgpDefaults,similarDefenseGames} from '../site/nfl-sgp-engine.mjs';
import {kickoff,playerRole} from '../site/nfl.mjs';
import {gameInactives,nflInjuryContext,refreshNflAvailability} from '../site/nfl-availability.mjs';
import {mergeSleeperNfl,nflReplacementGames,nflTeammateGames,nflTeammateSplit,nflWorkload,parseSleeperNfl} from '../site/nfl-workload.mjs';
import {findTargetTicket,reachesTarget,targetAmerican,targetProps,targetQuotes,targetReplacements,targetSlates,targetTicket} from '../site/nfl-target-odds.mjs';
import {nflTargetAction,nflTargetPage} from '../site/nfl-target-odds-page.mjs';
import {current as S} from '../site/ui.mjs';
import {expectedQuarterback,quarterbackHistory,quarterbackProjection,receiverWithQuarterback,starterRushing} from '../site/nfl-quarterbacks.mjs';
import {neutralEarlyDowns,rainCarryBudget,rainRushingProjection} from '../site/nfl-rushing.mjs';
import {compactNflParlays} from '../scripts/nfl-parlay-archive.mjs';

const now=Date.parse('2026-11-14T12:00:00Z');
const rank=(r,total=32)=>({rank:r,end:r,total});
const values=[80,66,71,90,40,75,62,85];
const row=(over={})=>({date:'2026-11-15',stat:'Receiving',opp:'DAL',home:false,avg:71,recentAvg:71.4,usage:74,projection:72.7,
  player:{id:'p1',name:'Test Receiver',team:'SF',pos:'WR'},game:{id:'2026_10_SF_DAL',iso:'2026-11-15T21:25:00.000Z',a:'SF',h:'DAL',sa:null,sh:null},
  quote:{line:60.5,over:-115,under:-105,provider:'Kalshi',capturedAt:'2026-11-14T11:30:00Z'},
  form:{season:values,last8:values,last5:values.slice(-5),venue:[80,71,40,62],home:[66,90,75,85],away:[80,71,40,62]},
  reads:[74,71,71,71,63,72.7,68],role:'outside WRs',
  defense:{rank:rank(30),value:.25,league:.08,label:'0.25 EPA and 9.8 yds per target, opponent-adjusted',role:'outside WRs',scale:.2},
  spread:3.5,script:-3,total:47.5,teamTotal:22,model:{p:.42,margin:-2},weather:{roof:'outdoors',wind:6,temp:55,rain:0},
  proe:.03,pace:64,leaguePace:62,share:.24,recentShare:.28,shareLabel:'Target share',snaps:.88,rzShare:.2,firstRate:.4,ryoe:null,
  cbRoom:8.4,cbLeague:7.2,cbOut:[],qbOut:null,olOut:[],rest:7,out:false,status:null,injuryReport:true,absences:[],...over});
const run=(o,side='Over',cfg=defaults)=>assess(row(o),side,cfg,{now,taken:new Set()});

test('target odds can build from one, several, or all Eastern kickoff windows',()=>{
  const slate=[
    {id:'early-1',date:'2026-11-15',time:'13:00'}, {id:'early-2',date:'2026-11-15',time:'13:00'},
    {id:'late-1',date:'2026-11-15',time:'16:05'}, {id:'late-2',date:'2026-11-15',time:'16:25'},
    {id:'monday',date:'2026-11-16',time:'20:15'}
  ];
  const windows=targetSlates(slate);
  assert.deepEqual(windows.map(w=>[w.label,w.games.length]),[['Sun 1 PM ET',2],['Sun 4 PM ET',2],['Mon 8:15 PM ET',1]]);
  const data={games:slate,rows:slate.map(g=>row({date:g.date,game:{...g,iso:kickoff(g.date,g.time)},
    player:{...row().player,id:g.id}}))};
  const previous={year:S.year,week:S.week,f:S.f,games:S.games,route:S.route};
  Object.assign(S,{year:2026,week:11,f:{},games:slate,route:{sport:'nfl'}});
  try{
    nflTargetAction('parlayTargetSlate',windows[0].key,data,now);
    nflTargetAction('parlayTargetBuild','+220',data,now);
    assert.deepEqual(S.f.nflTargetDraft.keys.map(k=>k.split('|')[1]),['early-1','early-2']);
    nflTargetAction('parlayTargetSlate',windows[1].key,data,now);
    assert.deepEqual([...S.f.nflTargetDraft.slates],windows.slice(0,2).map(w=>w.key));
    nflTargetAction('parlayTargetSlate','all',data,now);
    assert.equal(S.f.nflTargetDraft.slates,null);
    assert.match(nflTargetPage(data,now),/5 eligible priced props across 5 games/);
    nflTargetAction('parlayTargetSlate',windows[0].key,data,now);
    assert.match(nflTargetPage(data,Date.parse('2026-11-15T18:01Z')),/No upcoming games in these windows/);
  }finally{Object.assign(S,previous);}
});

test('teammate splits verify participation, leave unknown games out, and use matched samples for leg form',()=>{
  const player={name:'Test Receiver',logs:[{game:'before'},{game:'together'},{game:'later'},{game:'missing-source'}]};
  const mate={name:'Missing Starter',logs:[{game:'together'},{game:'later'}]};
  const offense=Array.from({length:11},(_,i)=>['Linemen '+i,'OL',.75]);
  const snapshots={together:offense,later:offense,absent:[...offense,['Test Receiver','WR',.9]],
    'absent-2':[...offense,['Test Receiver','WR',.9]],'did-not-play':offense};
  const groups=nflTeammateGames(player,[mate],['before','together','later','missing-source','absent','absent-2','did-not-play'],g=>snapshots[g]||[]);
  assert.deepEqual(groups,{withMate:['together','later'],withoutMate:['absent','absent-2']});
  const values=new Map([['together',48],['later',32],['absent-2',24]]);
  const split=nflTeammateSplit(mate.name,groups,values);
  assert.deepEqual([split.withAvg,split.withoutAvg,split.delta,split.n],[40,12,-28,2]);
  assert.equal(nflTeammateSplit(mate.name,groups,values,new Set(['absent'])).delta,null);
  const earlier=new Set(['absent','absent-2']);
  const fallback=nflTeammateSplit(mate.name,groups,values,null,earlier);
  assert.equal(fallback.priorWithout,2);
  assert.ok(fallback.strength<split.strength);
  assert.equal(nflTeammateSplit(mate.name,groups,values,null,new Set(['unused'])).priorWithout,0);
  const leg=run({absenceGames:[30,45,42,39].map(value=>({value,home:false}))});
  assert.equal(leg.context.formSource,'teammate-out');
  assert.equal(leg.cut,'Last 8 hit rate');
});

test('a late game status overrides older league news and partial inactives cannot clear a questionable prop',async()=>{
  const at=Date.parse('2026-11-15T17:03Z');
  const game={id:'week10',a:'SF',h:'DAL',espn:'123',date:'2026-11-15',time:'13:00'};
  const item=(name,status,date,fantasy)=>({athlete:{displayName:name},status,date,
    details:{fantasyStatus:{abbreviation:fantasy}}});
  const report={timestamp:'2026-11-15T16:50Z',injuries:[{displayName:'SF',injuries:[
    item('Test Receiver','Questionable','2026-11-15T16:00Z')
  ]}]};
  const payload={header:{competitions:[{id:'123'}]},injuries:[{team:{abbreviation:'SF'},injuries:[
    item('Test Receiver','Out','2026-11-15T16:59Z'),item('Other Player','Out','2026-11-15T17:00Z','INACTIVE')
  ]}]};
  const previous={reportAt:report.timestamp,teams:{},games:{}};
  const latest=await refreshNflAvailability([game],previous,{now:at,read:async url=>url.endsWith('/injuries')?report:payload});
  assert.deepEqual(previous.games,{});
  assert.deepEqual(gameInactives(game,payload,at).SF.map(r=>r.name),['Other Player']);
  const team=nflInjuryContext(latest,latest.teams,game,'SF','DAL',x=>x);
  assert.equal(team.report.find(r=>r.name==='Test Receiver').status,'Out');
  assert.equal(team.inactivesPosted,true);
  assert.equal(targetProps([row({status:'Questionable',inactivesPosted:true})],now).length,0);
});

test('a returning QB uses early starter workloads, excludes relief appearances and needs enough prior starts',()=>{
  const archivePlayers={qb:['Starter','QB'],backup:['Relief','QB']};
  const play=(type,id,yards)=>Object.assign(['SF',type,yards],{10:type==='pass'?id:null,12:type==='run'?id:null});
  const slate=['2024_01','2024_02','2024_03','2024_04','2025_05','2026_01','2026_02'].map((id,i)=>({
    id,date:id.slice(0,4)+'-09-'+String(i+10),a:'SF',h:'DAL',aqb:['backup','Incorrect archive label']
  }));
  const work=[...Array.from({length:14},()=>play('pass','qb',0)),...Array.from({length:5},()=>play('run','qb',7))];
  const relief=[play('pass','backup',0),...work];
  const events=Object.fromEntries(slate.map(g=>[g.id,work]));
  events['2025_05']=relief;
  const history=quarterbackHistory(slate,events,archivePlayers);
  const qb={id:'qb',team:'SF',before:'2026-09-15',changed:true,uncertain:false};
  const starter=starterRushing(qb,['2026_recent'],{},history);
  assert.deepEqual(starter.games.map(g=>g.id),slate.slice(0,4).map(g=>g.id));
  assert.equal(starter.attempts,5);
  assert.equal(starter.yards,35);
  const prop={player:{id:'qb',name:'Starter',team:'SF',pos:'QB'},quarterback:qb,stat:'Rushing',qbRush:starter,
    projection:35,quote:{...row().quote,line:22.5}};
  const leg=run(prop);
  assert.equal(leg.cut,null);
  assert.equal(leg.context.formSource,'qb-starts');
  assert.equal(leg.form.season.hits,4);
  assert.equal(run({...prop,qbRush:{...starter,games:starter.games.slice(0,3)}}).cut,'Too few prior starts with a starting workload');
});

test('rain adds only the player share of a small neutral-play carry estimate with a fresh outdoor forecast',()=>{
  const early=Object.assign(['SF','run',4],{24:1,27:.5});
  assert.equal(neutralEarlyDowns(Array.from({length:4},()=>[early,{...early,27:.99}])),1);
  const compact=compactNflParlays({players:{},events:{prior:[early]}});
  assert.equal(neutralEarlyDowns(Array.from({length:4},()=>compact.events.prior)),1);
  const weather={roof:'outdoors',rain:.31,rainChance:90,temp:47,checked:new Date(now-1000).toISOString()};
  const budget=rainCarryBudget(weather,32,3,now);
  assert.ok(budget>0&&budget<.5);
  for(const changes of [{roof:'retractable'},{roof:'dome'},{rain:.02},{rainChance:null},{checked:new Date(now+1).toISOString()}]){
    assert.equal(rainCarryBudget({...weather,...changes},32,3,now),0);
  }
  assert.equal(rainCarryBudget(weather,32,-14,now),0);
  const carry=rainRushingProjection('Rush Attempts',15,budget,.6,4);
  const yards=rainRushingProjection('Rushing',60,budget,.6,4,.75);
  assert.equal(carry.value,15+budget*.6);
  assert.equal(yards.value,60+budget*.6*.75*4);
  assert.equal(rainRushingProjection('Rushing',60,budget,.6,null).value,60);
  assert.equal(run({rain:carry}).reasons.some(r=>r.includes('Rain scenario')&&r.includes('before adjustment')),true);
});

test('target odds can use easier real alternate overs and leaves reference lines available separately',()=>{
  const base={...row().quote,player:'Test Receiver',date:'2026-11-15',a:'SF',h:'DAL',market:'Receiving'};
  const [regular,easier]=targetQuotes([base],[
    {...base,line:39.5,over:-225,under:190},{...base,line:70.5,over:140},{...base,line:29.5,over:null},
    {...base,line:41.5,a:'NYG'}
  ]);
  assert.equal(regular.line,60.5);
  assert.deepEqual([easier.line,easier.referenceLine,easier.under],[39.5,60.5,null]);
  const pool=targetProps([row({quote:regular}),row({quote:easier})],now);
  assert.deepEqual(pool.map(l=>[l.line,l.price,l.alternate]),[[60.5,-115,false],[39.5,-225,true]]);
  assert.ok(pool[1].chance>pool[0].chance);
  assert.equal(targetProps([row({quote:regular}),row({quote:easier})],now,{includeAlternates:false}).length,1);
});

test('replacement quarterback uses current pregame evidence and refuses an ambiguous or inactive starter',()=>{
  const game={...row().game,date:'2026-11-15',week:10};
  const roster={old:['Old Starter','QB'],replacement:['New Starter','QB'],backup:['Other Backup','QB']};
  const players=[{id:'old',pos:'QB',name:'Old Starter',logs:[{game:'last',pass:28}]}];
  const report=[{name:'Old Starter',pos:'QB',status:'Out',date:'2026-11-14T11:00Z'}];
  const qb=(attempts,updated=now-1)=>({position:'QB',updated,stats:{pass_att:attempts}});
  const projections={season:2026,week:10,players:{
    '2026-11-15|SF|DAL|oldstarter':qb(32),'2026-11-15|SF|DAL|newstarter':qb(24),'2026-11-15|SF|DAL|otherbackup':qb(30,now+1)
  }};
  const args={game,team:'SF',teamGames:['last'],players,report,projections,roster,now};
  const pick=expectedQuarterback(args);
  assert.equal(pick.name,'New Starter');
  assert.equal(pick.changed,true);
  projections.players['2026-11-15|SF|DAL|otherbackup']=qb(25);
  assert.equal(expectedQuarterback(args).uncertain,true);
  report.push({name:'New Starter',pos:'QB',status:'Active',date:'2026-11-14T11:15Z',detail:'Coach said New Starter will start Sunday.'});
  assert.equal(expectedQuarterback(args).source,'ESPN starter report');
  report.push({name:'New Starter',pos:'QB',status:'Inactive',date:'2026-11-14T11:55Z'});
  assert.equal(expectedQuarterback(args).name,'Other Backup');
});

test('quarterback game logs attribute only his own targets and preserve known zeroes without leaking later games',()=>{
  const players={replacement:['New Starter','QB'],another:['Other QB','QB'],p1:['Test Receiver','WR'],p2:['Second WR','WR']};
  const pass=(id,receiver,yards,complete=1,sack=0)=>Object.assign(['SF','pass',yards],{10:id,11:receiver,15:complete,28:sack});
  const withReceiver=Array.from({length:15},()=>pass('replacement','p1',5));
  const withoutReceiver=Array.from({length:15},()=>pass('replacement','p2',4));
  const game=(id,date)=>({id,date,a:'SF',h:'DAL'});
  const prior=quarterbackHistory([game('2025_prior','2025-12-01')],{'2025_prior':withReceiver},players);
  const current=quarterbackHistory([game('2026_1','2026-10-01'),game('2026_2','2026-10-10'),
    game('2026_3','2026-10-20'),game('2026_future','2026-12-01')],{
    '2026_1':[...withReceiver,pass('another','p1',99),pass('replacement','p1',-7,0,1),pass('replacement','p1',0,0)],
    '2026_2':withoutReceiver,'2026_3':withoutReceiver,'2026_future':withReceiver
  },players);
  const qb={id:'replacement',game:'2026_next',before:'2026-11-15',team:'SF',changed:true};
  const split=receiverWithQuarterback(qb,row().player,current,prior,id=>id==='2026_2'?[['Test Receiver','WR',.65]]:[]);
  assert.deepEqual(split.games.map(g=>[g.game,g.targets,g.catches,g.yards]),[
    ['2025_prior',15,15,75],['2026_1',16,15,75],['2026_2',0,0,0]
  ]);
  assert.deepEqual(split.form.map(g=>g.yards),[75,0]);
  assert.equal(quarterbackProjection(split,'Receiving',50),45);
  assert.equal(quarterbackProjection(split,'Rushing',50),50);
  assert.equal(receiverWithQuarterback(qb,row().player,{},prior,()=>[]).form[0].game,'2025_prior');
});

test('receiving legs require same-quarterback evidence and comparable defenses can veto an otherwise supported leg',()=>{
  const withQb=y=>({yards:y,catches:5,home:false});
  const qb={name:'New Starter',source:'ESPN starter report',changed:true,form:[withQb(80)]};
  assert.equal(run({quarterback:qb}).cut,'Too few comparable games with the expected quarterback');
  const props={quarterback:{...qb,form:[withQb(80),withQb(75)]}};
  const leg=run(props);
  assert.equal(leg.cut,null);
  assert.equal(leg.form.season.n,2);
  assert.equal(leg.context.formSource,'same-quarterback');
  const comparison=[{value:30},{value:41},{value:53}];
  assert.equal(run({quarterback:{...props.quarterback,comparisons:comparison}}).cut,'Same-QB results vs similar defenses conflict');
  assert.equal(run({quarterback:{...props.quarterback,uncertain:true}}).chance,null);
});

test('target odds use fresh qualifying NFL props and reject availability and role gaps',()=>{
  const base=row();
  assert.equal(targetAmerican(' +500 '),500);
  assert.equal(targetAmerican('-150'),-150);
  for(const odds of ['99','-99','100.5','2e3','',Infinity])assert.equal(targetAmerican(odds),null);
  const prop=targetProps([base],now).find(leg=>leg.side==='Over');
  assert.equal(prop.price,-115);
  assert.equal(targetProps([row({status:'Questionable'}),row({out:true,inactive:true}),
    row({workload:{materialShift:true,absences:['Test Starter']}}),row({quote:{...base.quote,capturedAt:'2026-11-14T09:00Z'}})],now).length,0);
  assert.equal(targetProps([row({weather:{roof:'outdoors',wind:20,rain:.2}})],now).some(leg=>leg.side==='Over'),false);
  const better={...base.quote,over:-110,capturedAt:'2026-11-14T11:45Z'};
  assert.deepEqual(targetProps([row({quote:better}),base],now).filter(leg=>leg.side==='Over').map(leg=>leg.price),[-110]);
});

test('target odds search matches exhaustive ranking and swaps keep other games and the target',()=>{
  const leg=(key,game,decimal,chance,player=key)=>({key,game,decimal,chance,player,score:1});
  const [a,b,c,d,e,f]=[
    leg('a','1',1.55,.81),leg('b','1',2.95,.45),leg('c','2',1.75,.76),
    leg('d','3',2,.62),leg('e','4',2.5,.5),leg('f','5',3.5,.35,'a')
  ];
  const pool=[a,b,c,d,e,f];
  const all=Array.from({length:2**pool.length},(_,mask)=>targetTicket(pool.filter((_,i)=>mask&(1<<i)))).filter(Boolean);
  for(const minimum of [1.5,3,5,6,9,12,17,30,150]){
    const valid=all.filter(ticket=>reachesTarget(ticket,minimum));
    const {ticket,limited}=findTargetTicket(pool,minimum);
    assert.equal(limited,false);
    assert.equal(Boolean(ticket),Boolean(valid.length));
    if(ticket)assert.ok(Math.abs(ticket.chance-Math.max(...valid.map(t=>t.chance)))<1e-12);
  }
  assert.equal(findTargetTicket([f],2).ticket,null);
  const filled=findTargetTicket(pool,6,{keep:[a]}).ticket;
  assert.equal(filled.legs[0],a);
  assert.ok(reachesTarget(filled,6));
  assert.deepEqual(targetReplacements([a,d,e],a.key,pool,6).map(({leg:replacement,ticket})=>
    [replacement.key,...ticket.legs.slice(1).map(other=>other.key)]),[['c','d','e'],['b','d','e'],['f','d','e']]);
  assert.deepEqual(targetReplacements([a,d,e],'missing',pool,6),[]);
  assert.deepEqual(targetReplacements([a,d,e],a.key,pool,10,{allowBelow:true}).map(({leg,meetsTarget})=>
    [leg.key,meetsTarget]),[['b',true],['f',true],['c',false]]);
});

test('game-day inactives override an earlier questionable report and stay scoped to that matchup',async()=>{
  const checkTime=Date.parse('2026-11-15T16:40Z');
  const game={id:'week10',a:'SF',h:'DAL',espn:'123',date:'2026-11-15',time:'13:00'};
  const dated='2026-11-15T16:35Z',name='Test Receiver';
  const league={timestamp:dated,injuries:[{displayName:'SF',injuries:[{athlete:{displayName:name},status:'Questionable'}]}]};
  const gamecast={header:{competitions:[{id:'123'}]},injuries:[{team:{abbreviation:'SF'},injuries:[
    {athlete:{displayName:name},date:dated,status:'Out',details:{fantasyStatus:{abbreviation:'INACTIVE'}}},
    {athlete:{displayName:'Last Week'},date:'2026-11-08T16:35Z',status:'Out',details:{fantasyStatus:{abbreviation:'INACTIVE'}}}
  ]}]};
  const availability=await refreshNflAvailability([game],null,{now:checkTime,
    read:async url=>url.endsWith('/injuries')?league:gamecast});
  const context=fixture=>nflInjuryContext(availability,availability.teams,fixture,'SF','DAL',x=>x);
  assert.equal(context(game).report[0].status,'Inactive');
  assert.equal(context(game).report.length,1);
  assert.equal(context({...game,id:'week11'}).report[0].status,'Questionable');
  assert.equal(run({out:true,inactive:true}).cut,'Confirmed inactive');
  const unavailable=await refreshNflAvailability([game],availability,{now:checkTime+60000,read:async()=>null});
  assert.equal(unavailable,availability);
});

test('an injured lead back redistributes workload and older fantasy projections cannot override the shift',()=>{
  const game={id:'2026_10_KC_ATL',week:10,date:'2026-11-15',time:'13:00',a:'KC',h:'ATL'};
  const asOf=Date.parse('2026-11-15T16:40Z'),games=['g1','g2','g3','g4','g5'];
  const player=(id,name,rush)=>({id,name,pos:'RB',logs:games.map(game=>({game,rush,rushY:rush*4,targets:0}))});
  const [starter,backup,other]=[player('1','Lead Back',18),player('2','Next Back',3),player('3','Other Back',2)];
  const projections=(updated,week=10)=>parseSleeperNfl([{company:'rotowire',category:'proj',season_type:'regular',season:'2026',week,
    updated_at:updated,date:game.date,team:'KC',opponent:'ATL',player:{first_name:'Next',last_name:'Back',position:'RB'},
    stats:{rush_att:14,rush_yd:55,pts_ppr:16}}],2026,10,asOf);
  const current=projections(asOf-60000),old=projections(asOf-600000);
  const report=[{name:starter.name,status:'Inactive',date:'2026-11-15T16:35Z'}];
  const context=rows=>nflWorkload(game,'KC',[starter,backup,other],games,report,rows,asOf);
  const result=context(current).projection(backup,'Rushing',12);
  assert.ok(result.value>50);
  assert.equal(result.sleeper,55);
  assert.deepEqual(result.absences,[starter.name]);
  assert.equal(result.materialShift,true);
  assert.equal(result.opportunityKey,'rush');
  assert.equal(context(current).projection(backup,'Anytime TD',null).materialShift,true);
  assert.equal(context(current).projection(starter,'Rushing',72).out,true);
  const stale=context(old).projection(backup,'Rush Attempts',3);
  assert.equal(stale.sleeper,null);
  assert.ok(stale.value>3);
  const beforeLateNews=nflWorkload(game,'KC',[starter,backup,other],games,[],current,asOf);
  assert.equal(beforeLateNews.projection(backup,'Rushing',12,3).sleeper,55);
  const afterLateNews=beforeLateNews.projection(backup,'Rushing',12,3,asOf-30000);
  assert.equal(afterLateNews.sleeper,null);
  assert.equal(afterLateNews.value,15);
  assert.equal(mergeSleeperNfl(current,old),current);
  assert.equal(projections(asOf+1000),null);
  assert.equal(projections(asOf,11),null);
});

test('comparable games require a verified replacement appearance after the teammate had played for that team',()=>{
  const games=['too-early','first-together','comparable','teammate-played','missing-coverage','did-not-play','stat-conflict'];
  const starter={name:'Lead Receiver',logs:[{game:'first-together'},{game:'stat-conflict'}]};
  const player={name:'Next Receiver'};
  const offense=Array.from({length:11},(_,i)=>['Offensive player '+i,'WR',.8,0]);
  const backup=[player.name,'WR',.82,0], lead=[starter.name,'WR',.75,0];
  const snapsFor=game=>({
    'too-early':[...offense,backup], 'first-together':[...offense,backup,lead],
    comparable:[...offense,backup], 'teammate-played':[...offense,backup,lead],
    'missing-coverage':[backup], 'did-not-play':offense, 'stat-conflict':[...offense,backup]
  })[game];
  assert.deepEqual(nflReplacementGames(player,[starter.name],[starter,player],games,snapsFor),[{game:'comparable',snaps:.82}]);
});

test('a live role change can add a leg when comparable form supports it and removes an inactive leg',()=>{
  const backup=row({player:{id:'backup',name:'Next Receiver',team:'SF',pos:'WR'},
    form:{season:[14,20,24,8],last8:[14,20,24,8],last5:[14,20,24,8],venue:[14,20,24],home:[8],away:[14,20,24]},
    reads:[15,20,60],snaps:.27,workload:{usageShift:true,absences:['Test Receiver']}});
  const comparable=[80,70,90,82].map((value,i)=>({value,home:i===0,snaps:.85}));
  const rank=rows=>buildTicket(evaluate(rows,defaults,{now}).eligible,defaults,{rules:ticketRules(defaults)}).ticket.map(l=>l.name);
  assert.deepEqual(rank([row(),backup]),['Test Receiver']);
  assert.deepEqual(rank([row({out:true}),{...backup,replacement:{games:comparable}}]),['Next Receiver']);
  const changed=assess({...backup,replacement:{games:comparable}},'Over',defaults,{now,taken:new Set()});
  assert.equal(changed.context.formSource,'comparable-role');
  assert.equal(changed.form.season.n,4);
  assert.equal(changed.form.venue.n,3);
  assert.match(changed.reasons.join(' '),/4 games without Test Receiver/);
  const small=assess({...backup,replacement:{games:comparable.slice(0,3)}},'Over',defaults,{now,taken:new Set()});
  assert.equal(small.cut,'Last 8 hit rate');
  assert.equal(small.context.formSource,'full-season');
  assert.ok(small.flags.includes('Limited comparable-role history'));
  const expensive=assess({...backup,quote:{...backup.quote,over:-525},replacement:{games:comparable}},'Over',defaults,{now,taken:new Set()});
  assert.equal(expensive.cut,'Shrunk hit rate below the price');
});

test('a promoted back cannot qualify from backup numbers, and a supported role can still qualify for an Under',()=>{
  const backupHistory=[16,21,14,17,15,24,33,101], starterOut=['Lead Back'];
  const o={stat:'Rushing',player:{id:'promotion',name:'Next Back',team:'SF',pos:'RB'},
    quote:{...row().quote,line:89.5},projection:80,reads:[16,21,19,47,80],
    form:{season:backupHistory,last8:backupHistory,last5:backupHistory.slice(-5),venue:backupHistory,home:[],away:backupHistory},
    defense:{...row().defense,rank:rank(4),role:'rushing RBs'},
    workload:{usageShift:true,materialShift:true,absences:starterOut},
    replacement:{games:[{value:101,home:false,snaps:.79,opportunities:22}]}};
  assert.equal(run({...o,workload:{...o.workload,materialShift:false}},'Under').cut,null,'backup form used to pass');
  for(const side of ['Under','Over']){
    const leg=run(o,side,{...defaults,hit:0,sample:1});
    assert.equal(leg.cut,'Too few comparable workload games');
    assert.equal(leg.chance,null);
    assert.equal(leg.context.formSource,'limited-role');
    assert.equal(leg.form.season.hits,side==='Under'?0:1);
    assert.equal(leg.form.season.n,1);
  }
  const games=[66,75,78,82].map(value=>({value,home:false,snaps:.78}));
  const qualified=run({...o,replacement:{games}},'Under');
  assert.equal(qualified.cut,null);
  assert.equal(qualified.context.formSource,'comparable-role');
  assert.equal(qualified.form.season.hits,4);
  assert.equal(run({...o,replacement:{games}},'Under',{...defaults,sample:5}).cut,'Too few comparable workload games');
});

test('NFL tickets rank by estimated chance and mix sides with the existing game and TD caps',()=>{
  const prop=(player,game,side,chance,score,stat='Rushing')=>({player,game,side,chance,score,stat});
  const rows=[prop('a','1','Over',.90,1,'Anytime TD'),prop('b','2','Over',.89,2,'Anytime TD'),
    prop('c','2','Over',.80,2),prop('d','3','Over',.75,7),prop('e','3','Under',.67,1),prop('f','1','Under',.65,9)];
  const cfg={...defaults,legs:3};
  assert.deepEqual(buildNflTicket(rows,cfg).ticket.map(x=>x.player),['a','c','e']);
  assert.deepEqual(buildNflTicket(rows.filter(leg=>leg.side==='Over'),{...cfg,side:'Over'}).ticket.map(x=>x.player),['a','c','d']);
  assert.deepEqual(buildNflTicket(rows,cfg,{locked:[legKey(rows[0])]}).ticket.map(x=>x.player),['a','c','e']);
});

test('a receiving Over against a weak defense for his role qualifies, with reasons from each data source',()=>{
  const leg=run();
  assert.equal(leg.cut,null);
  const text=leg.reasons.join(' | ');
  for(const part of ['DAL ranks 30/32 vs outside WRs','vs projection 72.7','Cleared 60.5 in 7 of 8 (last 8)','underdog by 3.0 (game script)',
    'Model: SF 42% to win','Snaps 88% L3','starting corners allow 8.4'])assert.ok(text.includes(part),part);
});

test('the ten-step checks remove the legs the spec says to remove',()=>{
  assert.equal(run({defense:{...row().defense,rank:rank(16)}}).cut,'Defense rank vs role','step 4: a middle-third defense is not enough');
  assert.equal(run({projection:58}).cut,'Line vs projection','step 5');
  assert.equal(run({form:{...row().form,last8:[40,50,55,62,70,58,59,61]}}).cut,'Last 8 hit rate','step 6');
  assert.equal(run({snaps:.42}).cut,'Snap share under 50%','step 7');
  assert.equal(run({weather:{roof:'outdoors',wind:18}}).cut,'Wind or rain','step 2');
  assert.equal(run({weather:{roof:'dome'}}).cut,null,'domes are never cut');
  assert.equal(run({weather:{roof:'outdoors',wind:18}},'Over',{...defaults,weather:false}).cut,null,'the weather cut can be turned off');
  assert.equal(run({out:true}).cut,'Player listed out');
  assert.equal(run({quote:{...row().quote,over:-900}}).cut,'Shrunk hit rate below the price','step 10');
  assert.equal(run({game:{...row().game,iso:'2026-11-14T11:00:00Z'}}).cut,'Game already started or kickoff time missing');
});

test('a hit rate that conflicts with the role edge removes the leg even with a low hit-rate floor',()=>{
  const leg=run({form:{...row().form,last8:[40,50,55,62,70,58,59,30]}},'Over',{...defaults,hit:0});
  assert.equal(leg.checks['Hit rate vs role'],'Hit rate conflicts with role edge');
});

test('questionable players are flagged to re-check after inactives, and flagged harder inside 90 minutes',()=>{
  const leg=assess(row({status:'Questionable'}),'Over',defaults,{now:Date.parse('2026-11-15T20:30:00Z'),taken:new Set()});
  assert.ok(leg.flags.includes('Questionable: re-check after inactives'));
  assert.ok(leg.flags.includes('Game-day inactives pending'));
});

test('context lowers passing-game scores when the QB or offensive line is out',()=>{
  const base=run().score;
  assert.ok(run({qbOut:'Starter'}).score<base);
  assert.ok(run({olOut:['A','B']}).score<base);
  assert.ok(run({cbOut:['Corner']}).score>base);
});

test('QB and receiver legs correlate; opposite sides warn; touchdown legs are limited',()=>{
  const qb={game:'g',team:'SF',player:'qb',stat:'Passing',side:'Over',name:'QB'}, wr={game:'g',team:'SF',player:'wr',stat:'Receiving',side:'Over',name:'WR'};
  assert.equal(correlation(qb,wr),1);
  assert.equal(correlation({...qb,side:'Under'},wr),-1);
  assert.equal(correlation(qb,{...wr,team:'DAL'}),0);
  assert.match(warnings([{...qb,side:'Under'},wr])[0],/^Negative correlation/);
  const attempts={...qb,stat:'Pass Attempts'}, back={...wr,name:'Back',player:'rb',stat:'Rush Attempts'};
  assert.equal(correlation(attempts,back),-1);assert.equal(correlation(back,{...attempts,side:'Under'}),0);
  assert.match(warnings([attempts,back])[0],/throws more than usual rarely runs/);
  const rules=ticketRules({...defaults,stacks:true,tdMax:1});
  assert.equal(rules.sameGame(wr,[qb]),true);
  assert.equal(rules.sameGame({...wr,stat:'Rushing'},[qb]),false);
  assert.equal(rules.allow({stat:'Anytime TD'},[{stat:'First TD'}]),false);
});

test('the builder applies stacks and the touchdown limit',()=>{
  const legs=[{game:'g1',team:'SF',player:'qb',stat:'Passing',side:'Over',score:9,name:'QB'},{game:'g1',team:'SF',player:'wr',stat:'Receiving',side:'Over',score:8,name:'WR'},
    {game:'g2',team:'KC',player:'rb',stat:'Anytime TD',side:'Over',score:7},{game:'g3',team:'DET',player:'rb2',stat:'Anytime TD',side:'Over',score:6}];
  const pick=cfg=>buildTicket(legs,{...defaults,...cfg,legs:4},{rules:ticketRules({...defaults,...cfg})}).ticket.map(l=>l.player);
  assert.deepEqual(pick({}),['qb','rb']);
  assert.deepEqual(pick({stacks:true}),['qb','wr','rb']);
  assert.deepEqual(pick({stacks:true,tdMax:2}),['qb','wr','rb','rb2']);
});

test('hit rates shrink toward 50% harder than GOING UP',()=>{
  assert.equal(shrunk({hits:8,n:8}),16/24);
  const ticket=[{form:{season:{hits:8,n:8}},price:-110,game:'a'}];
  assert.ok(ticketMath(ticket,8).adjusted<ticketMath(ticket,5).adjusted);
  assert.equal(badWeather({roof:'outdoors',rain:.12}),true);
  assert.equal(badWeather({roof:'dome',wind:30}),false);
});

test('roles split receivers by where they are targeted and backs by how they are used',()=>{
  const logs=(o)=>[{targets:8,mid:1,air:110,rush:0,...o}];
  assert.equal(playerRole({pos:'WR',logs:logs({mid:3})}),'slot WRs (est.)');
  assert.equal(playerRole({pos:'WR',logs:logs({})}),'outside WRs');
  assert.equal(playerRole({pos:'RB',logs:[{targets:6,rush:10}]}),'receiving RBs');
  assert.equal(playerRole({pos:'RB',logs:[{targets:2,rush:18}]}),'rushing RBs');
});

test('kickoff converts Eastern clock times across daylight saving',()=>{
  assert.equal(kickoff('2026-11-15','13:00'),'2026-11-15T18:00:00.000Z');
  assert.equal(kickoff('2026-09-13','20:20'),'2026-09-14T00:20:00.000Z');
  assert.equal(kickoff('2026-11-15',''),null);
});

test('evaluate skips sides with no published price',()=>{
  const {screened}=evaluate([row({quote:{...row().quote,under:null}})],{...defaults,side:'Both'},{now});
  assert.deepEqual(screened.map(l=>l.side),['Over']);
});

test('legs are graded from the play-by-play, with snap counts marking players who did not play',async()=>{
  const {gradeLeg,playerGame}=await import('../site/nfl-parlay-tracking.mjs');
  // [posteam,type,yards,yardline,qtr,secs,drive,result,tdTeam,tdPlayer,passer,receiver,rusher,air,yac,complete,...,sack at 28]
  const play=(o)=>{const p=Array(29).fill(null);Object.entries(o).forEach(([i,v])=>p[i]=v);return p;};
  const events=[play({0:'SF',1:'pass',2:12,10:'qb',11:'wr',15:1}),play({0:'SF',1:'pass',2:0,10:'qb',11:'wr',15:0}),
    play({0:'SF',1:'pass',2:-7,10:'qb',15:0,28:1}),play({0:'SF',1:'run',2:5,12:'rb'}),play({0:'SF',1:'pass',2:30,10:'qb',11:'wr',15:1,8:'SF',9:'wr'})];
  const {values}=playerGame(events,'wr');
  assert.deepEqual([values.Receiving,values.Receptions,values['Anytime TD'],values['First TD']],[42,2,1,1]);
  assert.deepEqual([playerGame(events,'qb').values['Pass Attempts'],playerGame(events,'qb').values.Passing],[3,42],'the sack is not a pass attempt');
  const game={sa:24,sh:20}, leg={player:'wr',name:'Test Receiver',stat:'Receiving',side:'Over',line:40.5,tip:'2026-11-15T18:00:00Z'};
  const later=Date.parse('2026-11-16T12:00:00Z');
  assert.equal(gradeLeg(leg,game,events,[['Test Receiver','WR',.9,0]],later).result,'won');
  assert.equal(gradeLeg({...leg,player:'x',name:'Benched'},game,events,[['Test Receiver','WR',.9,0]],later).result,'void');
  assert.equal(gradeLeg({...leg,player:'x',name:'Unknown'},game,events,undefined,later).result,undefined,'without snap counts, wait');
  assert.equal(gradeLeg(leg,{sa:null,sh:null},events,undefined,later).result,undefined,'not final yet');
});

test('play-by-play grading agrees with the archive game logs on real games',{skip:!(await import('node:fs')).existsSync(new URL('../site/data/nfl-2026.json',import.meta.url))&&'no local snapshot'},async()=>{
  const {readFileSync}=await import('node:fs');
  const {playerGame}=await import('../site/nfl-parlay-tracking.mjs');
  const archive=JSON.parse(readFileSync(new URL('../site/data/nfl-2026.json',import.meta.url),'utf8'));
  const [id,events]=Object.entries(archive.events).at(-1);
  const receivers=[...new Set(events.filter(p=>p[1]==='pass'&&p[11]).map(p=>p[11]))];
  for(const r of receivers.slice(0,5)){
    const yards=events.filter(p=>p[1]==='pass'&&p[11]===r&&p[15]).reduce((a,p)=>a+p[2],0);
    assert.equal(playerGame(events,r).values.Receiving,yards,id+' '+r);
  }
});

test('touchdown props shrink toward their price, not toward 50%',()=>{
  const td=row({stat:'Anytime TD',quote:{line:.5,over:567,under:null,provider:'Kalshi',capturedAt:'2026-11-14T11:30:00Z'},projection:null,reads:[],
    form:{season:[0,0,0,0,0],last8:[0,0,0,0,0],last5:[0,0,0,0,0],venue:[0,0],home:[0,0,0],away:[0,0]}});
  const leg=assess(td,'Over',{...defaults,hit:0},{now,taken:new Set()});
  assert.ok(leg.chance<.15,'0 for 5 stays below the 15% price');
  assert.equal(leg.checks.Value,'Shrunk hit rate below the price');
});

test('NFL suggestion pools and ticket locks exclude Anytime TD No while keeping other Unders',()=>{
  const td=row({stat:'Anytime TD',quote:{...row().quote,line:.5,over:220,under:-260}});
  for(const [screen,cfg] of [[evaluate,defaults],[evaluateSameGame,sgpDefaults]]){
    const both=screen([td,row()],cfg,{now});
    assert.deepEqual(both.screened.filter(leg=>leg.stat==='Anytime TD').map(leg=>leg.side),['Over']);
    const unders=screen([td,row()],{...cfg,side:'Under'},{now});
    assert.deepEqual(unders.screened.map(leg=>[leg.stat,leg.side]),[['Receiving','Under']]);
  }
  const no={...run(td,'Under'),chance:.9,score:10};
  for(const build of [buildNflTicket,buildSameGame]){
    assert.deepEqual(build([no],defaults).ticket,[]);
    assert.equal(build([no],defaults,{locked:[legKey(no)]}).invalidLock,true);
  }
});

test('same-game screening supports an Under against a strong defense and withholds stale or unavailable legs',()=>{
  const low=[30,32,45,39,40,35,42,46];
  const under=row({projection:43,
    form:{season:low,last8:low,last5:low.slice(-5),venue:low.slice(-4),home:low.slice(0,4),away:low.slice(-4)},
    reads:[42,40,43],defense:{...row().defense,rank:rank(3),value:.04},
    sgpComparisons:[{value:38},{value:36},{value:44}]});
  const fresh=evaluateSameGame([under],sgpDefaults,{now});
  assert.deepEqual(fresh.eligible.map(leg=>leg.side),['Under']);
  assert.equal(fresh.eligible[0].sgp.comparable.hits,3);
  assert.match(fresh.eligible[0].reasons.join(' · '),/3\/3 vs similar defenses/);
  const stale={...under,quote:{...under.quote,capturedAt:'2026-11-14T09:00:00Z'}};
  assert.equal(evaluateSameGame([stale],sgpDefaults,{now}).eligible.length,0);
  assert.equal(evaluateSameGame([{...under,out:true}],sgpDefaults,{now}).eligible.length,0);
  assert.equal(evaluateSameGame([under],{...sgpDefaults,side:'Over'},{now}).eligible.length,0);
});

test('comparable-defense support opens its own pool without changing the main parlay screen',()=>{
  const candidate=row({defense:{...row().defense,rank:rank(16)},
    sgpComparisons:[{value:76},{value:82},{value:70}]});
  const cfg={...sgpDefaults,side:'Over'};
  assert.equal(evaluate([candidate],cfg,{now}).eligible.length,0);
  assert.equal(evaluateSameGame([candidate],cfg,{now}).eligible.length,1);
  candidate.sgpComparisons=[{value:10},{value:32},{value:50}];
  assert.equal(evaluateSameGame([candidate],cfg,{now}).screened[0].cut,'Similar-defense results conflict');
});

test('similar-defense profiles never use the comparison game or a future game to characterize the opponent',()=>{
  const game=(id,d,a,h)=>({id,date:'2026-10-'+d,a,h});
  const schedule=[game('a1','01','CLE','NYG'),game('a2','02','CIN','NYG'),game('a3','03','MIN','NYG'),
    game('b1','04','SEA','DAL'),game('b2','05','CHI','DAL'),game('b3','06','BUF','DAL'),
    game('older','11','SF','NYG'),game('future','22','GB','NYG')];
  const events=Object.fromEntries(schedule.map(g=>[g.id,Array.from({length:20},()=>{
    const p=[g.a,'run',g.id==='older'||g.id==='future'?50:4];
    p[12]='back';
    return p;
  })]));
  const profiles=defenseProfiles(schedule,events,{});
  const input={date:'2026-10-21',opp:'DAL',stat:'Rushing',player:{team:'SF',pos:'RB',logs:[{game:'older',rushY:53}]}};
  assert.deepEqual(similarDefenseGames(profiles,input,'rushY'),[{opponent:'NYG',date:'2026-10-11',value:53,distance:0,profile:{kind:'rush',target:[4,1,0],past:[4,1,0]}}]);
  assert.equal(profiles.before('NYG','2026-10-03','rush'),null);
  assert.notDeepEqual(profiles.before('NYG','2026-10-23','rush'),profiles.before('DAL','2026-10-23','rush'));
});

test('same-game tickets keep their game, use distinct players and avoid opposed passing legs',()=>{
  const leg=(player,stat,side,score,game='SF_DAL')=>({date:'2026-11-15',game,team:'SF',player,stat,side,score,line:30});
  const qb=leg('QB','Passing','Over',9), receiver=leg('WR','Receiving','Under',8);
  const duplicate=leg('WR','Receptions','Under',7), rb=leg('RB','Rushing','Over',6);
  const te=leg('TE','Receiving','Over',5), other=leg('other','Passing','Over',9,'PIT_BAL');
  const cfg={...sgpDefaults,legs:3};
  const options=[qb,receiver,duplicate,rb,te,other];
  const {ticket}=buildSameGame(options,cfg);
  assert.equal(ticket.length,3);
  assert.deepEqual(new Set(ticket.map(l=>l.game)),new Set(['SF_DAL']));
  assert.equal(new Set(ticket.map(l=>l.player)).size,3);
  const locked=buildSameGame(options,cfg,{locked:[legKey(qb)]});
  assert.deepEqual(locked.ticket.map(l=>l.player),['QB','RB','TE']);
  assert.equal(buildSameGame(options,cfg,{locked:[legKey(qb),legKey(receiver)]}).invalidLock,true);
});


test('a leg’s chance is the market’s, a wide margin or plus-money attempts Over is cut, and plus money is flagged',()=>{
  const quote=(over,under,more={})=>({...row().quote,over,under,...more}), at=(o,cfg={})=>run(o,'Over',{...defaults,hit:0,requireValue:false,...cfg});
  const fair=at({quote:quote(-150,130)});
  assert.ok(Math.abs(ticketChance(fair)-.6/(.6+100/230))<1e-9);assert.equal(fair.cut,null);
  assert.ok(Math.abs(at({quote:quote(-150,null,{otherSide:130})}).fair-fair.fair)<1e-9,'an alternate keeps its hidden side for the margin');
  assert.equal(at({quote:quote(-300,130)}).cut,'Bookmaker margin over 15%');
  assert.ok(at({quote:quote(-130,-110)}).flags.some(x=>/Wide margin/.test(x)));
  const plus=at({quote:quote(120,-140)});
  assert.equal(plus.cut,null);assert.ok(plus.flags.some(x=>/Plus money/.test(x)));
  assert.equal(favoredUnder({...plus,date:'2026-12-28',side:'Under',price:-150,hold:.05}),true);
  for(const miss of [{side:'Over'},{price:-135},{price:-300},{hold:.07},{hold:null},{date:'2026-12-27'},{alternate:true},{stat:'Anytime TD'}])
    assert.equal(favoredUnder({...plus,date:'2026-12-28',side:'Under',price:-150,hold:.05,...miss}),false,JSON.stringify(miss));
  const attempts={stat:'Rush Attempts',player:{...row().player,pos:'RB'},quote:quote(120,-140)};
  assert.equal(at(attempts).checks['Plus-money attempts'],'Plus-money Rush Attempts Over');
  assert.equal(at(attempts,{plusAttempts:true}).checks['Plus-money attempts'],null);
});

test('NFL Builder Legs use genuine easier overs and preserve the exact contract threshold',()=>{
  const price={...row().quote,line:49.5,referenceLine:60.5,alternate:true,over:-300,under:null};
  const {eligible}=nflBuilderLegs([row({quote:price}),row({quote:{...price,line:60.5}}),
    row({quote:{...price,over:-401}}),row({quote:price,status:'Questionable'}),row({quote:price,out:true})],
    defaults,{minPrice:-400,maxPrice:-150,now});
  assert.equal(eligible.length,1);
  assert.equal(eligible[0].side,'Over');
  assert.equal(eligible[0].line,49.5);
  assert.equal(eligible[0].referenceLine,60.5);
});
