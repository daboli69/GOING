import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,defaults} from '../site/nfl-parlay-engine.mjs';
import {legTrends,trendRecord,scorecard,evidenceCell,whyPanel,findRow,enrich,milestoneGrid} from '../site/nfl-leg-evidence.mjs';
import {whoGetsWork,targetMix} from '../site/nfl-usage.mjs';
import {fieldContext} from '../site/nfl-trends-core.mjs';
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
  // A trend backing SF says SF should lead: fewer late throws, so it cuts against a receiving Over and backs a rushing Over.
  assert.equal(t[1].tone,-1);assert.match(t[1].relation,/SF expected to lead \(fewer late throws\)/);
  assert.equal(legTrends(feed,leg({stat:'Rushing'}))[1].tone,1);
  assert.equal(legTrends(feed,leg({},'Under'))[0].tone,1);
  assert.deepEqual(trendRecord(feed),{w:2,l:1,rate:2/3});
});

test('the scorecard, ticket cell and panel draw from the same evidence', ()=>{
  const l=leg();
  const data={rows:[row()],alternates:[],trends:feed,similar:()=>[{opponent:'PHI',date:'2026-10-01',value:75}]};
  const card=scorecard(l,data);
  assert.equal((card.match(/class="nfl-ev-row"/g)||[]).length,6);
  assert.match(card,/Game trends/);
  assert.match(evidenceCell(l,data),/support this leg/);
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

const log=(game,o)=>({game,targets:0,rush:0,pass:0,...o});
const games=['g1','g2','g3','g4','g5','g6'];
test('an RB1 absence shows a clear successor; a WR1 absence spreads out', ()=>{
  const rb1={id:'rb1',name:'RB One',pos:'RB',logs:games.slice(0,4).map(g=>log(g,{rush:18}))};
  const rb2={id:'rb2',name:'RB Two',pos:'RB',logs:games.map((g,i)=>log(g,{rush:i<4?4:19}))};
  const qb={id:'qb',name:'QB',pos:'QB',logs:games.map(g=>log(g,{pass:35,rush:3}))};
  const rb=whoGetsWork(rb1,[rb1,rb2,qb],games);
  assert.equal(rb.clarity,'clear');assert.equal(rb.gainers[0].name,'RB Two');assert.equal(rb.withoutN,2);
  const wr1={id:'w1',name:'WR One',pos:'WR',logs:games.slice(0,4).map(g=>log(g,{targets:10}))};
  const mates=['a','b','c','d'].map(k=>({id:k,name:'R'+k,pos:k==='d'?'TE':'WR',logs:games.map((g,i)=>log(g,{targets:i<4?5:7.5}))}));
  const wr=whoGetsWork(wr1,[wr1,...mates],games);
  assert.equal(wr.clarity,'spread');assert.ok(wr.gainers.length>=3);
  // With no games missed, the depth chart names the next player and says how predictable the position is.
  const te={id:'t1',name:'TE One',pos:'TE',logs:games.map(g=>log(g,{targets:6}))};
  const te2={id:'t2',name:'TE Two',pos:'TE',logs:games.map(g=>log(g,{targets:2}))};
  const projected=whoGetsWork(te,[te,te2],games);
  assert.equal(projected.clarity,'projected');assert.equal(projected.gainers[0].name,'TE Two');assert.match(projected.note,/TE2 and the slot/);
  const qbOut=whoGetsWork({...qb,logs:qb.logs},[qb,{id:'b',name:'Backup',pos:'QB',logs:[log('g1',{pass:1})]}],games);
  assert.match(qbOut.note,/One backup: Backup/);
});

test('target mix compares each offense with the league', ()=>{
  const byTeam=new Map([['SF',[{pos:'TE',logs:[{targets:30}]},{pos:'WR',logs:[{targets:50}]},{pos:'RB',logs:[{targets:20}]}]],
    ['DAL',[{pos:'TE',logs:[{targets:10}]},{pos:'WR',logs:[{targets:80}]},{pos:'FB',logs:[{targets:10}]}]]]);
  const {mix,league}=targetMix(byTeam);
  assert.equal(mix.SF.TE,.3);assert.equal(mix.DAL.RB,.1);assert.equal(league.TE,.2);
});

test('home field and weather records come from completed regular-season games', ()=>{
  const g=(o)=>({season:'2020',game_type:'REG',location:'Home',home_team:'PIT',away_team:'CLE',home_score:'24',away_score:'10',spread_line:'3',total_line:'40',roof:'outdoors',wind:'16',temp:'30',...o});
  const f=fieldContext([g(),g({home_score:'13',away_score:'20'}),g({home_team:'OAK',wind:'4',temp:'70'}),g({season:'2010'}),g({home_score:''})]);
  assert.equal(f.venues.PIT.n,2);assert.deepEqual(f.venues.PIT.ats,[1,1,0]);assert.equal(f.venues.PIT.beat,((14-3)+(-7-3))/2);
  assert.equal(f.venues.LV.n,1);
  assert.equal(f.weather.wind15.n,2);assert.equal(f.weather.calm.n,1);assert.equal(f.weather.freezing.n,2);
});

test('situation evidence: work gained, scheme, home field and weather history join the right groups', ()=>{
  const field={from:2015,league:{beat:0},venues:{DAL:{n:80,ats:[45,35,0],beat:1.2}},
    weather:{wind15:{label:'15+ mph wind',n:200,ou:[90,110],pts:-1.9}}};
  const r=row({work:[{absent:{name:'Star WR',pos:'WR'},unit:'target share',clarity:'spread',note:'',withoutN:3,gain:{with:.18,without:.26,delta:.08}}],
    scheme:{team:{WR:.7,TE:.15,RB:.15},league:{WR:.6,TE:.2,RB:.2}},weather:{roof:'outdoors',wind:17,temp:50}});
  const l=leg({});
  const ev=enrich(l,{rows:[r],alternates:[],trends:{field}});
  const by=Object.fromEntries(ev.map(c=>[c.key,c]));
  assert.ok(by.lineup.items.some(x=>x.tone===1&&/target share 18% → 26% in 3 games without him/.test(x.text)));
  assert.match(by.lineup.head,/without Star WR/);
  assert.ok(by.matchup.items.some(x=>x.tone===1&&/SF throws 70% of targets to WRs \(league 60%\)/.test(x.text)));
  assert.ok(by.context.items.some(x=>/Home field at DAL: home teams 45-35 ATS/.test(x.text)));
  assert.ok(by.context.items.some(x=>x.tone===-1&&/15\+ mph wind since 2015: overs 90-110/.test(x.text)));
  // The engine's verdict for each group is unchanged.
  assert.deepEqual(ev.map(c=>c.key==='lineup'?null:c.tone),l.evidence.map(c=>c.key==='lineup'?null:c.tone));
});

test('builder milestones count season games at each threshold and show posted alternate prices', ()=>{
  const r=row();
  const alt={...row(),quote:{line:49.5,over:-250,under:null,provider:'Kalshi',alternate:true}};
  const html=milestoneGrid({rows:[r],alternates:[alt]},'Receiving');
  assert.match(html,/50\+/);assert.match(html,/7\/8/);assert.match(html,/-250 Kalshi/);
  assert.match(milestoneGrid({rows:[r]},'Anytime TD'),/Milestones cover/);
});
