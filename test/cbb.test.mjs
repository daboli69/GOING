import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCsv,parsePyList,parseSked,replaySeason,predict,treeSum,featureVector} from '../scripts/cbb-ensemble-core.mjs';
import {normCdf} from '../site/cbb-math.mjs';
import {logCbb,cbbRecord,finalOf} from '../site/cbb-forward.mjs';
import {simulateBracket} from '../site/cbb-bracket.mjs';
import {espnGame,torvikSeason} from '../scripts/cbb-model-data.mjs';

const model=JSON.parse(readFileSync(new URL('../scripts/data/cbb-model.json',import.meta.url)));

test('CSV and Python list cells parse, including quotes and apostrophes',()=>{
  assert.deepEqual(parseCsv('a,"b,c",d\n"x ""y""",2,\n'),[['a','b,c','d'],['x "y"','2','']]);
  assert.deepEqual(parsePyList(`['11/21/24', "Saint Mary's", 1.5, 0, '', nan]`).slice(0,5),['11/21/24',"Saint Mary's",1.5,0,'']);
  assert.ok(Number.isNaN(parsePyList('[nan]')[0]));
});

test('normal CDF',()=>{
  assert.ok(Math.abs(normCdf(0)-.5)<1e-9);
  assert.ok(Math.abs(normCdf(1.96)-.975)<1e-4);
  assert.ok(Math.abs(normCdf(-1)-.158655)<1e-5);
});

test('exported trees walk left, right and missing values',()=>{
  const m={base:1,trees:[[[0,2,1,1,2,0,0],[0,0,0,0,0,1,10],[0,0,0,0,0,1,20]]]};
  assert.equal(treeSum(m,[1]),11);assert.equal(treeSum(m,[3]),21);assert.equal(treeSum(m,[NaN]),11);
});

// A small schedule in Barttorvik's layout: 55 columns, team1 at col 8, team2 at col 14, neutral flag col 7,
// done flag col 23, points cols 27/28, possessions col 25, box score col 50, pregame line col 54.
function row({date,t1,t2,neutral=false,done=true,p1,p2,tv=[70,72]}){
  const x=new Array(55).fill('');
  x[0]=t1+t2;x[1]=date;x[6]='1';x[7]=neutral?'1':'0';x[8]=t1;x[14]=t2;x[23]=done?'1':'0';
  if(done){x[25]='68';x[27]=String(p1);x[28]=String(p2);
    const b=[25,58,7,22,10,14,9,24,33,13,6,3,11,17,p1],c=[26,57,8,21,12,16,10,25,35,14,5,4,10,16,p2];
    x[50]=`['${date}', 200.0, '${t1}', '${t2}', ${b.join(', ')}, ${c.join(', ')}, 68.0, '', '${t1}', '${t2}']`;
    x[54]=`['${t1}${t2}', '${date}', '${t2} -2.0, 72-70 (57%)', '${tv[0]}', '${tv[1]}', '${p1}', '${p2}', '1', '2', '68', '50']`;}
  else{x[4]=`${t2} -2.0, 72-70 (57%)`;x[13]=String(tv[0]);x[19]=String(tv[1]);}
  return x.map(v=>/[,"']/.test(v)?'"'+v.replaceAll('"','""')+'"':v).join(',');
}
const teams=['Alpha','Beta','Gamma','Delta'];
const lines=[];
for(let d=1;d<=20;d++)for(let k=0;k<2;k++){
  const [t1,t2]=k?[teams[(d+1)%4],teams[(d+3)%4]]:[teams[d%4],teams[(d+2)%4]];
  const strong=t=>t==='Alpha'?12:t==='Beta'?4:0;
  lines.push(row({date:`11/${d}/26`,t1,t2,p1:70+strong(t1),p2:72+strong(t2)}));
}
lines.push(row({date:'12/1/26',t1:'Delta',t2:'Alpha',done:false,tv:[66,80]}));
const sked=lines.join('\n');

test('season replay: ratings learn from results and upcoming games are forecast',()=>{
  const games=parseSked(sked);
  assert.equal(games.length,41);assert.equal(games.at(-1).done,false);assert.deepEqual(games.at(-1).tv,{s1:66,s2:80});
  assert.equal(games[0].b1.length,15);
  const R=replaySeason(games,{...model.seed,last_final:{},elo:{}});
  assert.ok(R.ratings.Alpha.o+R.ratings.Alpha.d>R.ratings.Delta.o+R.ratings.Delta.d);
  assert.ok(R.ratings.Alpha.elo>R.ratings.Delta.elo);
  const f=R.rows.at(-1);assert.equal(f.done,false);assert.equal(f.gp1,f.gp2);
  assert.equal(featureVector(f).length,38);
  const p=predict(model,f);
  assert.ok(p.margin>0&&p.wp2>.5&&p.total>100&&p.total<200);
  assert.ok(Math.abs(p.wp2-normCdf(p.margin/model.sd))<1e-12);
  // the first day has no completed games, so features fall back to the season-start prior
  assert.equal(R.rows[0].gp1,0);
});

test('a game without a Torvik line gets no forecast',()=>{
  const f=replaySeason(parseSked(sked),{...model.seed,last_final:{},elo:{}}).rows.at(-1);
  assert.equal(predict(model,{...f,tv_s1:null}),null);
});

test('Torvik season year and ESPN scoreboard parsing',()=>{
  assert.equal(torvikSeason('2026-12-10'),2027);assert.equal(torvikSeason('2027-03-20'),2027);
  const e={id:'9',date:'2026-12-10T23:00Z',competitions:[{neutralSite:false,status:{type:{name:'STATUS_SCHEDULED'}},competitors:[
    {homeAway:'home',score:'0',team:{id:'2',location:'Home U',abbreviation:'HU'}},{homeAway:'away',score:'0',team:{id:'3',location:'Away St',abbreviation:'AS'}}],
    odds:[{provider:{name:'DraftKings'},spread:-4.5,overUnder:140.5,moneyline:{home:{close:{odds:'-190'}},away:{close:{odds:'+160'}}},
      pointSpread:{home:{close:{line:'-4.5',odds:'-110'},open:{line:'-3.5'}},away:{close:{line:'+4.5',odds:'-110'}}},total:{over:{close:{line:'o140.5',odds:'-105'},open:{line:'o139.5'}},under:{close:{line:'u140.5',odds:'-115'}}}}]}]};
  const g=espnGame(e,'2026-12-10');
  assert.deepEqual([g.h.abbr,g.a.abbr,g.market.spread,g.market.total,g.market.mlH,g.market.mlA,g.market.overOdds,g.market.openSpread,g.market.openTotal],['HU','AS',-4.5,140.5,-190,160,-105,-3.5,139.5]);
});

const cbbFinal=(id,status='STATUS_FINAL')=>({id,competitions:[{id,status:{type:{name:status,completed:status==='STATUS_FINAL'}},
  competitors:[{homeAway:'away',score:'70'},{homeAway:'home',score:'80'}]}]});

test('forward log keeps the first priced snapshot and grades at it',()=>{
  const game=(over)=>({id:'1',date:'2026-12-12',start:'2026-12-12T23:00:00Z',status:'STATUS_SCHEDULED',neutral:false,a:{espn:'3',name:'Away',abbr:'AW'},h:{espn:'2',name:'Home',abbr:'HM'},torvik:{a:'Away',h:'Home'},...over});
  const log={games:{}};
  logCbb(log,{games:[game({forecast:{margin:8,total:150,wpH:.75},market:null})]},'2026-12-11T12:00:00Z');
  assert.equal(log.games['1'].first.market,null);
  logCbb(log,{games:[game({forecast:{margin:8,total:150,wpH:.75},market:{spread:-4,total:145,mlH:-180,mlA:150,spreadOddsH:-110,spreadOddsA:-110,overOdds:-110,underOdds:-110}})]},'2026-12-12T12:00:00Z');
  logCbb(log,{games:[game({forecast:{margin:9,total:151,wpH:.77},market:{spread:-6,total:147,mlH:-250,mlA:200}})]},'2026-12-12T20:00:00Z');
  assert.equal(log.games['1'].first.market.spread,-4);assert.equal(log.games['1'].latest.market.spread,-6);
  // after tip-off nothing changes
  logCbb(log,{games:[game({forecast:{margin:1,total:120,wpH:.5},market:{spread:3,total:120}})]},'2026-12-12T23:30:00Z');
  assert.equal(log.games['1'].latest.market.spread,-6);
  const results=[cbbFinal('1')];
  assert.deepEqual(finalOf('1',results[0]),{margin:10,total:150,source:'ESPN final'});
  const r=cbbRecord(log,results,{start:'2026-12-11'});
  // model home by 8 vs market home by 4: home bet, covered by 6; model total 150 vs 145: over, 150 > 145 wins
  assert.equal(r.spread.n,1);assert.equal(r.spread.wins,1);assert.ok(Math.abs(r.spread.units-100/110)<1e-2);assert.equal(r.spread.toward,1);
  assert.equal(r.total.n,1);assert.equal(r.total.wins,1);assert.equal(r.total.toward,1);
  assert.equal(r.games.n,1);assert.equal(r.games.accuracy,1);assert.ok(r.games.ll<r.games.mktLl);
  assert.equal(r.tests.length,3);assert.ok(r.tests.every(t=>!t.done));
  // graded games stay graded after the results window moves on
  assert.equal(cbbRecord(log,[],{start:'2026-12-11'}).spread.n,1);
});

test('forward record requires exact final IDs and valid offered prices',()=>{
  const log={games:{'1':{date:'2026-12-12',first:{margin:8,total:150,wpH:.75,
    market:{spread:-4,total:145,mlH:0,mlA:0,spreadOddsA:-110,overOdds:0}}}},
  graded:{'1':{margin:-8,total:140}}};
  assert.equal(finalOf('1',cbbFinal('1','STATUS_IN_PROGRESS')),null);
  assert.equal(cbbRecord(log,[cbbFinal('2')]).games.n,0);
  const record=cbbRecord(log,[cbbFinal('1')]);
  assert.equal(record.games.n,1);
  assert.equal(record.games.priced,0);
  assert.equal(record.games.mktLl,null);
  assert.equal(record.spread.n,0);
  assert.equal(record.total.n,0);
  assert.equal(log.graded['1'].margin,10);
});

test('bracket simulation: probabilities are consistent and follow strength',()=>{
  const power={A:10,B:4,C:0,D:-6,E:-1};
  const reach=simulateBracket(['A',['D','E'],'B','C'],(a,b)=>power[b]-power[a],11,{n:20000,seed:7});
  const teams=Object.keys(reach);
  for(let r=0;r<=2;r++){const sum=teams.reduce((s,t)=>s+reach[t][r],0);assert.ok(Math.abs(sum-4/2**r)<1e-9);}
  assert.ok(reach.A[2]>reach.B[2]&&reach.B[2]>reach.C[2]);
  assert.ok(reach.E[0]>reach.D[0]);
  assert.deepEqual(simulateBracket(['A','B'],(a,b)=>0,11,{n:1000,seed:3}),simulateBracket(['A','B'],(a,b)=>0,11,{n:1000,seed:3}));
});
