import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,defaults} from '../site/nfl-parlay-engine.mjs';
import {legTrends,trendRecord,scorecard,evidenceCell,whyPanel,findRow} from '../site/nfl-leg-evidence.mjs';
import {parlayPool} from '../site/parlay-ui.mjs';

const now=Date.parse('2026-11-14T12:00:00Z');
const rank=r=>({rank:r,end:r,total:32});
const values=[80,66,71,90,40,75,62,85];
const row=(over={})=>({date:'2026-11-15',stat:'Receiving',opp:'DAL',home:false,avg:71,recentAvg:71.4,usage:74,projection:72.7,
  player:{id:'p1',name:'Test Receiver',team:'SF',pos:'WR'},game:{id:'2026_10_SF_DAL',iso:'2026-11-15T21:25:00.000Z',a:'SF',h:'DAL',sa:null,sh:null},
  quote:{line:60.5,over:-115,under:-105,provider:'Kalshi',capturedAt:'2026-11-14T11:30:00Z'},
  form:{season:values,last8:values,last5:values.slice(-5),venue:[80,71,40,62],home:[66,90,75,85],away:[80,71,40,62]},
  gameLog:values.map((value,i)=>({game:'g'+i,date:'2026-09-'+String(10+i).padStart(2,'0'),opp:'NYG',home:i%2===0,value})),
  reads:[74,71,71,71,63,72.7,68],role:'outside WRs',
  defense:{rank:rank(30),value:.25,league:.08,label:'0.25 EPA and 9.8 yds per target',role:'outside WRs',scale:.2},
  spread:7,script:-7,total:47.5,teamTotal:22,model:{p:.42,margin:-2},weather:{roof:'outdoors',wind:6,temp:55,rain:0},
  proe:.03,pace:64,leaguePace:62,share:.24,recentShare:.28,shareLabel:'Target share',snaps:.88,rzShare:.2,firstRate:.4,ryoe:null,
  cbRoom:8.4,cbLeague:7.2,cbOut:[],qbOut:null,olOut:['LT'],rest:7,out:false,status:null,injuryReport:true,
  absences:[{name:'Star WR',delta:9,n:3,withN:5,withAvg:60,withoutAvg:69,withoutGames:[{game:'x',value:70},{game:'y',value:50},{game:'z',value:88}]}],...over});
const leg=(o,side='Over')=>assess(row(o),side,defaults,{now,taken:new Set()});

test('every leg carries five labelled evidence groups with a verdict each', ()=>{
  const l=leg();
  assert.deepEqual(l.evidence.map(c=>c.key),['form','matchup','lineup','projection','context']);
  const by=Object.fromEntries(l.evidence.map(c=>[c.key,c]));
  assert.equal(by.matchup.tone,1);
  assert.match(by.matchup.head,/DAL ranks 30\/32 vs outside WRs/);
  assert.match(by.form.head,/^\d+\/\d+ in the last 8 · season/);
  assert.match(by.projection.head,/Projects 72\.7 vs line 60\.5 \(\+12\.2\)/);
  // A teammate out who adds production backs the Over; a starting lineman out works against it.
  assert.ok(by.lineup.items.some(x=>x.tone===1&&/Star WR out/.test(x.text)));
  assert.ok(by.lineup.items.some(x=>x.tone===-1&&/starting OL out/.test(x.text)));
  // A 7-point underdog throws more: the head says why the script matters for a receiving Over.
  assert.match(by.context.head,/SF underdog by 7\.0 \(trailing means more throws\)/);
});

test('facts that work against a leg are shown but do not change its reasons', ()=>{
  const l=leg({defense:{rank:rank(2),value:.01,league:.08,label:'tough',role:'outside WRs',scale:.2}});
  const matchup=l.evidence.find(c=>c.key==='matchup');
  assert.equal(matchup.tone,-1);
  assert.ok(matchup.items.some(x=>x.tone===-1));
  assert.ok(!l.reasons.some(r=>/ranks 2\/32/.test(r)));
  assert.equal(l.cut,'Defense rank vs role');
});

const feed={weeks:[{games:[{trends:[{result:1},{result:-1},{result:1}]}]}],slate:{games:[{away:'SF',home:'DAL',as:null,trends:[
  {market:'ou',bet:'Under',pick:'Under 47.5',text:'Teams that…',w:40,l:20,side:null},
  {market:'ats',bet:'SF ATS',pick:'SF +7',text:'Road dogs…',w:50,l:30,side:'SF'}]}]}};

test('game trends line up with the leg: a total trend backs or cuts against player Overs', ()=>{
  const t=legTrends(feed,leg());
  assert.equal(t[0].tone,-1);assert.match(t[0].relation,/Cuts against a player Over/);
  assert.equal(t[1].tone,0);assert.equal(t[1].relation,'Backs SF');
  assert.equal(legTrends(feed,leg({},'Under'))[0].tone,1);
  assert.deepEqual(trendRecord(feed),{w:2,l:1,rate:2/3});
});

test('the scorecard, ticket cell and panel draw from the same evidence', ()=>{
  const l=leg();
  const card=scorecard(l,feed);
  assert.equal((card.match(/class="nfl-ev-row"/g)||[]).length,6);
  assert.match(card,/Game trends/);
  assert.match(evidenceCell(l),/support this leg/);
  const data={rows:[row()],alternates:[],trends:feed,similar:()=>[{opponent:'PHI',date:'2026-10-01',value:75}]};
  const r=findRow(data,[l.player,l.stat,l.side,l.line,l.game]);
  assert.ok(r);
  const panel=whyPanel(l,r,data);
  for(const text of ['Game by game','Records at this line','Vs defenses like DAL','Star WR','GOING LONG Trends for this game','2-1 (67%)'])
    assert.ok(panel.includes(text),text);
});

test('GOING UP keeps its Why it qualifies text when no evidence hook is passed', ()=>{
  const l={...leg(),reasons:['A','B'],flags:['C']};
  const html=parlayPool({eligible:[l]},[],{chance:x=>x.chance,legText:()=>'x',tag:()=>'t',form:()=>'f',note:''});
  assert.match(html,/<strong>Why it qualifies<\/strong> A · B/);
  assert.match(html,/<strong>Watch<\/strong> C/);
});
