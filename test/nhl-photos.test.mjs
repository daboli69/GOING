import test from 'node:test';
import assert from 'node:assert/strict';
import {matchPhotos} from '../scripts/nhl-photos.mjs';

test('NHL photo ids match on plain names and skip names two players share',()=>{
  const ours=[{playerId:1,skaterFullName:'Tim Stützle'},{playerId:2,skaterFullName:'Elias Pettersson'},{playerId:3,skaterFullName:'Elias Pettersson'},{playerId:4,goalieFullName:'No Match'}];
  assert.deepEqual(matchPhotos(ours,[{id:'10',fullName:'Tim Stutzle'},{id:'11',fullName:'Elias Pettersson'}]),{1:'10'});
});
