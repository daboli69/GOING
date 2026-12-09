import test from 'node:test';
import assert from 'node:assert/strict';
import {ladderPoints,rawOverChance,overChance,sideChance,ladderMedian,fairAmerican,bothAbove,jointChance,correlation,stretched,normalQuantile,normalCdf} from '../site/fair-ladder.mjs';
import {american} from '../site/math.mjs';

const quote=(line,p,spread=.02)=>({line,over:american(Math.min(.99,p+spread/2)),under:american(Math.min(.99,1-p+spread/2))});
const ladder=[quote(14.5,.8),quote(19.5,.6),quote(24.5,.35),quote(29.5,.15)];
const close=(a,b,tol=.005)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}`);

test('ladder removes the spread and returns the quoted chance at quoted lines',()=>{
  const points=ladderPoints(ladder);
  assert.deepEqual(points.map(p=>p[0]),[14.5,19.5,24.5,29.5]);
  points.forEach(([,p],i)=>close(p,[.8,.6,.35,.15][i],.01));
  close(rawOverChance(points,19.5),points[1][1],1e-9);
});

test('interpolation is monotone and extends past the ladder',()=>{
  const points=ladderPoints(ladder);
  let last=1;
  for(let line=5.5;line<=40.5;line+=1){const p=rawOverChance(points,line);assert.ok(p<last);last=p;}
  assert.ok(rawOverChance(points,9.5)>.8&&rawOverChance(points,34.5)<.15);
  const median=ladderMedian(points);
  assert.ok(median>19.5&&median<24.5);
});

test('out-of-order quotes are pooled so the Over chance never rises with the line',()=>{
  const points=ladderPoints([quote(10.5,.6),quote(12.5,.65),quote(14.5,.4)]);
  assert.ok(points[0][1]>=points[1][1]&&points[1][1]>=points[2][1]);
  close(points[0][1],points[1][1],1e-9);
});

test('stretch makes chances slightly more extreme and sides add to one',()=>{
  assert.ok(stretched(.2)<.2&&stretched(.8)>.8);
  close(stretched(.5),.5,1e-12);
  const points=ladderPoints(ladder);
  close(sideChance(points,22.5,'Over')+sideChance(points,22.5,'Under'),1,1e-12);
  assert.equal(overChance([],20),null);
});

test('fair American odds',()=>{
  assert.equal(fairAmerican(.5),-100);
  assert.equal(fairAmerican(.75),-300);
  assert.equal(fairAmerican(.2),400);
});

test('normal helpers and bivariate normal',()=>{
  close(normalCdf(normalQuantile(.3)),.3,1e-4);
  close(bothAbove(0,0,0),.25,1e-4);
  close(bothAbove(0,0,.5),.25+Math.asin(.5)/(2*Math.PI),1e-3);
  close(bothAbove(0,0,-.5),.25-Math.asin(.5)/(2*Math.PI),1e-3);
});

test('joint chance uses the measured correlations and the sides of each leg',()=>{
  const base={game:'g1',team:'BOS'};
  const pts={...base,player:'p1',stat:'Points',side:'Over',chance:.5};
  const threes={...base,player:'p1',stat:'Threes',side:'Over',chance:.5};
  close(correlation(pts,threes),.705,1e-9);
  const together=jointChance([pts,threes]);
  assert.ok(together>.35,'points and threes for one player rise together');
  const split=jointChance([pts,{...threes,side:'Under'}]);
  close(together+split,.5,.002);
  const other={game:'g2',team:'LAL',player:'p9',stat:'Points',side:'Over',chance:.4};
  close(jointChance([pts,other]),.2,1e-3);
  const three=jointChance([pts,threes,other]);
  close(three,together*.4,.006);
  const teammates=jointChance([pts,{...base,player:'p2',stat:'Points',side:'Over',chance:.5}]);
  assert.ok(teammates<.25,'teammates share the scoring');
});
