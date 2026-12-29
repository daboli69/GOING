import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {menus,menuEntries,relatedPages,relatedTo,routes,sportMenu,tabGroups,tabsFor} from '../site/config.mjs';
import {directoryLinks} from '../site/directory.mjs';
import {fold,gameName,gameNames,grid,readableDate} from '../site/ui.mjs';
import {homeLinks,lagStrip} from '../site/home.mjs';
import {todayCard} from '../site/tracker.mjs';
import {lagCounts} from '../scripts/best-bets.mjs';

const order=['Live','Forecasts','Matchups','Props','Parlays','Promos','Record'];
test('every sport uses the same menu order',()=>{
  assert.deepEqual(Object.keys(menus.nba),['Tonight','Bets','Parlays','Research','Record']);assert.deepEqual(Object.keys(menus.nfl),['This Week','Bets','Parlays','Research','Record']);
  for(const [sport,menu] of Object.entries(menus)){
    if(sport==='nba'||sport==='nfl')continue;
    const at=Object.keys(menu).map(k=>order.indexOf(k));
    assert.ok(at.every(i=>i>=0),sport+' has an unknown menu');
    assert.deepEqual(at,[...at].sort((a,b)=>a-b),sport);
  }
});
test('grouped pages are real, appear once in the menu, and every page stays reachable',()=>{
  for(const g of tabGroups)for(const p of g.paths)assert.ok(routes.some(r=>r.path===p),p);
  for(const menu of Object.values(menus)){
    const all=Object.values(menu).flat().map(x=>x[1]),shown=Object.values(menu).flatMap(menuEntries);
    assert.deepEqual(shown.flatMap(x=>x[2]).sort(),all.sort());
    for(const p of all){const g=tabsFor(p);if(g)assert.equal(shown.filter(x=>x[2]===g.paths).length,1,p);}
  }
});
test('menus and see-also links lead to real pages',()=>{
  const real=p=>routes.some(r=>r.path===p);
  for(const s of ['nba','nfl'])for(const [,items] of sportMenu(s))for(const [title,path] of items)assert.ok(real(path),title);
  for(const s of ['nba','nfl'])for(const [title,path] of homeLinks(s))assert.ok(path&&real(path),s+' '+title);
  for(const g of relatedPages)for(const p of g)assert.ok(real(p),p);
  assert.ok(relatedTo('up/book-lag.html').length);
});
test('dates and game names read the same everywhere',()=>{
  const now=Date.parse('2026-12-29T12:00:00Z');
  assert.equal(readableDate('2026-12-27',now),'Dec 27');assert.equal(readableDate('2025-01-05',now),'Jan 5, 2025');assert.equal(readableDate('2026-12-27 and more',now),'2026-12-27 and more');
  assert.equal(gameName('GSW@PHX'),'GS @ PHX');assert.equal(gameName('WAS@DAL','nfl'),'WAS @ DAL');
  assert.equal(gameNames('MEM · SAS@MEM','nba'),'MEM · SA @ MEM');assert.equal(gameNames('WAS@JAX',null),'WAS @ JAX');assert.equal(gameNames('me@example.com','nba'),'me@example.com');
  assert.equal(fold('More','<p>x</p>'),'<p>x</p>','open where there is no phone');
});
test('Book Lag counts: every graded pick, and what is still open',()=>{
  const f=x=>({id:'a',name:'A',stat:'Points',side:'Over',line:1.5,book:'Fanatics',american:'+100',price:.5,gap:.03,tip:'2026-12-29T03:00:00Z',date:'2026-12-28',...x});
  const lag=lagCounts({bookLag:{updated:'x',today:[f({result:1,tip:'2026-12-29T00:00:00Z'}),f({name:'B'})],flags:[]}});
  assert.equal(lag.nfl,null);assert.equal(lag.nba.n,2);assert.equal(lag.nba.won,1);
  assert.equal(lagStrip(null),'');assert.match(lagStrip({lag:{nba:{n:3,won:1,lost:1,open:['2026-12-29T03:00:00Z']}}},Date.parse('2026-12-29T01:00:00Z')),/<strong>3<\/strong> picks today.*1 open now · 1 hit, 1 missed/);
  assert.match(todayCard([],{nba:{n:3,won:1,lost:1,open:[]}},'2026-12-28'),/NBA Book Lag.*1 hit, 1 missed.*1 to come/s);
});
test('Explore finds everyday words and lists the current sport first',()=>{
  const finds=q=>[...directoryLinks().matchAll(/data-find="([^"]*)"/g)].some(m=>m[1].includes(q));
  for(const q of ['touchdown','moneyline','injuries','home run','sgp','halftime','live betting'])assert.ok(finds(q),q);
  assert.match(directoryLinks('nhl'),/^<section><h3>GOING GOAL/);
});
test('a team banner and its table share one grid cell',()=>{
  assert.match(grid(2,['<div class="team-banner"></div><table></table>','<p>x</p>']),/<div class="team-block"><div class="team-banner"><\/div><table><\/table><\/div><p>x<\/p>/);
});
test('the page has a skip link to its content',async()=>{
  const html=await readFile(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(html,/<body>\s*<a class="skip-link" href="#main">/);
});
test('Payout Builder opens on a ticket, and offers the nearest one when none reaches the payout',async()=>{
  const {current}=await import('../site/ui.mjs'),{parlayBuilderPage}=await import('../site/parlay-builder.mjs');
  const quotes=['A','B','C','D'].map(x=>({status:'ok',sport:'NBA',book:'Fanatics',matchup:x+' @ Z'+x,player:'Player '+x,market:'Points',line:10.5,side:'Over',american:-110,fair:.52,gap:0,check:{verdict:'Neutral',season:{hits:11,n:20,rate:.55},margin:.5,last10:.5,avg:11},ageMin:2,flags:[]}));
  const before=[current.f,current.route];
  current.route={id:'payout-builder',sport:'going'};
  try{
    current.f={};
    const page=parlayBuilderPage({quotes:{updated:new Date().toISOString(),quotes}});
    assert.match(page,/#1 · \d legs/);assert.match(page,/data-act="copyTicket"/);assert.doesNotMatch(page,/No ticket reaches/);
    current.f={bkPreset:'Custom (stake and target)',bkStake:10,bkTarget:5000,bkFan:'Cash'};
    const far=parlayBuilderPage({quotes:{updated:new Date().toISOString(),quotes}});
    assert.match(far,/No ticket reaches that payout/);assert.match(far,/closest ticket/);assert.match(far,/#1 · 4 legs/);
  }finally{[current.f,current.route]=before;}
});
