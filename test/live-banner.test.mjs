import test from 'node:test';
import assert from 'node:assert/strict';
import {homePage,liveBanner,refreshLiveNow} from '../site/home.mjs';
const game=(state,a,h)=>({id:a,date:'2026-12-29T00:30:00Z',status:{type:{state,completed:state==='post'}},competitions:[{competitors:[{homeAway:'away',team:{abbreviation:a},score:'50'},{homeAway:'home',team:{abbreviation:h},score:'55'}]}]});
const now=Date.parse('2026-12-29T06:00:00Z'), answer=(...events)=>async()=>({ok:true,json:async()=>({events})});
test('the LIVE banner shows only while a game is on, and links to the Live page',async()=>{
  assert.equal(liveBanner([]),'');
  let asked;const html=await refreshLiveNow(async u=>{asked=u;return answer(game('in','NO','TOR'),game('pre','GS','PHX'),game('post','CLE','BOS'))();},now);
  assert.match(asked,/dates=20261228$/,'after midnight it still asks for last night');
  assert.match(html,/LIVE: 1 NBA game</);assert.match(html,/NO 50–55 TOR/);assert.match(html,/up\/live\.html/);assert.doesNotMatch(html,/PHX|BOS/);
  assert.match(homePage(),/class="live-now"/);
  const down=async()=>{throw 0;};
  assert.match(await refreshLiveNow(down,now+5*60000),/LIVE/,'one failed check keeps it');assert.equal(await refreshLiveNow(down,now+11*60000),'','not for long');
  assert.equal(await refreshLiveNow(answer(game('post','NO','TOR')),now),'');assert.doesNotMatch(homePage(),/live-now"/);
  assert.match(liveBanner(['A','B','C','D'].map(a=>({status:'LIVE',a,h:'X',sa:1,sh:2}))),/4 NBA games.*\+1 more/s);
});
