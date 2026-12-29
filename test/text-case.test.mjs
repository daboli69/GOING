import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {emoji,sentence,titleCase} from '../site/text-case.mjs';

test('titles are in Title Case and keep names, codes and numbers',()=>{
  for(const [from,to] of [['Wins against what the price needed','Wins Against What the Price Needed'],['Check for updates','Check for Updates'],['same-game parlays','Same-Game Parlays'],
    ['Head-to-head','Head-to-Head'],['Trends on this game','Trends on This Game'],['nba props','NBA Props'],['LeBron James over 27.5 points','LeBron James Over 27.5 Points'],
    ['nflverse play data','nflverse Play Data'],['Today: the picks','Today: The Picks'],['Group by','Group By'],['60+ min','60+ Min'],['td board','TD Board']])assert.equal(titleCase(from),to);
  assert.equal(titleCase('this page updates every minute. Prices move.'),'This page updates every minute. Prices move.');
  assert.equal(titleCase('of the court',{start:false}),'of the Court');
});
test('a note starts with a capital and is otherwise left alone',()=>{
  assert.equal(sentence('graded after each game'),'Graded after each game');assert.equal(sentence(' (sent to Discord)'),' (Sent to Discord)');
  for(const same of ['hoopR box scores','vs BOS','27.5 points','goingplaybook.com','xFG by zone'])assert.equal(sentence(same),same);
});
test('no emoji on the site: none in its code, and any from a data source are taken out',async()=>{
  assert.equal('🔥 Hot ⚠️ pick ↗'.replace(emoji,''),'Hot pick ');
  assert.equal('60+ min → ✓ #3 ★'.replace(emoji,''),'60+ min → ✓ #3 ★');
  const root=new URL('../site/',import.meta.url);
  for(const f of await readdir(root))if(/\.(mjs|css)$/.test(f)&&f!=='book-lag-names.mjs')   // that file keeps Discord's icons
    assert.deepEqual((await readFile(new URL(f,root),'utf8')).match(emoji)??[],[],f);
});
