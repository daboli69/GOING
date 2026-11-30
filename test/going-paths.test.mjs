import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectParlayDelivery,missingPublication} from '../scripts/parlay-delivery.mjs';
import {trackerFeed} from '../site/tracker-feed.mjs';
import {evidenceCohorts,trackerEvidence} from '../site/parlay-tracker-evidence.mjs';
import {quoteStatus} from '../site/parlay-ui.mjs';

const now=Date.parse('2026-11-30T22:30:00Z');
const ago=minutes=>new Date(now-minutes*60000).toISOString();

test('new deploy timestamps do not hide delayed active prices or NFL reports',async()=>{
  const price={date:'2026-11-30',a:'ATL',h:'MIA',over:'-110'};
  const files={
    '/data/live/manifest.json':{updated:ago(1)},
    '/data/nfl-schedule.json':[{...price,time:'20:00',id:'game-nfl'}],
    '/data/live/odds-nfl.json':[{...price,capturedAt:ago(60)}, {...price,h:'JAX',capturedAt:ago(2)}],
    '/data/live/nfl-availability.json':{checkedAt:ago(2),reportAt:ago(240)},
    '/data/live/slate-nba-2026-11-30.json':[{...price,iso:ago(-90),status:'FUT'}],
    '/data/live/nba-main-lines-2026-11-30.json':[],
    '/data/live/slate-nba-2026-12-01.json':[],
    '/data/tracker/parlay-legs-index.json':{updated:ago(70)},
    '/data/tracker/nfl-parlay-legs-index.json':{updated:ago(10)},
  };
  const check=async()=>Object.fromEntries((await inspectParlayDelivery(async path=>files[path]??null,now)).checks.map(c=>[c.label,c]));
  const first=await check();
  assert.equal(first['Public live snapshot'].state,'fresh');
  assert.equal(first['NFL prices'].state,'delayed');
  assert.equal(first['NFL prices'].timestamp,ago(60));
  assert.equal(first['NBA main prices'].state,'awaiting prices');
  assert.equal(first['NFL injury source report'].state,'delayed');
  assert.equal(first['NFL availability check'].state,'fresh');
  assert.equal(first['NBA leg tracker index'].state,'delayed');
  files['/data/live/odds-nfl.json'][0].capturedAt=ago(3);
  assert.equal((await check())['NFL prices'].freshGames,1);
});

test('a successful publication requires all public snapshot timestamps to reach the artifact',()=>{
  const expected={manifest:{updated:ago(4)},nbaTracker:{updated:ago(3)},nflTracker:{updated:ago(2)}};
  assert.deepEqual(missingPublication(expected,{...expected,nbaTracker:null,nflTracker:{updated:ago(7)}}),['nbaTracker','nflTracker']);
  assert.deepEqual(missingPublication(expected,{...expected,manifest:{updated:ago(1)}}),[]);
});

test('tracker failures do not publish partial statistics and recovery retains the last complete snapshot',async()=>{
  let failed=true, age=20;
  const load=trackerFeed('parlay-legs',undefined,async url=>{
    if(url.includes('-index.json'))return {updated:ago(age),count:2,months:['2026-10','2026-11']};
    if(failed&&url.includes('2026-11'))return null;
    return [{key:url}];
  },{requireComplete:true});
  const first=await load();
  assert.deepEqual(first.rows,[]);
  assert.match(first.notice,/complete snapshot/);
  failed=false;
  const good=await load();
  assert.equal(good.rows.length,2);
  failed=true;age=1;
  const fallback=await load();
  assert.strictEqual(fallback.rows,good.rows);
  assert.equal(fallback.index.updated,ago(20));
  assert.match(fallback.notice,/last complete/);
  failed=false;
  assert.equal((await load()).index.updated,ago(1));
});

test('evidence uses chronological slate clusters and excludes post-start, pending, void, and pushed records',()=>{
  const src=Array.from({length:20},(_,i)=>Array.from({length:12},(_,j)=>{
    const date='2026-11-'+String(i+1).padStart(2,'0');
    return {date,game:date+'-'+(j%4),stat:'Points',side:'Over',alternate:false,decision:'Selected',
      observedAt:date+'T18:00Z',capturedAt:date+'T17:59Z',tip:date+'T20:00Z',graded:date+'T23:00Z',
      result:j<(i%2?6:8)?'won':'lost',odds:'-110'};
  })).flat();
  const [leg]=src;
  const excluded=[{result:'void'},{result:'push'},{result:undefined},{observedAt:leg.tip},{graded:undefined}]
    .map(changes=>({...leg,...changes}));
  const e=trackerEvidence([...src,...excluded].reverse(),evidenceCohorts(['Points'],true),()=>.8);
  const {earlier,later,status}=e.groups.find(g=>g.id==='selected');
  assert.equal(e.rows.length,240);
  assert.equal(e.split,'2026-11-13');
  assert.equal(earlier.to,'2026-11-12');
  assert.equal(later.from,e.split);
  assert.equal(later.slates,8);
  assert.equal(later.n,96);
  assert.equal(later.games,32);
  assert.equal(status,'Overconfident');
  assert.ok(later.interval[1]<-.05);
  assert.ok(later.roi>0);
  const noIndependence=trackerEvidence(src.filter(l=>l.date===leg.date),evidenceCohorts(['Points'],false),()=>.8);
  assert.equal(noIndependence.groups[0].status,'Too little data');
});

test('quote status preserves the source timestamp, gives warnings, and omits unavailable ages',()=>{
  assert.match(quoteStatus(ago(12),now),/Latest verified price capture · 12 min ago/);
  assert.match(quoteStatus(ago(75),now),/Price refresh delayed · 75 min ago/);
  assert.match(quoteStatus(ago(360),now),/360 min ago.*cannot qualify/);
  assert.equal(quoteStatus(null,now),'');
});
