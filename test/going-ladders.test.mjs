import test from 'node:test';
import assert from 'node:assert/strict';
import {amendSettings,canPlace,confirmWagerPrice,easternInput,easternTime,goalReached,goalStatus,newLadder,recordWager,
  resolveWager,settleWager,stakeChoices,weekendPreset} from '../site/going-ladders-core.mjs';
import {collectGoingOffers,gradeGoingGame,gradeGoingWager} from '../site/going-ladders-data.mjs';
import {planLadder,prefersWait} from '../site/going-ladders-plan.mjs';
import {goingOfferEvidence,goingWinnerEvidence} from '../site/going-ladders-evidence.mjs';

const now=Date.parse('2026-12-04T17:00:00Z'), hour=3600000;
const settings=(edits={})=>({...weekendPreset(now),from:now-hour,until:now+56*hour,goal:8000,...edits});
const offer=(key,tip=1,settle=4,rest={})=>({key,tip:now+tip*hour,settle:now+settle*hour,checked:now-60000,price:100,
  priceProbability:.5,probability:.5,book:'DraftKings',sport:'nba',kind:'prop',...rest});
const record=(s={},stake=2000)=>recordWager(newLadder(settings(s),now),offer('first'),stake,'+100',now);
const outcome=(run,result,when=now+4*hour)=>settleWager(run,run.wagers.at(-1).id,result,when,'Official final');

test('the editable Friday to Sunday preset uses Eastern wall times, including DST',()=>{
  const rules=weekendPreset(Date.parse('2026-10-29T22:00Z'));
  assert.equal(easternInput(rules.from),'2026-10-30T00:00');
  assert.equal(easternInput(rules.until),'2026-11-01T23:59');
  assert.equal((rules.until+1-rules.from)/hour,73);
  assert.ok(Number.isNaN(easternTime('2026-03-08T02:30')));
  assert.equal(rules.initial,2000);
  assert.equal(rules.goal,100000);
});

test('protect original funds after a win and keep those funds out of all later stakes',()=>{
  const pending=record({protectMode:'recover',countProtected:false});
  assert.equal(pending.bank.available,0);
  const won=outcome(pending,'won');
  assert.deepEqual(won.bank,{available:2000,protected:2000,recovered:true});
  assert.deepEqual(stakeChoices(won.bank.available,won.settings),[2000,1000]);
  const next=recordWager(won,offer('later',27,30),2000,'+100',now+25*hour);
  const lost=outcome(next,'lost',now+30*hour);
  assert.equal(lost.bank.available,0);
  assert.equal(lost.bank.protected,2000);
});

test('partial stakes and the three sweep modes preserve cent balances and cap fixed sweeps at profit',()=>{
  assert.deepEqual(stakeChoices(1700,settings({stakeMode:'percent',stakeValue:40})),[680,340]);
  assert.deepEqual(stakeChoices(1250,settings({stakeMode:'fixed',stakeValue:2000})),[1250,625]);
  const stake={stake:1000,price:150},bank={available:700,protected:300,recovered:false};
  for(const [mode,value,saved] of [['profit-fixed',1700,1500],['profit-percent',40,600],['return-percent',40,1000]]){
    const won=resolveWager(bank,stake,'won',settings({protectMode:mode,protectValue:value}));
    assert.equal(won.saved,saved);
    assert.equal(won.returned,2500);
    assert.equal(won.available+won.protected,3500);
  }
  const loss=resolveWager(bank,stake,'lost',settings({protectMode:'return-percent',protectValue:40}));
  assert.deepEqual([loss.available,loss.protected,loss.saved],[700,300,0]);
});

test('pushes and voids refund the stake exactly once, respect the daily slot, and skip sweeps',()=>{
  for(const result of ['push','void']){
    const pending=record({upfront:300,protectMode:'return-percent',protectValue:75},600);
    const graded=outcome(pending,result);
    assert.equal(graded.bank.available,1700);
    assert.equal(graded.bank.protected,300);
    assert.equal(graded.wagers[0].returned,600);
    assert.equal(graded.wagers[0].saved,0);
    assert.equal(outcome(graded,result),null);
    assert.equal(canPlace(graded,now+5*hour),false);
  }
});

test('a price confirmation updates payout, and edits leave the pending stake and sweep intact',()=>{
  const pending=record({protectMode:'profit-percent',protectValue:50},1000);
  const timed=confirmWagerPrice(pending,pending.wagers[0].id,'+200',now+1000);
  assert.equal(timed.wagers[0].stake,1000);
  assert.equal(confirmWagerPrice(timed,timed.wagers[0].id,'+250 junk',now+2000),null);
  assert.equal(confirmWagerPrice(timed,timed.wagers[0].id,'+250',now+hour),null);
  const changed=amendSettings(timed,{...timed.settings,protectValue:0,goal:3800},now+2000);
  const settled=outcome(changed,'won');
  assert.equal(settled.wagers[0].returned,3000);
  assert.equal(settled.bank.protected,1000);
  assert.equal(goalReached(settled),true);
  assert.equal(goalReached({...settled,settings:{...settled.settings,countProtected:false}}),false);
});

test('late settlement credits funds without claiming timely completion',()=>{
  const run=record({goal:4000,until:now+4*hour});
  const late=outcome(run,'won',now+4*hour+1);
  assert.equal(late.bank.available,4000);
  assert.equal(goalReached(late),false);
  assert.equal(goalReached(outcome(run,'won')),true);
});

test('exact small-menu plan matches two bets, or a push followed by a long shot, without overlapping',()=>{
  const run=newLadder(settings({frequency:'sequential'}),now);
  const rows=[offer('one',1,4,{refund:.1,probability:.4}),offer('overlaps',2,5),
    offer('last',5,8,{probability:.6}),offer('long',5,8,{price:300,priceProbability:.25,probability:.22})];
  const plan=planLadder(run,rows,now);
  const first=plan.choices.find(c=>c.offer.key==='one'&&c.stake===2000);
  assert.ok(Math.abs(first.chance-(.4*.6+.1*.22))<1e-12);
  assert.equal(plan.exact,true);
  const daily=planLadder({...run,settings:{...run.settings,frequency:'daily'}},rows,now);
  assert.equal(daily.choices.find(c=>c.offer.key==='one'&&c.stake===2000).chance,0);
  assert.equal(daily.best.offer.key,'long');
});

test('wait and stake alternatives compare on the same pool, with real protection and deadline effects',()=>{
  const rows=[offer('early',1,4),offer('tomorrow',26,29,{price:300,priceProbability:.25,probability:.3})];
  const s=settings({goal:8000});
  const run=newLadder(s,now), before=planLadder(run,rows,now);
  assert.equal(before.wait.chance,.3);
  assert.equal(before.bestChance,.3);
  const protectedPlan=planLadder(newLadder({...s,upfront:300},now),rows,now);
  assert.equal(protectedPlan.unprotected,.3);
  assert.ok(protectedPlan.bestChance<protectedPlan.unprotected);
  const unavailable=planLadder(newLadder({...s,until:now+3*hour},now),rows,now);
  assert.equal(unavailable.status,'noPath');
  assert.equal(unavailable.menu.length,0);
});

test('collects exact same-book prices and rejects stale, missing-side, whole, and mismatched quotes',()=>{
  const g={id:'401',iso:new Date(now+hour).toISOString(),a:'LAL',h:'BOS'};
  const source=new Date(now-60000).toISOString();
  const data={inputs:{nba:{market:{checked:source,games:[{...g,books:[
    {name:'DraftKings',away:135,home:-155,spread:-3.5,total:229},
    {name:'Fanatics',away:130,home:-150,total:228.5,over:-108,under:-112},
    {name:'Caesars',away:140,home:-160,checked:new Date(now-46*60000).toISOString()}
  ]}]},models:{games:{},generated_at:source}}}};
  const {offers,coverage}=collectGoingOffers(data,now);
  assert.equal(offers.length,6);
  assert.equal(offers.find(o=>o.book==='Fanatics'&&o.side==='Over').price,-108);
  assert.equal(offers.find(o=>o.book==='DraftKings'&&o.side==='home').price,-155);
  assert.deepEqual([coverage.stale,coverage.unpriced,coverage.integerGameLines],[1,1,1]);
  const plan=planLadder(newLadder(settings({books:['Fanatics'],markets:['total']}),now),offers,now);
  assert.equal(plan.menu.length,0);
  assert.equal(coverage.evidenceExcluded,6);
});

test('auto-grading verifies the original game and grades exact spread and total including pushes',async()=>{
  const summary={header:{id:'401',competitions:[{id:'401',endDate:new Date(now+3*hour).toISOString(),
    status:{type:{name:'STATUS_FINAL',completed:true}},
    competitors:[{homeAway:'away',score:'108',team:{abbreviation:'LAL'}},{homeAway:'home',score:'110',team:{abbreviation:'BOS'}}]}]}};
  const pick={id:'401',sport:'nba',a:'LAL',h:'BOS',kind:'spread',side:'home',line:-2,tip:now+hour};
  assert.equal(gradeGoingGame(pick,summary),'push');
  assert.equal(gradeGoingGame({...pick,kind:'total',side:'Over',line:217.5},summary),'won');
  assert.equal(gradeGoingGame({...pick,a:'ATL'},summary),null);
  const grade=await gradeGoingWager({offer:pick},now+4*hour,async()=>summary);
  assert.equal(grade.result,'push');
  assert.equal(grade.settled,now+3*hour);
  assert.equal(grade.settledFrom,'ESPN end time');
  // ESPN NBA summaries often omit endDate: the last play's wall clock is used, not the time the grade was checked.
  const noEnd=structuredClone(summary);delete noEnd.header.competitions[0].endDate;
  const lastPlay=now+2.5*hour;
  noEnd.plays=[{wallclock:new Date(now+2*hour).toISOString()},{wallclock:new Date(lastPlay).toISOString()},{wallclock:'bad'}];
  const byPlay=await gradeGoingWager({offer:pick},now+6*hour,async()=>noEnd);
  assert.deepEqual([byPlay.settled,byPlay.settledFrom],[lastPlay,'ESPN last play']);
  delete noEnd.plays;
  const unknown=await gradeGoingWager({offer:pick},now+6*hour,async()=>noEnd);
  assert.deepEqual([unknown.settled,unknown.settledFrom],[now+6*hour,'Time checked']);
});

test('a large model disagreement is retained for review and capped for ladder ranking',()=>{
  const g={id:'401',iso:new Date(now+hour).toISOString(),a:'LAL',h:'BOS'};
  const data={inputs:{nba:{market:{checked:new Date(now-60000).toISOString(),
    games:[{...g,books:[{name:'DraftKings',away:-5000,home:2200}]}]},models:{
    generated_at:new Date(now-120000).toISOString(),games:{401:{has_forecast:true,away:'LAL',home:'BOS',headline:{p_home:.55}}}
  }}}};
  const row=collectGoingOffers(data,now).offers.find(o=>o.side==='home');
  assert.equal(row.rawProbability,.55);
  assert.equal(row.benchmarkSource,'paired no-vig');
  assert.ok(row.probability<.044);
  assert.equal(row.recommendable,false);
});

test('ladder ranks feasible NBA paths before NFL, then uses high-agreement fallbacks',()=>{
  const s=settings({goal:4000});
  const run=newLadder(s,now);
  const nba=offer('nba',1,4,{probability:.65,recommendable:true});
  const nfl=offer('nfl',2,6,{sport:'nfl',probability:.73,recommendable:true});
  const other=offer('cbb',2,6,{sport:'cbb',probability:.89,recommendable:true});
  const rejected=offer('nhl',2,6,{sport:'nhl',probability:.99,recommendable:false});
  assert.equal(planLadder(run,[other,nfl,nba,rejected],now).best.offer.key,'nba');
  assert.equal(planLadder(run,[other,nfl,rejected],now).best.offer.key,'nfl');
  assert.equal(planLadder(run,[other,rejected],now).best.offer.key,'cbb');
  const lateNba={...nba,tip:now+27*hour,settle:now+30*hour};
  const waiting=planLadder(run,[nfl,lateNba],now);
  assert.ok(prefersWait(waiting.wait,waiting.best));
  assert.equal(waiting.bestChance,.65);
});

test('secondary sports require a matching version, two books, historical depth and live agreement',()=>{
  const row={kind:'moneyline',sport:'cbb',modelVersion:'college-v1',modelProbability:true,rawProbability:.89,benchmark:.86};
  const bins={'cbb|college-v1|80+':{n:60,wins:53,slates:14,rate:53/60,lower:.77,average:.88}};
  assert.equal(goingOfferEvidence(row,bins,2)?.n,60);
  assert.equal(goingOfferEvidence(row,bins,1),null);
  assert.equal(goingOfferEvidence({...row,modelVersion:'college-v2'},bins,2),null);
  assert.equal(goingOfferEvidence({...row,modelProbability:false},bins,2),null);
  assert.equal(goingOfferEvidence({...row,benchmark:.64},bins,2),null);
  assert.equal(goingOfferEvidence(row,{'cbb|college-v1|80+':{...bins['cbb|college-v1|80+'],slates:3}},2),null);
});

test('NBA props require same-book later-slate results and a current model and market check',()=>{
  const test={provider:'DraftKings',n:30,trainSlates:8,testN:15,testSlates:4,testWins:12,brier:.18,baseline:.2,probability:.75};
  const row={kind:'prop',sport:'nba',rawProbability:.75,benchmark:.72,leg:{provider:'DraftKings',ladderEvidence:test}};
  assert.equal(goingOfferEvidence(row,{},0)?.n,15);
  assert.equal(goingOfferEvidence({...row,leg:{...row.leg,provider:'Fanatics'}},{},0),null);
  assert.equal(goingOfferEvidence({...row,benchmark:.4},{},0),null);
  assert.equal(goingOfferEvidence({...row,sport:'nhl'},{},0),null);
});

test('winner evidence deduplicates revisions and rejects late predictions and unsettled outcomes',()=>{
  const iso=t=>new Date(t).toISOString();
  const rows=[0,1,2].map(i=>({sport:'nba',game:String(i),date:'2026-12-03',market:'Winner',
    at:iso(now-26*hour),start:iso(now-25*hour),graded:iso(now-22*hour),result:'won',tools:{'nba-model':{prob:.75}}}));
  const valid=[rows[0],{...rows[0],at:iso(now-25.5*hour),result:'lost'},
    {...rows[1],at:iso(now-24*hour)},{...rows[2],graded:iso(now+hour)}];
  const bins=goingWinnerEvidence(valid,now);
  assert.equal(bins['nba||70–79'].n,1);
  assert.equal(bins['nba||70–79'].wins,0);
});

test('a winning result with no reported end time after the deadline leaves the goal unconfirmed, not missed',()=>{
  // Goal 4000 from a 2000 stake at even money; deadline 5 hours after now; game starts in 1 hour.
  const s={goal:4000,until:now+5*hour,protectMode:'none'};
  const pending=record(s);
  const late=now+8*hour;
  const checked=settleWager(pending,pending.wagers.at(-1).id,'won',late,'ESPN final',late,'Time checked');
  assert.equal(goalReached(checked),false);
  assert.equal(goalStatus(checked),'unconfirmed');
  assert.equal(planLadder(checked,[],late).status,'unconfirmed');
  const known=settleWager(pending,pending.wagers.at(-1).id,'won',late,'ESPN final',now+3*hour,'ESPN last play');
  assert.equal(goalStatus(known),'reached');
  const missed=settleWager(pending,pending.wagers.at(-1).id,'won',late,'ESPN final',late,'ESPN end time');
  assert.equal(goalStatus(missed),'not_reached');
});
