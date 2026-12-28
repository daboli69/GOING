import test from 'node:test';
import assert from 'node:assert/strict';
import {nflName} from '../site/nfl-availability.mjs';
import {changedQuarterbacks,nflForecast} from '../site/nfl-forecast.mjs';
import {nextJackpotDay} from '../site/nfl-td-jackpot.mjs';

test('a player listed by nickname in one feed and full name in another is the same player',()=>{
  assert.equal(nflName('Kenneth Gainwell'),nflName('Kenny Gainwell'));
  assert.equal(nflName('Zonovan Knight'),nflName('Bam Knight'));
  assert.equal(nflName('Nathan Carter'),nflName('Nate Carter'));
  assert.notEqual(nflName('Nathan Cartwright'),nflName('Nate Carter'));
});

test('a winner forecast is dropped before the game when its quarterback is out or replaced',()=>{
  const game=(home,status='scheduled')=>({status,away_team:'NE',home_team:'LAC',forecast:{champion:{p_home:.6}},
    player_intel:{qb:{away:{champion_assumes:'Drake Maye',live_projection:'Drake Maye'},home}}});
  const same=game({champion_assumes:'Justin Herbert',live_projection:'Justin Herbert',starter_listed_out:false});
  assert.equal(nflForecast(same).p_home,.6);
  const swapped=game({champion_assumes:'Justin Herbert',live_projection:'Trey Lance',starter_listed_out:true});
  assert.equal(nflForecast(swapped),null);
  assert.deepEqual(changedQuarterbacks(swapped),[{team:'LAC',was:'Justin Herbert',now:'Trey Lance'}]);
  assert.equal(nflForecast(game({champion_assumes:'Justin Herbert',starter_listed_out:true})),null);
  assert.ok(nflForecast({...swapped,status:'final'}),'a finished game keeps its record');
  assert.ok(nflForecast({forecast:{champion:{p_home:.5}}}),'no quarterback data means no change');
});

test('the TD Jackpot opens on the contest day that comes next',()=>{
  const games=[{id:'t',date:'2026-12-31',time:'20:15'},{id:'s',date:'2027-01-03',time:'13:00'}];
  assert.equal(nextJackpotDay(games,Date.parse('2026-12-29T12:00:00Z')),'Thursday');
  assert.equal(nextJackpotDay(games,Date.parse('2027-01-01T12:00:00Z')),'Sunday');
  assert.equal(nextJackpotDay([],Date.parse('2027-01-01T12:00:00Z')),'Sunday');
});
