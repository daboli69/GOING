import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {menus,menuEntries,routes,tabGroups,tabsFor} from '../site/config.mjs';
import {directoryLinks} from '../site/directory.mjs';
import {grid} from '../site/ui.mjs';

const order=['Live','Forecasts','Matchups','Props','Parlays','Promos','Record'];
test('every sport uses the same menu order',()=>{
  for(const [sport,menu] of Object.entries(menus)){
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
