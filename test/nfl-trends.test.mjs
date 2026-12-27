import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,compactGames,teamRows,buildIndex,before,record,describe,mine,pick,gameTrends,slateWeeks,verdict,grade,backs,ATOMS,atomById} from '../site/nfl-trends-core.mjs';

const head='game_id,season,game_type,week,gameday,weekday,gametime,away_team,away_score,home_team,home_score,location,result,total,overtime,old_game_id,gsis,nfl_detail_id,pfr,pff,espn,ftn,away_rest,home_rest,away_moneyline,home_moneyline,spread_line,away_spread_odds,home_spread_odds,total_line,under_odds,over_odds,div_game,roof,surface,temp,wind,away_qb_id,home_qb_id,away_qb_name,home_qb_name,away_coach,home_coach,referee,stadium_id,stadium';
// season,type,week,date,time,away,as,home,hs,arest,hrest,aml,hml,spread(home margin),total,div,location
const line=(season,week,date,time,away,as,home,hs,{arest=7,hrest=7,aml=null,hml=null,spread=0,total=44,div=0,loc='Home',type='REG'}={})=>
  [`${season}_${week}_${away}_${home}`,season,type,week,date,'Sunday',time,away,as??'',home,hs??'',loc,'','','','','','','','','','',arest,hrest,aml??'',hml??'',spread,'','',total,'','',div,'outdoors','"grass, natural"','','','','','','','','','','','"Stadium, ""Big"""'].join(',');
const csv=rows=>[head,...rows].join('\n')+'\n';

test('parses quoted nflverse fields and keeps upcoming games without scores', ()=>{
  const games=compactGames(parseCsv(csv([line(2020,1,'2020-09-13','13:00','HOU',20,'KC',34,{spread:9.5}),line(2020,2,'2020-09-20','20:20','KC',null,'LAC',null,{spread:-7})])));
  assert.equal(games.length,2);
  assert.deepEqual(games[0].slice(0,9),[2020,1,'REG','2020-09-13','13:00','HOU','KC',20,34]);
  assert.equal(games[1][7],null);
  assert.equal(games[0][10],9.5);
});

test('team lines, covers and previous games come from each team’s side', ()=>{
  // KC are 9.5-point home favorites and win by 14: KC cover, HOU lose against the spread, the game goes over 44.
  const rows=teamRows(compactGames(parseCsv(csv([
    line(2020,1,'2020-09-13','13:00','HOU',20,'KC',34,{spread:9.5}),
    line(2020,2,'2020-09-20','20:20','KC',23,'LAC',20,{spread:-7,arest:7,hrest:6}),
  ]))));
  const kc1=rows.find(r=>r.t==='KC'&&r.week===1),hou=rows.find(r=>r.t==='HOU');
  assert.equal(kc1.line,-9.5);assert.equal(kc1.cover,1);assert.equal(kc1.win,1);assert.equal(kc1.over,1);
  assert.equal(hou.line,9.5);assert.equal(hou.cover,-1);
  const kc2=rows.find(r=>r.t==='KC'&&r.week===2);
  assert.equal(kc2.site,'A');assert.equal(kc2.line,-7);assert.equal(kc2.cover,-1);
  assert.deepEqual([kc2.w,kc2.l],[1,0]);
  assert.equal(kc2.prev.margin,14);assert.equal(kc2.prev.site,'H');
  assert.ok(atomById.restedge.test(kc2));assert.ok(atomById.won10.test(kc2));assert.ok(atomById.night.test(kc2));
  assert.ok(atomById.winrec.test(kc2));assert.ok(atomById.road.test(kc2));
});

test('relocated franchises keep their history and a new season resets it', ()=>{
  const rows=teamRows(compactGames(parseCsv(csv([
    line(2019,17,'2019-12-29','16:25','OAK',15,'DEN',16,{spread:3}),
    line(2020,1,'2020-09-14','22:10','LV',34,'CAR',30,{spread:-3}),
    line(2020,2,'2020-09-21','20:15','NO',24,'LV',34,{spread:-5}),
  ]))));
  const lv1=rows.find(r=>r.t==='LV'&&r.week===1),lv2=rows.find(r=>r.t==='LV'&&r.week===2);
  assert.equal(lv1.prev,null);
  assert.equal(lv2.prev.margin,4);
  // nflverse spreads are the home team's expected margin: −3 makes road LV 3-point favorites, −5 makes home LV 5-point underdogs.
  assert.equal(lv1.line,-3);assert.equal(lv2.line,5);
  // LV won Week 1 as a favorite, so Week 2 is not "won their last game as an underdog".
  assert.equal(atomById.upset.test(lv2),false);
});

test('reads the trend sentence like a trends site', ()=>{
  assert.equal(describe(['home','night','upset10','winrec']),
    'Home teams in a night game that won their last game by 10+ as an underdog, with a winning record');
  assert.equal(describe(['nondiv','winrec','restedge','onocovhome']),
    'Non-division teams with a winning record and the rest edge, facing an opponent that failed to cover at home last game');
  assert.equal(describe(['road','dog7','lostlast','covlast']),'Road underdogs of 7+ that lost their last game and covered last game');
});

test('every condition has a unique id and a known group', ()=>{
  assert.equal(new Set(ATOMS.map(a=>a.id)).size,ATOMS.length);
  for(const a of ATOMS)assert.ok(['site','role','div','in','with','that','opp'].includes(a.kind),a.id);
});

// A synthetic league: the home team always wins by 10 and covers a 3-point line, so "home" trends are perfect.
function league(weeks=12,teams=['A','B','C','D','E','F','G','H']){
  const rows=[];let day=Date.parse('2010-09-12T12:00:00Z');
  for(let season=2010;season<2014;season++){
    for(let w=1;w<=weeks;w++){
      const date=new Date(day).toISOString().slice(0,10);day+=7*86400000;
      for(let i=0;i<teams.length;i+=2){
        const [a,h]=w%2?[teams[i],teams[i+1]]:[teams[i+1],teams[i]];
        rows.push(line(season,w,date,'13:00',a,17,h,27,{spread:3,total:40,aml:130,hml:-150}));
      }
    }
    day+=200*86400000;
  }
  return compactGames(parseCsv(csv(rows)));
}

test('records only count games before the cutoff date', ()=>{
  const idx=buildIndex(league());
  const cutoff=idx.games[idx.games.length-1].date;
  const all=record(idx,['home'],before(idx,'2099-01-01'));
  const prior=record(idx,['home'],before(idx,cutoff));
  assert.equal(all.n-prior.n,4);
  assert.deepEqual([all.su.w,all.su.l],[all.n,0]);
  assert.deepEqual([all.ats.w,all.ats.l],[all.n,0]);
  assert.equal(all.su.units>0,true);
});

test('mining finds the planted home edge and grades it without look-ahead', ()=>{
  const idx=buildIndex(league());
  const last=idx.games.length-1;
  const row=idx.all.find(r=>r.gi===last&&r.site==='H');
  const {candidates}=mine(idx,row,before(idx,row.date));
  const best=pick(candidates,10);
  assert.ok(best.some(c=>c.market==='ats'&&c.ids.includes('home')&&c.l===0));
  const ats=best.find(c=>c.market==='ats');
  assert.equal(verdict(ats,row).text,row.t+' -3');
  assert.equal(grade(ats,row),1);
  const [game]=gameTrends(idx,[{...idx.games[last],gi:last}]);
  assert.ok(game.trends.length>0);
  assert.ok(game.trends.every(t=>t.games.every(s=>s.date<game.date)));
  // Mirror trends from the road side are not shown twice.
  const keys=game.trends.map(t=>t.market+':'+t.bet);
  assert.ok(keys.filter(k=>k===keys[0]).length<=2);
});

test('previews the earliest week with unplayed games and grades the one before it', ()=>{
  const rows=[
    line(2026,12,'2026-11-30','13:00','A',20,'B',10,{spread:1}),
    line(2026,13,'2026-12-06','20:20','HOU',10,'PIT',13,{spread:-2.5}),
    line(2026,13,'2026-12-07','20:15','DAL',null,'SEA',null,{spread:6.5}),
    line(2026,14,'2026-12-10','20:15','MIN',null,'NE',null,{spread:-5.5}),
  ];
  const idx=buildIndex(compactGames(parseCsv(csv(rows))));
  const {upcoming,recent}=slateWeeks(idx,'2026-12-07');
  assert.deepEqual(upcoming.map(g=>g.home),['PIT','SEA']);
  assert.deepEqual(recent.map(g=>g.home),['B']);
  const next=slateWeeks(idx,'2026-12-08');
  assert.deepEqual(next.upcoming.map(g=>g.home),['NE']);
});

test('a moneyline trend backs the side that beats its price, not the side that wins more often', ()=>{
  const row={t:'ARI',o:'NO',line:7.5,done:true,win:1,cover:1,over:1};
  const longshot={market:'su',w:35,l:74,expected:.203};
  assert.equal(backs(longshot),true);
  assert.equal(verdict(longshot,row).side,'ARI');
  assert.equal(grade(longshot,row),1);
  // Favorites that win most games but fewer than their price implied are a fade.
  const favorite={market:'su',w:70,l:30,expected:.82};
  assert.equal(verdict(favorite,row).side,'NO');
  assert.equal(grade(favorite,row),-1);
  // Ordinary cases, spreads and totals keep the winning-record rule.
  assert.equal(verdict({market:'su',w:45,l:13,expected:.57},row).side,'ARI');
  assert.equal(verdict({market:'su',w:13,l:30,expected:.58},row).side,'NO');
  assert.equal(verdict({market:'ats',w:60,l:40},row).text,'ARI +7.5');
  assert.equal(verdict({market:'ats',w:40,l:60},row).text,'NO -7.5');
  assert.equal(verdict({market:'ou',w:40,l:60},row).bet,'Under');
});
