import test from 'node:test';
import assert from 'node:assert/strict';
import {gameOf} from '../scripts/fbs-history.mjs';
import {compactFbs,fbsLabel} from '../scripts/fbs-trends.mjs';
import {replay,fitStack,predictStack,grade,phi,teamClass} from '../scripts/fbs-ensemble-core.mjs';
import {pickPlace,weatherNote} from '../scripts/fbs-ensemble.mjs';
import {fbsLine} from '../site/fbs-ensemble.mjs';

// A small league: team strength decides the margin, with a fixed home edge.
function league(seasons=[2022,2023,2024]){
  const strength={1:14,2:7,3:0,4:-7,5:-14,6:3},games=[];let id=0;
  const ids=Object.keys(strength),pairs=[];
  for(const h of ids)for(const a of ids)if(h!==a)pairs.push([h,a]);
  for(const season of seasons)pairs.forEach(([h,a],n)=>{
    const week=1+Math.floor(n/3),m=strength[h]-strength[a]+3+((id*7)%9-4),date=`${season}-09-${String(week).padStart(2,'0')}`;
    games.push({id:String(++id),season,type:'REG',week,date,time:'12:00',start:date+'T16:00:00Z',away:'T'+a,home:'T'+h,awayId:a,homeId:h,
      as:24,hs:24+m,neutral:0,conference:1,indoor:0,spread:-(strength[h]-strength[a]+3),total:48});
  });
  return games;
}

test('ESPN events become game records with Eastern dates and final scores only when complete',()=>{
  const e={id:7,date:'2026-12-20T00:30Z',competitions:[{neutralSite:false,conferenceCompetition:false,status:{type:{completed:false}},
    venue:{fullName:'Hard Rock Stadium',indoor:false,address:{city:'Miami Gardens',state:'FL'}},notes:[{headline:'CFP First Round'}],
    competitors:[{homeAway:'home',score:'0',team:{id:2390,abbreviation:'MIA',displayName:'Miami Hurricanes'}},{homeAway:'away',score:'0',team:{id:2641,abbreviation:'TTU',displayName:'Texas Tech'}}]}]};
  const g=gameOf(e,2026,'POST',1);
  assert.equal(g.date,'2026-12-19');assert.equal(g.time,'19:30');
  assert.equal(g.home,'MIA');assert.equal(g.as,null);assert.equal(g.city,'Miami Gardens');assert.equal(g.note,'CFP First Round');
});

test('FBS trend rows flip the spread to home-favored positive and number postseason weeks from the first bowl',()=>{
  const rows=compactFbs([
    {season:2026,type:'POST',week:1,date:'2026-12-13',time:'12:00',away:'A',home:'B',awayId:'1',homeId:'2',as:10,hs:20,neutral:1,spread:-3.5,total:50},
    {season:2026,type:'POST',week:1,date:'2026-12-21',time:'12:00',away:'C',home:'D',awayId:'3',homeId:'4',as:null,hs:null,neutral:1,spread:7,total:44,indoor:1}]);
  assert.equal(rows[0][10],3.5);assert.equal(rows[1][10],-7);
  assert.equal(rows[0][1],101);assert.equal(rows[1][1],102);
  assert.equal(rows[1][17],'dome');
  assert.equal(fbsLabel({type:'POST',week:102}),'Postseason, week 2');assert.equal(fbsLabel({type:'REG',week:5}),'Week 5');
});

test('teams with fewer than six games in a season count as FCS',()=>{
  const cls=teamClass(league([2022]));
  assert.equal(cls(2022,'1'),'fbs');assert.equal(cls(2022,'99'),'fcs');
});

test('the ensemble learns team strength from earlier games only and gets the order right',()=>{
  const games=league();
  const {rows,power}=replay(games);
  // The very first game has no earlier games: the ridge members are empty.
  assert.equal(rows[0].power,null);
  assert.ok(power.r.get('1')>power.r.get('3')&&power.r.get('3')>power.r.get('5'));
  const stack=fitStack(rows.filter(x=>x.g.season>=2023));
  const w=Object.values(stack.weights);
  assert.ok(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-9);
  const strong=rows.find(x=>x.g.season===2024&&x.g.homeId==='1'&&x.g.awayId==='5');
  assert.ok(strong&&predictStack(stack,strong).margin>15);
  const r=grade(stack,rows.filter(x=>x.g.season===2024));
  assert.ok(r.mae<6&&r.winPct>.8);
});

test('win chance uses the normal curve',()=>{
  assert.ok(Math.abs(phi(0)-.5)<1e-7);
  assert.ok(Math.abs(phi(1.96)-.975)<1e-4);
  assert.ok(Math.abs(phi(-1)-(1-phi(1)))<1e-9);
});

test('venue cities resolve to the right state, and Puerto Rico when no state is given',()=>{
  const results=[{name:'Miami Gardens',country_code:'US',admin1:'Arizona',latitude:33},{name:'Miami Gardens',country_code:'US',admin1:'Florida',latitude:25.9}];
  assert.equal(pickPlace(results,'FL').latitude,25.9);
  assert.equal(pickPlace(results,'GA'),null);
  assert.equal(pickPlace([{country_code:'PR',latitude:18.4}],'').latitude,18.4);
});

test('the NFL weather angles carry over to college forecasts with an adjusted total',()=>{
  const rain=weatherNote({roof:'outdoors',temp:45,wind:6,gust:10,rain:.3,maxRainChance:80,windAvg:6,low:44,snow:0},48.5);
  assert.equal(rain.play.side,'Under');assert.equal(rain.play.strength,'Play');
  assert.ok(rain.adjTotal<48.5);
  const calm=weatherNote({roof:'outdoors',temp:60,wind:4,gust:6,rain:0,maxRainChance:0,windAvg:4,low:58,snow:0},52);
  assert.equal(calm.play,null);assert.equal(calm.adjTotal,null);
  assert.deepEqual(weatherNote({roof:'dome'},50).conditions,['Indoors']);
  assert.equal(weatherNote(null,50),null);
});

test('ensemble lines read for the favorite',()=>{
  const g={a:{abbr:'IOWA'},h:{abbr:'TENN'}};
  assert.equal(fbsLine(g,4.46),'TENN −4.5');
  assert.equal(fbsLine(g,-3),'IOWA −3.0');
  assert.equal(fbsLine(g,0),'Pick’em');
});

import {logForward,gradeForward,FBS_FORWARD_START} from '../site/fbs-forward.mjs';
import {trendNote,gapCell,isEarly} from '../site/fbs-ensemble.mjs';

test('an early line is unmoved, first seen 3+ days out, with kickoff more than a day away',()=>{
  const g={model:'v2',start:'2026-12-26T20:00:00Z',first:{spread:-3,at:'2026-12-21T12:00:00Z'},market:{spread:-3}};
  const now=Date.parse('2026-12-22T12:00:00Z');
  assert.equal(isEarly(g,'spread',now),true);
  assert.equal(isEarly({...g,market:{spread:-4}},'spread',now),false);
  assert.equal(isEarly({...g,first:{spread:-3,at:'2026-12-25T12:00:00Z'}},'spread',now),false);
  assert.equal(isEarly(g,'spread',Date.parse('2026-12-26T00:00:00Z')),false);
});

test('the early-line forward test logs each game once, at the line shown then, and grades it against the close',()=>{
  const g={id:'9',date:'2026-12-20',start:'2026-12-20T20:00:00Z',model:'v2',a:{abbr:'A'},h:{abbr:'H'},
    forecast:{margin:7,total:50},market:{spread:-3,total:45}};
  let log=logForward(null,[g],'2026-12-18T12:00:00Z');
  assert.equal(log.entries.length,1);assert.equal(log.start,FBS_FORWARD_START);
  // A later run with a moved line does not log the game again.
  log=logForward(log,[{...g,market:{spread:-6,total:48}}],'2026-12-18T18:00:00Z');
  assert.equal(log.entries.length,1);assert.equal(log.entries[0].line,-3);
  // v1 forecasts and games already under way are not logged.
  assert.equal(logForward(null,[{...g,model:'v1'}],'2026-12-18T12:00:00Z').entries.length,0);
  assert.equal(logForward(null,[g],'2026-12-19T00:00:01Z').entries.length,0);
  // Final: home won by 10; the line closed at -6 (moved 3 toward GOING's home side) and the total closed at 48.
  const r=gradeForward(log,[{id:'9',as:20,hs:30,spread:-6,total:48}]);
  assert.equal(r.spread.n,1);assert.equal(r.spread.w,1);assert.equal(r.spread.clv,3);
  assert.equal(r.total.n,1);assert.equal(r.total.w,1);assert.equal(r.total.clv,3);
  assert.equal(r.spread.pass,false);
});

test('forecast rows show the matching FBS trend and mark 3+ point gaps',()=>{
  const trends={slate:{games:[{away:'IOWA',home:'TENN',trends:[{pick:'TENN -4',text:'Home teams that won 3+ straight',w:46,l:23}]}]}};
  assert.deepEqual(trendNote({a:{abbr:'IOWA'},h:{abbr:'TENN'}},trends),{pick:'TENN -4',text:'Home teams that won 3+ straight',record:'46-23',count:1});
  assert.equal(trendNote({a:{abbr:'X'},h:{abbr:'Y'}},trends),null);
  assert.match(gapCell(3.4,'TENN 3.4',true).html,/Early-line play/);
  assert.doesNotMatch(gapCell(2.9,'TENN 2.9',true).html,/Early-line play/);
});
