import test from 'node:test';
import {rosterMap} from '../scripts/nba-rosters.mjs';
import {parlayData} from '../site/nba.mjs';
import {current as S} from '../site/ui.mjs';
import assert from 'node:assert/strict';
import {nbaName} from '../site/nba-names.mjs';
import {normName} from '../site/quote-core.mjs';
import {marketName} from '../scripts/market-data.mjs';
import {kalshiOver} from '../site/market-chance.mjs';
import {absentSource,voidAbsentPlayer} from '../scripts/nba-inactive-backfill.mjs';
import {freezeSets,makeTickets,nearTip,nextNight,gradeLog} from '../scripts/auto-tickets.mjs';
import {defaults,evaluate,nbaLegEstimate,nbaEstimateSource} from '../site/nba-parlay-engine.mjs';

test('NBA nicknames and suffixes match across feeds',()=>{
  for(const same of [nbaName,normName,marketName]){
    assert.equal(same('Alexandre Sarr'),same('Alex Sarr'));
    assert.equal(same("Nah'Shon Hyland"),same('Bones Hyland'));
    assert.equal(same('Nicolas Claxton'),same('Nic Claxton'));
    assert.equal(same('Airious Bailey'),same('Ace Bailey'));
    assert.notEqual(same('Olivier Sarr'),same('Alex Sarr'));
  }
  assert.equal(nbaName('Craig Porter Jr.'),nbaName('Craig Porter'));
  assert.equal(nbaName('Isaiah Stewart II'),nbaName('Isaiah Stewart'));
  assert.equal(nbaName('Ivica Zubac'),'ivicazubac');
  assert.notEqual(nbaName('Lauri Markkanen'),'laurimarkkan');
});

test('Kalshi’s fair chance needs a tight two-sided quote at the same line',()=>{
  const q=(over,under,line=5.5,provider='Kalshi')=>[{provider,line,over,under}];
  assert.ok(Math.abs(kalshiOver(q(-150,145),5.5)-.6/(.6+100/245))<1e-9);
  assert.equal(kalshiOver(q(-150,145),6.5),null);
  assert.equal(kalshiOver(q(-150,110),5.5),null,'too wide');
  assert.equal(kalshiOver(q(-150,null),5.5),null);
  assert.equal(kalshiOver(q(-150,145,5.5,'DraftKings'),5.5),null);
  assert.equal(nbaLegEstimate({price:-150,pairedPrice:120,kalshiFair:.55}),.55);
  assert.equal(nbaEstimateSource({price:-150,pairedPrice:120,kalshiFair:.55}),'kalshi');
});

test('a DraftKings leg is void a day later when the player is not in the complete box score',()=>{
  const now=Date.parse('2026-12-27T12:00:00Z'), players=new Map(Array.from({length:20},(_,i)=>[String(i),{}]));
  const leg={provider:'DraftKings',player:'99',team:'BOS',tip:'2026-12-26T00:00:00Z'}, box={a:'BOS',h:'NY',players};
  assert.equal(voidAbsentPlayer(leg,box,now).resultSource,absentSource);
  for(const [l,b,at] of [[{...leg,player:'3'},box,now],[{...leg,provider:'Kalshi'},box,now],[{...leg,team:'LAL'},box,now],[leg,undefined,now],
    [leg,{...box,players:new Map([...players].slice(0,10))},now],[leg,box,Date.parse('2026-12-26T06:00:00Z')],[{...leg,result:'won'},box,now]])
    assert.notEqual(voidAbsentPlayer(l,b,at).resultSource,absentSource);
});

const quote=(player,matchup,tip,american=-120)=>({status:'ok',sport:'NBA',book:'Fanatics',player,matchup,tip,market:'Points',line:9.5,side:'Over',american,
  fair:.52,gap:0,flags:[],check:{verdict:'Supports'}});
test('auto tickets use each player once per book, and belong to the night their games start',()=>{
  const tip='2026-12-28T00:00:00Z', games=['A@B','C@D','E@F','G@H','I@J'];
  const quotes=games.flatMap(g=>[1,2,3].map(n=>quote(g+n,g,tip)));
  const tickets=makeTickets(quotes);
  assert.ok(tickets.length>=2);
  const used=tickets.flatMap(t=>t.legs.map(l=>l.player));
  assert.equal(new Set(used).size,used.length);
  const mixed=nextNight([...quotes,quote('late','K@L','2026-12-29T01:00:00Z')],'2026-12-27T20:00:00Z');
  assert.equal(mixed.date,'2026-12-27');assert.equal(mixed.quotes.length,quotes.length);
  assert.equal(nextNight([quote('x','K@L','2026-12-29T01:00:00Z')],'2026-12-28T05:30:00Z').date,'2026-12-28');
  const log=[{date:'2026-12-24',night:'2026-12-25',legs:[{key:'k',american:-110}]}];
  assert.equal(gradeLog(log,new Map([['2026-12-25|k',true]]))[0].status,'won');
});

test('rosters need all 30 teams, and a traded player is on his new team from that day on',async()=>{
  const codes=Array.from({length:30},(_,i)=>'T'+i), known=new Set(codes);
  const league=codes.map((c,t)=>({team:{abbreviation:c},athletes:Array.from({length:12},(_,i)=>({id:t+'-'+i}))}));
  assert.equal(rosterMap(league,known)['3-1'],'T3');
  assert.equal(rosterMap(league.slice(1),known),null);
  assert.equal(rosterMap([null,...league.slice(1)],known),null);
  assert.equal(rosterMap([{...league[0],athletes:[]},...league.slice(1)],known),null);
  const log=['g1','2026-12-20','BOS','NY','home',30,20,2,5,5,15,5,3,2,1,7,1], quote={player:'A Guard',market:'Points',line:18.5,over:-110,under:-110,provider:'Kalshi',capturedAt:'2026-12-28T12:00:00Z'};
  const old={route:S.route,data:S.data,day:S.day,games:S.games,injuries:S.injuries,f:S.f};
  try{
    const teamsOn=day=>{
      Object.assign(S,{route:{id:'nba-parlays',sport:'NBA'},day,injuries:{},f:{},games:[{id:'9',a:'BOS',h:'MIA',iso:day+'T23:00Z',status:'FUT'},{id:'8',a:'LAL',h:'DEN',iso:day+'T23:00Z',status:'FUT'}],
        data:{teams:{},players:{p:['A Guard','G','','BOS']},pg:{p:[log]},tg:{},shots:{},dates:{},first:{},assists:{},roster:{day:'2026-12-28',players:{p:'LAL'}}}});
      return parlayData([quote]).rows.map(r=>[r.player.team,!!r.player.newTeam,r.opp]);
    };
    assert.deepEqual(teamsOn('2026-12-28'),[['LAL',true,'DEN']]);
    assert.deepEqual(teamsOn('2026-12-27'),[['BOS',false,'MIA']]);
  }finally{Object.assign(S,old);}
});

test('parlay legs: a wide Kalshi quote is cut, and layoffs and two weak plus-money bets are flagged',()=>{
  const now=Date.parse('2026-12-28T16:00Z'), sample=[4,4,9,9,9,9,9,9,9,9];
  const row=(o={},q={})=>({date:'2026-12-28',game:{id:'1',iso:'2026-12-28T23:00Z',status:'FUT',h:'DET'},player:{id:'p',name:'P',team:'DET',pos:'SG'},opp:'CHI',stat:'Rebounds',spread:6,total:220,
    quote:{line:6.5,over:-110,under:-110,provider:'Kalshi',capturedAt:'2026-12-28T15:50Z',...q},avg:8,form:{season:sample,last10:sample,last5:sample.slice(-5),venue:sample,home:sample,away:[]},reads:[7,8,9],
    typeDeltas:[],posRank:{rank:28,total:30},pace:100,threeRate:.4,out:false,injuryReport:true,absences:[],...o});
  const leg=(o,q,cfg={})=>evaluate([row(o,q)],{...defaults,side:'Over',...cfg},{now}).screened[0];
  assert.equal(leg().checks['Kalshi spread'],null);
  assert.match(leg({}, {over:-120,under:-110}).checks['Kalshi spread'],/6 cents/);
  assert.equal(leg({}, {over:-120,under:-110,provider:'DraftKings'}).checks['Kalshi spread'],null);
  assert.equal(leg({}, {over:-120,under:-110},{frozen:true}).checks['Kalshi spread'],null);
  assert.ok(leg({daysOff:30}).flags.some(f=>/First game in 30 days.*7 fewer/.test(f)));assert.ok(!leg({daysOff:3}).flags.some(f=>/First game/.test(f)));
  assert.ok(leg({}, {over:120,under:-150,provider:'DraftKings'}).flags.some(f=>/Plus-money Rebounds Over/.test(f)));
  assert.ok(!leg({}, {over:-120,under:-110,provider:'DraftKings'}).flags.some(f=>/Plus-money/.test(f)));
});
test('a second ticket set is saved near tip-off beside the overnight one',()=>{
  const q=[{tip:'2026-12-29T00:30:00Z'},{tip:'2026-12-29T02:00:00Z'}];
  assert.deepEqual(['2026-12-28T22:59:00Z','2026-12-28T23:00:00Z','2026-12-29T00:29:00Z','2026-12-29T00:31:00Z'].map(t=>nearTip(q,t)),[false,true,true,false]);
  assert.equal(nearTip([],'2026-12-28T23:00:00Z'),false);
  const t=(createdAt,set)=>({date:'d',book:'b',preset:'p',createdAt,...(set?{set}:{})});
  assert.deepEqual(freezeSets([t('1'),t('2'),t('3','tip'),t('4','tip')]).map(x=>x.createdAt),['1','3']);
});
