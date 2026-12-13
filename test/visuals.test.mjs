import test from 'node:test';
import assert from 'node:assert/strict';
import {current} from '../site/ui.mjs';
import {winStrip,historyChart,matchupRead,series} from '../site/visuals.mjs';

test('split shows frozen away/home probabilities and only derives scores with both inputs',()=>{
  const before=current.route;
  try{
    current.route={sport:'nba'};
    const game={a:'ATL',h:'BOS'};
    const strip=winStrip(game,.6,{margin:8,total:210});
    assert.match(strip,/ATL 101.0 – BOS 109.0/);
    assert.match(strip,/ATL 40.0%/);
    assert.match(strip,/BOS 60.0%/);
    assert.doesNotMatch(winStrip(game,.5,{margin:0}),/Projected score/);
    for(const p of [null,NaN,1.1,-.5])assert.equal(winStrip(game,p),'');
  }finally{current.route=before;}
});
test('historical values stay tied to exact lines and direction, including pushes and missing values',()=>{
  const row={form:{season:[0,1,null,2]},gameLog:[{date:'2026-12-01'}]};
  const leg={stat:'Threes',line:1,side:'Under'};
  const text=historyChart(leg,row);
  assert.match(text,/2026-12-01 · 0 Threes · Hit/);
  assert.match(text,/1 Threes · Push/);
  assert.match(text,/2 Threes · Miss/);
  assert.equal((text.match(/<button/g)||[]).length,3);
  assert.match(historyChart({...leg,side:'Over'},row),/2 Threes · Hit/);
  assert.equal(historyChart(leg,{}),'');
  assert.match(series('Rates',[{value:43,label:'A'}],null,100),/--height:43%/);
});
test('NFL role matchup is distinct from season production and accounts for tied ranks',()=>{
  const row={defense:{role:'RB',rank:{rank:10,end:12,total:32}},avg:42};
  const read=matchupRead({opp:'MIN',projection:56},row);
  assert.match(read,/Projection 56/);
  assert.match(read,/MIN vs RB · 10\/32 · Middle or tied/);
  assert.doesNotMatch(read,/Season avg/);
});

test('NFL pool renders player history, role and matchup without changing sample counts',async()=>{
  const {parlayPool}=await import('../site/parlay-ui.mjs');
  const before=current.route;
  try{
    current.route={sport:'nfl',path:'long/suggested-parlays.html'};
    const leg={game:'101',player:'42',name:'Fixture receiver',team:'MIN',opp:'NE',stat:'Receiving',line:50,
      side:'Over',price:-110,provider:'Fixture',projection:57,form:{season:{n:3,hits:2},home:{n:1,hits:1}},flags:[],reasons:[]};
    const row={game:{id:101},player:{id:'42',pos:'WR',img:'https://example.org/test.png'},stat:'Receiving',
      form:{season:[40,50,70,59]},defense:{role:'Outside WR',rank:{rank:28,end:28,total:32}}};
    const page=parlayPool({eligible:[leg]},[],{data:{rows:[row]},chance:()=>.6,legText:l=>l.stat,tag:()=>'',form:()=>''});
    assert.match(page,/NE vs Outside WR · 28\/32 · High allowance/);
    assert.match(page,/Projection 57/);
    assert.match(page,/50 Receiving · Push/);
    assert.match(page,/2\/3 · 67%/);
    assert.match(page,/class="portrait"/);
    assert.match(page,/Favorite Fixture receiver/);
    assert.equal(leg.form.season.n,3);
  }finally{current.route=before;}
});
