import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {routes,href} from '../site/config.mjs';
import {directoryLinks} from '../site/directory.mjs';
import {homePage,accuracyBoard,matchupCard} from '../site/home.mjs';

test('Explore keeps every registered view, including deep links and seasonal visibility',()=>{
  for(const [day,open] of [['2026-12-22',true],['2026-12-26',false]]){
    const links=[...directoryLinks('',day).matchAll(/<a href="([^"]*)" data-find="([^"]*)"/g)];
    const active=routes.filter(r=>open||r.id!=='christmas-ladder');
    assert.deepEqual(links.map(m=>m[1]).sort(),active.map(r=>href(r.path)).sort());
    for(const sport of ['nba','nfl']){
      const path=href((sport==='nba'?'up':'long')+'/suggested-parlays.html');
      assert.ok(links.some(m=>m[1]===path&&m[2].includes('props')));
      const hits=links.filter(m=>m[2].includes(sport)&&m[2].includes('tracker'));
      assert.ok(hits.some(m=>m[1]===href(sport==='nba'?'up/parlay-tracker.html':'long/parlay-tracker.html')));
    }
  }
});

test('both parlay lists and leg trackers are directly reachable from home',()=>{
  const page=homePage();
  for(const sport of ['up','long'])for(const view of ['suggested-parlays','parlay-tracker']){
    assert.ok(page.includes('href="'+href(sport+'/'+view+'.html')+'"'));
  }
});

test('art is pointer-transparent, motion is opt-in by system preference, and fonts are local WOFF2',async()=>{
  const {createArt}=await import('../site/game-art.mjs');
  assert.equal(typeof createArt,'function');
  const css=await readFile(new URL('../site/edition.css',import.meta.url),'utf8');
  assert.ok(css.includes(String.raw`[data-act=parlayStat]:before{content:"\2713"`));
  assert.ok(css.includes(String.raw`.door-links a:after{content:"\2192"`));
  assert.match(css,/\.game-art\{[^}]*pointer-events:none/);
  assert.match(css,/prefers-reduced-motion:no-preference/);
  assert.deepEqual([...css.matchAll(/@font-face\s*\{font-family:([^;]+)/g)].map(m=>m[1]),['Archivo','Barlow']);
  for(const [,font] of css.matchAll(/url\((fonts\/[^)]+)\)/g)){
    const data=await readFile(new URL('../site/'+font,import.meta.url));
    assert.equal(data.toString('ascii',0,4),'wOF2');
  }
});

test('winner comparison requires both rates for the same league and a positive game count',()=>{
  const nba={games:42,modelAccuracy:0.5,marketAccuracy:0.625};
  assert.equal(accuracyBoard(), '');
  assert.equal(accuracyBoard({nba:{...nba,games:0},nfl:{...nba,marketAccuracy:null}}),'');
  const board=accuracyBoard({nba,nfl:{...nba,modelAccuracy:1.1}});
  assert.match(board,/NBA.*42 games.*50(?:\.0)?%.*62\.5%/);
  assert.doesNotMatch(board,/NFL/);
});

test('forecast graphics preserve league, team order, probability and original time',()=>{
  const model={top:{team:'MEM',opp:'MIL',p:.6366},generated_at:'2026-12-12T11:07:05Z'};
  const html=matchupCard('nba',model,Date.parse(model.generated_at)+60000);
  assert.ok(html.includes(href('up/')));
  assert.match(html,/mem.png.*63\.7%.*MEM win.*mil.png/);
  assert.match(html,/1 min ago/);
  assert.equal(matchupCard('nba',null,0),'');
  assert.equal(matchupCard('nba',{top:{...model.top,p:null}},0),'');
  assert.equal(matchupCard('nba',{top:{...model.top,opp:'MEM'}},0),'');
});

test('playbook links resolve within the saved NBA date and active NFL week only',async()=>{
  const {forecastLink}=await import('../site/models.mjs');
  const generated_at='2026-12-12T11:00:00Z';
  const params=new URLSearchParams({issued:generated_at,match:'MEM-MIL',day:'2026-12-12'});
  const game={away:'MIL',home:'MEM',gid:42};
  const nba={generated_at,days:{'2026-12-12':[game],'2026-12-13':[{...game,gid:43}]}};
  assert.equal(forecastLink('nba',nba,params).id,'42');
  params.delete('day');
  assert.equal(forecastLink('nba',nba,params),null);
  const next={away_team:'TEN',home_team:'DET',week:14,season:2026,status:'scheduled',game_id:'next',kickoff_utc:'2026-12-13T18:00Z'};
  const nfl={generated_at,games:[{...next,week:15,game_id:'rematch',kickoff_utc:'2026-12-20T18:00Z'},next]};
  params.set('match','DET-TEN');
  assert.equal(forecastLink('nfl',nfl,params).id,'next');
  params.set('issued','2026-12-01T10:00Z');
  assert.equal(forecastLink('nfl',nfl,params),null);
});

test('ladder cash preview uses the full rule, protected balance and integer cents',async()=>{
  const {riskPreview}=await import('../site/going-ladders.mjs');
  const {weekendPreset}=await import('../site/going-ladders-core.mjs');
  const settings={...weekendPreset(Date.parse('2026-12-12T17:00Z')),upfront:400,stakeMode:'percent',stakeValue:50};
  const bank={available:1600,protected:400};
  assert.match(riskPreview(settings,bank),/At risk.*\$8\.00.*Unstaked.*\$8\.00.*Protected.*\$4\.00/s);
  assert.match(riskPreview(settings,bank),/keep <strong>\$12\.00/);
  assert.match(riskPreview({...settings,stakeMode:'full'},bank),/keep <strong>\$4\.00/);
  assert.match(riskPreview({...settings,stakeMode:'fixed',stakeValue:4000},bank),/keep <strong>\$4\.00/);
  assert.match(riskPreview({...settings,stakeValue:101},bank),/whole percentage/);
  assert.deepEqual(bank,{available:1600,protected:400});
});
