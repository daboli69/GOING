import test from 'node:test';
import assert from 'node:assert/strict';
import {injuryNewsPage,injuryRows,loadInjuryNews,readInjuries,recentAbsences} from '../site/nba-injury-news.mjs';
import {current as S} from '../site/ui.mjs';

const now=Date.parse('2026-12-28T15:00:00Z');
const x=(name,status,date,detail='')=>({name,pos:'G',status,date,detail});
const injuries={'Golden State Warriors':[x('Stephen Curry','Out','2026-12-28T04:31Z','Knee <b>'),x('Draymond Green','Out','2026-12-28T04:58Z'),x('Jimmy Butler III','Out','2026-12-11T01:02Z')],
  'Minnesota Timberwolves':[x('Jonathan Kuminga','Day-To-Day','2026-12-28T03:12Z')],'LA Clippers':[x('A Clipper','Out','2026-12-01T00:00Z')],'Portland Trail Blazers':[x('A Blazer','Out',undefined)]};
test('entries are listed newest first with the site’s team codes, and an entry without a time goes last',()=>{
  assert.deepEqual(injuryRows(injuries).map(r=>r.team),['GSW','GSW','MIN','GSW','LAC','POR']);
  assert.deepEqual(injuryRows(null),[]);
});
test('recent absences leave out entries older than a week and keep questionable players apart',()=>{
  assert.deepEqual(recentAbsences(injuries,'GS',now),{out:['Draymond Green','Stephen Curry'],maybe:[]});
  assert.deepEqual(recentAbsences(injuries,'MIN',now),{out:[],maybe:['Jonathan Kuminga']});
  assert.deepEqual(recentAbsences(null,'MIN',now),{out:[],maybe:[]});
});
test('the page shows upcoming games, filters, and says when it is using the saved copy',()=>{
  S.route={sport:'nba',id:'nba-injury-news'};
  const d={injuries,checked:'2026-12-28T14:59:00Z',games:[{a:'GSW',h:'PHX',iso:'2026-12-29T02:00:00Z'},{a:'MIN',h:'DEN',iso:'2026-12-27T02:00:00Z'}]};
  S.f={injuryStatus:'All',injuryTeams:'All teams'};
  const all=injuryNewsPage(d,now);
  assert.ok(all.includes('Draymond Green, Stephen Curry')&&all.includes('at PHX')&&all.includes('Knee &lt;b&gt;')&&all.includes('Checked Dec 28, 9:59 AM ET'));
  S.f={injuryStatus:'Questionable',injuryTeams:'All teams'};
  const maybe=injuryNewsPage({...d,games:[]},now);
  assert.ok(maybe.includes('Jonathan Kuminga')&&!maybe.includes('Stephen Curry'));
  S.f={injuryStatus:'All',injuryTeams:'Playing next'};
  assert.ok(!injuryNewsPage({...d,checked:null},now).includes('A Clipper'));
  assert.ok(injuryNewsPage({...d,checked:null},now).includes('copy saved at the last site update'));
});
test('a failed read falls back to the saved copy, and an empty report is not shown as nobody hurt',async t=>{
  const real=globalThis.fetch;t.after(()=>{globalThis.fetch=real;});
  globalThis.fetch=async url=>String(url).includes('espn')?{ok:false,status:503}:{ok:true,json:async()=>injuries};
  const r=await readInjuries();
  S.injuryNews={checked:'2026-12-28T14:59:00Z'};assert.equal(await loadInjuryNews(),S.injuryNews);
  S.injuryNews=null;assert.equal((await loadInjuryNews()).checked,null);
  assert.equal(r.checked,null);assert.ok(r.injuries['LA Clippers']);
  globalThis.fetch=async()=>({ok:true,json:async()=>({})});
  assert.equal(await readInjuries(),null);
});
