import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {per100,moreTimes,luck,luckNote} from '../site/plain-chance.mjs';
import {evidenceLevel} from '../site/evidence.mjs';
import {messages,newPlays} from '../scripts/book-lag-alerts.mjs';

test('a difference in chance reads as wins per 100 bets',()=>{
  assert.equal(per100(.031),'+3.1 per 100');assert.equal(per100(-.007),'−0.7 per 100');assert.equal(per100(null),'—');
  assert.equal(moreTimes(.031),'3.1 more times per 100 bets');assert.equal(moreTimes(-.02),'2.0 fewer times per 100 bets');
  assert.equal(luck(4),'is very unlikely to be luck');assert.equal(luck(.5),'could still be luck');assert.equal(luckNote(null),'too early to tell');
  assert.match(evidenceLevel({graded:200,priced:200,games:100,edge:.02,t:1}).detail,/won 2\.0 more times per 100 bets than their prices needed, which could still be luck\./);
  assert.match(evidenceLevel({graded:200,priced:200,games:100,edge:-.022,t:-4.8}).detail,/won 2\.2 fewer times per 100 bets/);
});
test('Discord gives Kalshi’s chance, what the price needs and the extra wins, never "pts"',()=>{
  const [m]=messages(newPlays([{sport:'NBA',player:'A Player',market:'Rebounds',side:'Over',line:1.5,book:'Fanatics',american:-950,fair:.935,gap:.0302,tip:'2026-12-29T00:30:00Z',matchup:'NO@TOR'}],{},Date.now()));
  const value=m.embeds[0].fields[0].value;
  assert.match(value,/about \*\*3 extra wins per 100 bets\*\*\nKalshi’s chance 93\.5% · price needs 90\.5%/);assert.doesNotMatch(m.text+value,/\bpts\b|undefined/);
});
test('the Book Lag page no longer calls a chance "pts"',async()=>{
  assert.doesNotMatch(await readFile(new URL('../site/book-lag-page.mjs',import.meta.url),'utf8'),/\bpts\b|points of chance|\(t '/);
});
