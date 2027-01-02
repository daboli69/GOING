import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {round,american,implied,poissonTail,distanceZone,leaderShares} from '../site/math.mjs';
import {lineupsPosted,parseLineups} from '../scripts/lineups.mjs';
import {eventSuffixes,quote,chooseQuotes} from '../scripts/market-data.mjs';
import {moved,routes} from '../site/config.mjs';
import {together,lineStats} from '../scripts/lines-data.mjs';

test('every tool has one unique path inside its sport section',()=>{
  assert.equal(routes.length,128);
  assert.ok(routes.some(r=>r.id==='nba-injury-news'&&r.path==='up/injury-news.html'));
  assert.ok(routes.some(r=>r.id==='nba-trends'&&r.path==='up/trends.html'));
  assert.ok(routes.some(r=>r.id==='nba-prop-leans'&&r.group==='Bets'&&r.path==='up/prop-leans.html'));
  assert.ok(routes.some(r=>r.id==='nba-spots'&&r.group==='Research'&&r.path==='up/schedule-spots.html'));
  assert.ok(routes.some(r=>r.id==='nba-fair'&&r.group==='Record'&&r.path==='up/fair-prices.html'));
  assert.ok(routes.some(r=>r.id==='nhl-ensemble'&&r.group==='Forecasts'&&r.path==='goal/models.html'));
  assert.ok(routes.some(r=>r.id==='cbb-ensemble'&&r.group==='Forecasts'&&r.path==='cbb/models.html'&&r.sport==='cbb'));
  assert.ok(routes.some(r=>r.id==='nfl-trends'&&r.group==='Research'&&r.path==='long/trends.html'));
  assert.ok(routes.some(r=>r.id==='fbs-trends'&&r.sport==='fbs'&&r.path==='fbs/trends.html'));
  assert.ok(routes.some(r=>r.id==='fbs-ensemble'&&r.group==='Forecasts'&&r.path==='fbs/models.html'&&r.sport==='fbs'));
  assert.ok(routes.some(r=>r.id==='nfl-weather'&&r.group==='Research'&&r.path==='long/weather.html'));
  assert.ok(routes.some(r=>r.id==='nfl-weather-research'&&r.group==='Research'&&r.path==='long/weather-research.html'));
  assert.ok(routes.some(r=>r.sport==='going'&&r.id==='christmas-ladder'&&r.path==='christmas-ladder/'));
  assert.ok(routes.some(r=>r.sport==='going'&&r.id==='going-ladders'&&r.path==='ladders/'));
  assert.ok(routes.some(r=>r.id==='nba-roles'&&r.path==='up/role-changes.html'));
  assert.deepEqual(routes.filter(r=>r.id==='market-watch').map(r=>r.path).sort(),[
    'cbb/market-watch.html','cwb/market-watch.html','fbs/market-watch.html','goal/market-watch.html','long/market-watch.html','up/market-watch.html','yard/market-watch.html'
  ]);
  assert.ok(routes.some(r=>r.id==='nba-parlays'&&r.path==='up/suggested-parlays.html'));
  assert.ok(routes.some(r=>r.id==='nfl-parlays'&&r.path==='long/suggested-parlays.html'));
  assert.ok(routes.some(r=>r.id==='nfl-target-odds'&&r.group==='Parlays'&&r.path==='long/target-odds.html'));
  assert.ok(routes.some(r=>r.id==='nfl-sgp'&&r.path==='long/same-game-parlays.html'));
  assert.ok(routes.some(r=>r.id==='nfl-td-jackpot'&&r.group==='Parlays'&&r.path==='long/fanatics-td-jackpot.html'));
  for(const [from,to] of Object.entries(moved))assert.ok(!routes.some(r=>r.path===from)&&routes.some(r=>r.path===to),from);
  assert.ok(routes.some(r=>r.id==='nba-jackpot'&&r.group==='Parlays'&&r.path==='up/fanatics-nba-jackpot.html'));
  assert.equal(new Set(routes.map(r=>r.path)).size,routes.length);
  assert.equal(routes.filter(r=>r.group==='Promos').length,3);
  const home={nfl:'long/',nba:'up/',nhl:'goal/',mlb:'yard/',cbb:'cbb/',cwb:'cwb/',fbs:'fbs/',ufc:'fights/'};
  for(const r of routes)if(home[r.sport])assert.ok(r.path.startsWith(home[r.sport]),r.path);
});
test('the snapshot contains regular-season NFL play-by-play with resolvable players',{skip:!existsSync(new URL('../site/data/nfl-2026.json',import.meta.url))&&'no local snapshot'},()=>{
  const read=x=>JSON.parse(readFileSync(new URL('../site/data/'+x+'.json',import.meta.url),'utf8'));
  // Checks the shape, not one game's exact numbers: a stat correction at the source must not block a release.
  const schedule=read('nfl-schedule'),pbp=read('nfl-2026'),games=new Set(schedule.map(g=>g.id));
  const regular=Object.entries(pbp.events).filter(([id])=>id.startsWith('2026_')&&+id.slice(5,7)<=18);
  assert.ok(regular.length>10);
  assert.ok(regular.every(([id])=>games.has(id)));
  const targets=regular.flatMap(([,p])=>p).filter(x=>x[1]==='pass'&&x[11]);
  assert.ok(targets.length>1000,targets.length+' targets');
  assert.ok(targets.filter(x=>pbp.players[x[11]]?.[0]).length/targets.length>.98);
});
test('shot and fair-price calculations handle their boundaries',()=>{
  assert.equal(round(5/8,2),'0.62');
  assert.equal(round(17/8,2),'2.12');
  assert.equal(implied(american(.4)),.4);
  assert.ok(Math.abs(poissonTail(2,1)-(1-Math.exp(-2)))<1e-10);
  assert.equal(poissonTail(2,0),1);
  assert.equal(distanceZone([0,'DET','WSH',39,22,22,3,1]),'Corner 3');
  const dist=leaderShares([{id:'a',x:10},{id:'b',x:10}],p=>p.x,()=>0,20);
  assert.ok(Math.abs(dist.get('a')-.5)<1e-10);
});
test('official lineups retain combinations and respect the report date',()=>{
  const body='## THURSDAY\n\n**Hurricanes projected lineup**\n\nWilliam Carrier -- Sebastian Aho -- Andrei Svechnikov\n\nJacob Slavin -- Jalen Chatfield\n\nBrandon Bussi\n\n***Scratched:** None*';
  const html='<script type="application/ld&#x2B;json">'+JSON.stringify({articleBody:body,dateModified:'2026-11-12T20:00:00Z'})+'</script>';
  const r=parseLineups(html,'2026-11-12');
  assert.equal(r.CAR.forwards[0][1],'Sebastian Aho');
  assert.deepEqual(r.CAR.goalies,['Brandon Bussi']);
  assert.deepEqual(parseLineups(html,'2026-11-11'),{});
});
test('only teams that play count as having a lineup posted',()=>{
  const lineups={CAR:{},NYR:{},BOS:{}};
  assert.equal(lineupsPosted(lineups,[{a:'CAR',h:'TBL'},{a:'BOS',h:'DET'}]),2);
  assert.equal(lineupsPosted(lineups,[]),0);assert.equal(lineupsPosted({},undefined),0);
});
test('exchange prices require quoted size and keep the exact event and line',()=>{
  const g={a:'TBL',h:'NJD',date:'2026-11-12'};
  assert.ok(eventSuffixes('nhl',g).includes('26NOV12TBNJ'));
  const market={title:'Example Skater: 2+ points',status:'active',floor_strike:1.5,yes_ask_dollars:'.45',yes_ask_size_fp:'20',no_ask_dollars:'.60'};
  const x=quote(market,'Points',g);
  assert.equal(x.under,null);
  assert.equal(x.line,1.5);
  assert.equal(quote({...market,status:'settled'},'Points',g),null);
  const twoSided=quote({...market,floor_strike:.5,no_ask_size_fp:'10'},'Points',g);
  const list=chooseQuotes([x,twoSided]);
  assert.equal(list.length,1);
  assert.equal(list[0].provider,'Kalshi');
  assert.equal(list[0].line,.5);
});
test('Kalshi NO ask size is backed by the matching YES bid',()=>{
  const game={a:'POR',h:'MIN',date:'2026-11-17'};
  const market={title:'Example Player: 4+ rebounds',status:'active',floor_strike:3.5,
    yes_ask_dollars:'.45',yes_ask_size_fp:'20',yes_bid_dollars:'.40',yes_bid_size_fp:'10.50',no_ask_dollars:'.60'};
  assert.equal(quote(market,'Rebounds',game).under,'-150');
  assert.equal(quote({...market,yes_bid_size_fp:'0'},'Rebounds',game).under,null);
  assert.equal(quote({...market,no_ask_size_fp:'0'},'Rebounds',game).under,null);
  assert.equal(quote({...market,yes_bid_dollars:'.30'},'Rebounds',game).under,null);
  assert.equal(quote({...market,no_ask_dollars:'1'},'Rebounds',game).under,null);
});
test('line matchups count only the time when all players share the ice',()=>{
  assert.deepEqual(together([[[0,25]],[[10,30]],[[15,35]]]),[[15,25]]);
  const names=['One Player','Two Player','Three Player'];
  const rows=names.map((n,i)=>({firstName:n.split(' ')[0],lastName:'Player',teamAbbrev:'CAR',period:1,startTime:'00:'+String(i*5).padStart(2,'0'),endTime:'00:25'}));
  const shots=[['CAR',1,9,65,0,2],['CAR',1,10,65,0,1],['SEA',2,24,65,0,2],['CAR',1,25,65,0,2]];
  assert.deepEqual(lineStats(rows,shots,'CAR',[names]),[{sec:15,sf:1,sa:1,gf:0,ga:1}]);
});
test('the pick tracker grades sides, pushes and units at the captured price',async()=>{
  const {outcome,units,leanOf,impliedProb,blank,add,rate,roi}=await import('../site/track-core.mjs');
  assert.equal(outcome(3,2.5,'Over'),'won');
  assert.equal(outcome(2,2.5,'Under'),'won');
  assert.equal(outcome(3,3,'Over'),'push');
  assert.equal(outcome(null,2.5,'Over'),null);
  assert.equal(units('won','+150'),1.5);
  assert.ok(Math.abs(units('won','-120')-100/120)<1e-12);
  assert.equal(units('lost','-120'),-1);
  assert.equal(units('push','+200'),0);
  assert.equal(units('won',null),null);
  assert.ok(Math.abs(impliedProb('-150')-.6)<1e-12);
  assert.equal(leanOf({edge:.04}),true);
  assert.equal(leanOf({prob:.4,odds:'+200'}),true);
  assert.equal(leanOf({avg:3.1,line:2.5,side:'Under'}),false);
  assert.equal(leanOf({line:2.5}),null);
  const s=blank();
  for(const [result,odds] of [['won','+100'],['lost','+100'],['push','+100'],['won','-200']])add(s,{result,odds},.6);
  assert.equal(rate(s),2/3);
  assert.equal(s.units,.5);
  assert.equal(roi(s),.5/3);
});
test('MLB picks grade from the official box score and skip players who did not bat',async()=>{
  const {mlbStat,outcome}=await import('../site/track-core.mjs');
  const box={teams:{away:{players:{ID1:{stats:{batting:{plateAppearances:4,homeRuns:1,hits:2,runs:1,rbi:3},pitching:{}}},ID2:{stats:{batting:{},pitching:{strikeOuts:7}}}}},home:{players:{ID3:{stats:{batting:{plateAppearances:0},pitching:{}}}}}}};
  assert.equal(mlbStat(box,1,'Home Run'),1);
  assert.equal(mlbStat(box,1,'H+R+RBI'),6);
  assert.equal(outcome(mlbStat(box,1,'Hits'),.5,'Over'),'won');
  assert.equal(mlbStat(box,2,'Strikeouts'),7);
  assert.equal(mlbStat(box,2,'Hits'),null);
  assert.equal(mlbStat(box,3,'Hits'),null);
  assert.equal(mlbStat(box,9,'Home Run'),null);
});
