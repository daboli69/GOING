import test from 'node:test';
import assert from 'node:assert/strict';
import {courtDefense,courtField,pra} from '../site/nba-court.mjs';
import {courtMatchupBoost} from '../site/nba-court-boost.mjs';

const minutesLog=(id,opponent,points,rebounds,assists)=>[id,'2026-11-15','MIN',opponent,'home',32,points,0,assists,rebounds];
const player=(id,name,points,rebounds,assists)=>({id,name,pos:'SG',team:'MIN',min:32,
  logs:[minutesLog('previous','POR',points,rebounds,assists)]});
const slate=[{id:'today',h:'MIN',a:'POR'}];
const players=[player('edwards','Anthony Edwards',30,7,5),player('a','A',15,11,8),player('b','B',22,3,4)];

test('King of the Court uses PRA for form and defense, including rebounds and assists',()=>{
  const defense=courtDefense(players);
  assert.equal(pra(players[0].logs[0]),42);
  assert.equal(pra(minutesLog('missing','POR',12,null,3)),null);
  assert.equal(defense.teams.get('POR').top,42);
  assert.equal(defense.teams.get('POR').counts[0],1);
  const {rows}=courtField(players,slate,defense);
  assert.ok(rows.find(x=>x.id==='a').projected>rows.find(x=>x.id==='b').projected);
});

test('King of the Court reruns the slate with Out players removed and preserves total probability',()=>{
  const defense=courtDefense(players);
  const before=courtField(players,slate,defense);
  const after=courtField(players,slate,defense,{statusFor:p=>p.id==='edwards'?'Out':p.id==='a'?'Questionable':null});
  assert.deepEqual(after.excluded,['Anthony Edwards']);
  assert.equal(after.rows.length,2);
  assert.ok(after.rows[0].lead>before.rows.find(p=>p.id===after.rows[0].id).lead);
  assert.ok(Math.abs(after.rows.reduce((sum,p)=>sum+p.lead,0)-1)<1e-10);
});

test('King of the Court boosts favorable matchup components within both projection caps',()=>{
  const evidence={type:'A',typeDeltas:[5,6,7,8,9],position:'SG',own:{rebounds:8,assists:9},
    opponent:{pra:50,rebounds:20,assists:15,games:8},league:{pra:45,rebounds:12,assists:8}};
  const result=courtMatchupBoost(40,evidence);
  assert.equal(result.boost,1);
  assert.deepEqual(result.reasons.map(reason=>reason.split(' ').slice(0,2).join(' ')),['Type A','Rebounds vs','Assists vs']);
  assert.equal(courtMatchupBoost(20,evidence).boost,.6);
  assert.equal(courtMatchupBoost(40,{...evidence,typeDeltas:[10,10,10,10],opponent:{...evidence.opponent,games:4}}).boost,0);
  assert.equal(courtMatchupBoost(40,{...evidence,typeDeltas:[-2,-2,-2,1,9],
    opponent:{...evidence.league,pra:55,games:10}}).boost,0);
  const field=courtField(players,slate,courtDefense(players),{scoringType:()=>evidence});
  assert.ok(field.rows.every(row=>row.matchup.boost>0&&Math.abs(row.projected-row.base-row.matchup.boost)<1e-10));
});

test('King of the Court projects per-minute PRA at recent minutes and widens the spread',async()=>{
  const {courtLines,courtMarketWeight,courtRecentGames,courtSpread}=await import('../site/nba-court.mjs');
  const logs=[...Array(10)].map((_,i)=>['g'+i,`2026-11-${String(i+1).padStart(2,'0')}`,'MIN','POR','home',i<5?20:40,i<5?10:20,0,5,5]);
  const role={id:'role',name:'Role',pos:'SG',team:'MIN',min:30,logs};
  const {rows:[row]}=courtField([role],slate,courtDefense([role]));
  assert.equal(row.recentMinutes,40);
  assert.equal(row.seasonMinutes,30);
  assert.ok(Math.abs(row.base-row.perMinute*35)<1e-10&&row.base>row.av);
  assert.equal(courtRecentGames,5);
  const sd=Math.sqrt(logs.map(pra).reduce((s,v)=>s+(v-row.av)**2,0)/logs.length);
  assert.ok(Math.abs(row.sd-Math.sqrt(courtSpread.own*sd**2+(1-courtSpread.own)*courtSpread.scale**2*row.projected))<1e-10);
  // The betting lines: where Over and Under are even, between two lines. A stat priced on one side of even only is left out.
  const quote=(market,line,over,under)=>({player:'Role',market,line,over,under,provider:'Kalshi'});
  const lines=courtLines([quote('Points',20.5,-150,150),quote('Points',22.5,150,-150),quote('Rebounds',5.5,100,-100),quote('Rebounds',4.5,-200,200),quote('Assists',2.5,-300,300)]);
  assert.ok(Math.abs(lines.Role.Points-21.5)<1e-9);assert.equal(lines.Role.Assists,undefined);
  const {rows:[lined]}=courtField([role],slate,courtDefense([role]),{linesFor:()=>({Points:20,Rebounds:6,Assists:4})});
  assert.equal(lined.lines,30);assert.ok(Math.abs(lined.projected-(courtMarketWeight*30+(1-courtMarketWeight)*row.projected))<1e-9);
});

test('King of the Court track record replays past slates with only earlier stats',async()=>{
  const {courtRecord}=await import('../site/nba-court.mjs');
  const log=(date,opp,where,min,p,a,r)=>['g-'+date+opp,date,where==='home'?'MIN':'POR',opp,where,min,p,0,a,r];
  const star={id:'s',name:'Star',pos:'SF',team:'MIN',min:36,logs:[log('2026-11-01','POR','home',36,30,5,8),log('2026-11-03','POR','home',36,22,4,6)]};
  const bench={id:'b',name:'Bench',pos:'SG',team:'MIN',min:20,logs:[log('2026-11-01','POR','home',20,8,2,2),log('2026-11-03','POR','home',20,30,6,10)]};
  const [day]=courtRecord([star,bench],{before:'2026-11-05',slates:1,runs:500});
  assert.equal(day.date,'2026-11-03');
  assert.equal(day.pick.name,'Star');
  assert.equal(day.pick.value,32);
  assert.deepEqual(day.leaders.map(x=>[x.name,x.value,x.rank]),[['Bench',46,2]]);
  assert.equal(day.won,false);
  assert.equal(day.top5,true);
});
