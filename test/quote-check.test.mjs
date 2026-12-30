// A price row that cannot be read, or matches nobody, must never look like a line that was taken down. Each case records a healthy
// slate with the real tracker, damages the price file while the manifest still calls it complete, runs again, then heals it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {day,slate,track,write} from './fixtures/capture-slate.mjs';
import {quoteJudge,readQuotes} from '../scripts/quote-check.mjs';
import {healthProblems} from '../scripts/health.mjs';
import {publicQuotes} from '../scripts/market-data.mjs';

const odds={nba:'live/odds-nba-'+day+'.json',nhl:'live/odds-nhl-'+day+'.json',nfl:'live/odds-nfl.json'};
const hour=h=>day+'T'+h+':00:00Z', copy=x=>structuredClone(x);
async function folder(t,files){const dir=await mkdtemp(join(tmpdir(),'going-quotes-'));t.after(()=>rm(dir,{recursive:true,force:true}));await write(dir,files);return dir;}
// Runs the tracker at that hour on these files, with a manifest that says everything is fresh and complete.
async function run(dir,files,h){
  await write(dir,{...files,'live/manifest.json':{updated:day+'T'+(h-1)+':55:00Z',missing:[]}});
  const r=await track(dir,{at:hour(h)});assert.equal(r.status,0,r.out);return r;
}
const of=(r,test)=>[...r.picks.values()].filter(test);
const sport=s=>p=>p.sport===s;
const gone=(a,b)=>[...a.picks.keys()].filter(k=>!b.picks.has(k)).sort();
const problems=r=>r.index.capture.problems.map(p=>p.key);
const nbaGame=q=>q.a==='NO'&&q.h==='TOR';
// Player 0's Points line is really taken down in some cases, to show that the rest of the slate is still judged.
const first=files=>files[odds.nba][0].player;

/* ---------- the two audited failures ---------- */
for(const [name,hit,lost] of [['every market',()=>true,150],['only Points',q=>q.market==='Points',62]])
  test('NBA prices without a player name, '+name+': all 150 picks stay, the run says so, and a healthy feed works again',async t=>{
    const files=slate(),dir=await folder(t,files),before=await run(dir,files,15),nba=of(before,sport('nba'));
    assert.equal(nba.length,150);
    const bad=copy(files);
    for(const q of bad[odds.nba])if(nbaGame(q)&&hit(q))delete q.player;
    // Meanwhile a real NHL withdrawal must still go through.
    const saves=bad[odds.nhl].find(q=>q.market==='Saves'&&q.a==='BOS');bad[odds.nhl]=bad[odds.nhl].filter(q=>q!==saves);
    const after=await run(dir,bad,16);
    const at=p=>({...p,at:null}), untouched=p=>name==='every market'||p.market==='Points';
    assert.deepEqual(of(after,sport('nba')).map(at),nba.map(at),'the same picks with the same last known prices');
    for(const p of nba.filter(untouched))assert.equal(after.picks.get(p.k).at,p.at,'a kept pick is not stamped as seen again');
    assert.deepEqual(gone(before,after).map(k=>before.picks.get(k).player),[saves.player]);
    assert.equal(after.index.capture.held,lost);
    assert.deepEqual(problems(after),['nba price has no player name']);
    assert.match(after.out,new RegExp('::warning::Pick capture: nba 2026-12-28: '+lost+' recorded picks kept'));
    assert.ok(healthProblems({tracker:after.index},Date.parse(hour(16))).some(p=>/has no player name/.test(p.text)));
    // Still damaged an hour later: still kept.
    assert.deepEqual(gone(after,await run(dir,bad,17)),[]);
    // Healthy again: prices follow the feed, first prices are kept, and what is really gone goes.
    const well=copy(files),name0=first(files);
    well[odds.nba]=well[odds.nba].filter(q=>!(q.player===name0&&q.market==='Points'));
    for(const q of well[odds.nba])if(q.market==='Points'){q.line+=1;q.over='-135';}
    const healed=await run(dir,well,18),points=of(healed,p=>p.sport==='nba'&&p.market==='Points'&&p.side==='Over');
    assert.deepEqual(gone(after,healed),['Over','Under'].map(side=>['nba',day,'401910207','5000','Points',side].join('|')));
    assert.ok(points.length>20&&points.every(p=>p.odds==='-135'&&p.line===before.picks.get(p.k).line+1));
    assert.ok(points.every(p=>assert.deepEqual(p.first,before.picks.get(p.k).first)===undefined));
    assert.deepEqual([problems(healed),healed.index.capture.held],[[],0]);
  });

/* ---------- names and matching ---------- */
test('names that match no player keep the picks they may belong to, for as long as they are there',async t=>{
  for(const garble of [()=>'???1',(q,i)=>'Player #'+i,q=>q.player.split('').reverse().join('')]){
    const files=slate(),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
    bad[odds.nba].forEach((q,i)=>{if(nbaGame(q)&&q.market==='Points')q.player=garble(q,i);});
    const reb=bad[odds.nba].find(q=>q.market==='Rebounds');bad[odds.nba]=bad[odds.nba].filter(q=>q!==reb);
    const again=[await run(dir,bad,16),await run(dir,bad,17)];
    for(const after of again)assert.deepEqual(gone(before,after),['Over','Under'].map(side=>['nba',day,'401910207','5000','Rebounds',side].join('|')),'the Rebounds line was really taken down');
    assert.equal(problems(again[1]).length,1);
    assert.deepEqual(problems(await run(dir,files,18)),[]);
  }
});

test('one garbled name in a market is enough to keep the pick it may belong to',async t=>{
  const files=slate(),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
  bad[odds.nba].find(q=>q.market==='Assists').player='Plyr N0mber';
  const after=await run(dir,bad,16);
  assert.deepEqual(gone(before,after),[]);
  assert.deepEqual(problems(after),['nba price has a name that matches no player']);
});

test('names the site has never known are not corruption: withdrawals go through beside them',async t=>{
  const files=slate(),dir=await folder(t,files),rookie={...files[odds.nba][0],player:'New Rookie',line:4.5};
  assert.ok(files[odds.nba].some(q=>q.player==='Nobody Known'),'the slate has one from the start');
  const before=await run(dir,files,15);
  files[odds.nba].push(rookie);
  const added=await run(dir,files,16);
  assert.deepEqual([gone(before,added),problems(added)],[[],[]],'a new unknown name with nothing missing is no fault');
  files[odds.nba]=files[odds.nba].filter(q=>!(q.player===first(files)&&q.market==='Points'));
  const after=await run(dir,files,17);
  assert.equal(gone(added,after).length,2);
  assert.deepEqual([problems(after),after.index.capture.held],[[],0]);
});

test('a price that is posted for a recorded player but no longer matched is a fault; the player spelled another way in the archive',async t=>{
  const files=slate(),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
  for(const p of Object.values(bad['nba-2027.json'].players))p[0]='X '+p[0];
  const after=await run(dir,bad,16);
  assert.deepEqual(of(after,sport('nba')),of(before,sport('nba')));
  assert.deepEqual(problems(after),['nba price is posted but was not matched']);
  assert.equal(after.index.capture.tools['nba '+day+' nba-props'].status,'empty');
});

test('a player a tool leaves out by its own rule is dropped as before, although his price is still posted',async t=>{
  const files=slate(),dir=await folder(t,files),before=await run(dir,files,15);
  for(const row of files['nba-2027.json'].pg['5001'])row[5]=6;                                           // out of the rotation
  files['live/nfl-availability.json'].teams['Buffalo Bills']=[{name:files['nfl-2026.json'].players.BUF4[0],pos:'WR',status:'Out',date:day+'T12:00:00Z'}];
  const after=await run(dir,files,16),left=gone(before,after).map(k=>before.picks.get(k));
  assert.deepEqual(new Set(left.filter(sport('nba')).map(p=>p.id)),new Set(['5001']));
  assert.ok(left.some(p=>p.id==='BUF4'&&p.market==='Receiving'));
  assert.deepEqual([problems(after),after.index.capture.held],[[],0]);
});

/* ---------- damaged fields ---------- */
test('each kind of damaged field keeps that pick with its last price, and nothing else',async t=>{
  const k=side=>['nba',day,'401910207','5000','Points',side].join('|');
  for(const [name,damage,why,kept=['Over','Under']] of [
    ['a line that is a word',q=>{q.line='abc';},'has no usable line'],
    ['no line',q=>{q.line=null;},'has no usable line'],
    ['an empty line',q=>{q.line='';},'has no usable line'],
    ['an unknown market',q=>{q.market='Pnts';},'has an unknown market'],
    ['a market that is not text',q=>{q.market=7;},'has an unknown market'],
    ['no market',q=>{delete q.market;},'has an unknown market'],
    ['the wrong day',q=>{q.date='2026-12-27';},'does not match a game on the slate'],
    ['a team that is not playing',q=>{q.a='XXX';},'does not match a game on the slate'],
    ['a price that is a word',q=>{q.under='N/A';},'has an unreadable price',['Under']],
    ['a price that cannot exist',q=>{q.over='+3';},'has an unreadable price',['Over']],
    ['no price on either side',q=>{delete q.over;delete q.under;},'has an unreadable price'],
    ['a name that is not text',q=>{q.player={first:'x'};},'has no player name'],
    ['no record at all',(q,rows)=>{rows[0]=null;},'is not a price record']]){
    const files=slate(['nba']),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
    damage(bad[odds.nba][0],bad[odds.nba]);
    // Another player's Rebounds line is really gone.
    const other=bad[odds.nba].filter(q=>q?.market==='Rebounds')[2];bad[odds.nba]=bad[odds.nba].filter(q=>q!==other);
    const after=await run(dir,bad,16),left=gone(before,after).map(x=>before.picks.get(x));
    // Rows that name nobody or no market can stand for more than one pick. They still never cost one.
    const wide=['a name that is not text','no record at all'].includes(name);
    if(!(name==='no record at all'))assert.deepEqual([...new Set(left.map(p=>p.player+p.market))],[other.player+'Rebounds'],name);
    for(const side of kept)assert.deepEqual(after.picks.get(k(side)),before.picks.get(k(side)),name+' '+side);
    // An Over whose price alone is unreadable is found again and keeps its old price, so it is not counted as held.
    if(!wide)assert.equal(after.index.capture.held,name==='a price that cannot exist'?0:name==='no price on either side'?1:kept.length,name);
    assert.deepEqual(problems(after),['nba price '+why],name);
  }
});

test('a damaged row for a new pick is reported and never recorded',async t=>{
  const files=slate(['nba']),dir=await folder(t,files);
  Object.assign(files[odds.nba][0],{line:'abc'});Object.assign(files[odds.nba][3],{under:'even money'});delete files[odds.nba][4].player;
  const run1=await run(dir,files,15);
  assert.equal(run1.picks.has(['nba',day,'401910207','5000','Points','Over'].join('|')),false);
  assert.ok(of(run1,()=>true).every(p=>Number.isFinite(p.line)&&(p.odds==null||/^[+-]\d+$/.test(p.odds))));
  assert.deepEqual(problems(run1).sort(),['nba price has no player name','nba price has no usable line']);
});

test('a price file that is not a list counts as unreadable',async t=>{
  const files=slate(),dir=await folder(t,files),before=await run(dir,files,15);
  for(const s of ['nba','nhl','nfl'])files[odds[s]]={error:'busy'};
  const after=await run(dir,files,16);
  assert.deepEqual(gone(before,after),[]);
  assert.match(after.out,/could not use live\/odds-nfl\.json: not a list/);
});

/* ---------- NHL and NFL ---------- */
test('NHL: one game without names keeps its picks, prices and tool labels while the other game drops a withdrawn line',async t=>{
  const files=slate(),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
  for(const q of bad[odds.nhl])if(q.a==='BOS')delete q.player;
  const point=bad[odds.nhl].find(q=>q.a==='NYR'&&q.market==='Points');bad[odds.nhl]=bad[odds.nhl].filter(q=>q!==point);
  const after=await run(dir,bad,16),bos=p=>p.sport==='nhl'&&p.a==='BOS';
  assert.ok(of(before,bos).some(p=>p.market==='Anytime Goals'&&p.odds&&p.tools['nhl-best']),'goal picks that the page would still list without a price');
  for(const p of of(before,bos).filter(p=>p.odds!=null))assert.deepEqual(after.picks.get(p.k),p,p.k);
  assert.deepEqual(gone(before,after).map(k=>before.picks.get(k)).map(p=>p.player+p.market),[point.player+'Points']);
  assert.deepEqual(problems(after),['nhl price has no player name']);
});

test('NHL: garbled goal names in one market do not cost a price or a pick',async t=>{
  const files=slate(['nhl']),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
  for(const q of bad[odds.nhl])if(q.market==='Anytime Goals')q.player='#'+q.player.slice(-2)+'?';
  const after=await run(dir,bad,16);
  assert.deepEqual(gone(before,after),[]);
  for(const p of of(before,p=>p.market==='Anytime Goals'&&p.odds!=null))assert.deepEqual(after.picks.get(p.k),p);
  assert.deepEqual(problems(after),['nhl price has a name that matches no player']);
});

test('NFL: a market without names in one game keeps those picks; the other game and markets are judged as usual',async t=>{
  for(const [name,damage,why] of [['blank',q=>{delete q.player;},'has no player name'],['garbled',q=>{q.player='~'+q.player.slice(4);},'has a name that matches no player']])
    for(const market of ['Receiving','Rushing','Passing','Anytime TD','First TD']){
      const files=slate(['nfl']),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
      for(const q of bad[odds.nfl])if(q.a==='KC'&&q.market===market)damage(q);
      const other=bad[odds.nfl].find(q=>q.a==='BUF'&&q.market==='Rushing');bad[odds.nfl]=bad[odds.nfl].filter(q=>q!==other);
      const after=await run(dir,bad,16),label=name+' '+market,hit=p=>p.a==='KC'&&p.market===market;
      assert.ok(of(before,hit).length,label+' has picks to lose');
      assert.deepEqual([...new Set(gone(before,after).map(k=>before.picks.get(k)).map(p=>p.player+p.market))],[other.player+'Rushing'],label);
      assert.deepEqual(of(after,hit),of(before,hit),label);
      assert.deepEqual(problems(after),['nfl price '+why],label);
    }
});

test('NFL: a tool that runs but returns none of its posted prices keeps its picks',async t=>{
  const files=slate(['nfl']),dir=await folder(t,files),before=await run(dir,files,15),bad=copy(files);
  // The play-by-play lost its receivers: Player Props has nobody to list, and throws nothing.
  for(const plays of Object.values(bad['nfl-2026.json'].events))for(const p of plays){p[11]='';p[9]='';}
  const after=await run(dir,bad,16),receiving=p=>p.market==='Receiving';
  assert.ok(of(before,receiving).length>5);
  assert.deepEqual(of(after,receiving).map(p=>p.k),of(before,receiving).map(p=>p.k));
  assert.ok(problems(after).includes('nfl price is posted but was not matched'));
});

test('NFL: lines for another week are not damage and do not hold a withdrawn pick',async t=>{
  const files=slate(['nfl']),dir=await folder(t,files);
  files['nfl-schedule.json'].push({id:'2026_18_KC_BUF',date:'2027-01-10',time:'13:00',week:18,a:'KC',h:'BUF'});
  const line=files[odds.nfl].find(q=>q.a==='KC'&&q.market==='Rushing');
  files[odds.nfl].push({...line,date:'2027-01-10',h:'BUF'});
  const before=await run(dir,files,15);
  assert.deepEqual(problems(before),[]);
  files[odds.nfl]=files[odds.nfl].filter(q=>q!==line);
  const after=await run(dir,files,16);
  assert.deepEqual([...new Set(gone(before,after).map(k=>before.picks.get(k)).map(p=>p.player+p.market))],[line.player+'Rushing']);
  assert.deepEqual([problems(after),after.index.capture.held],[[],0]);
});

/* ---------- the rules on their own ---------- */
test('a clean feed has nothing damaged, and tools get the very rows that were posted',()=>{
  const games=[{id:1,a:'A',h:'B',day:'2026-12-30'}], row={player:'Al Bee',market:'Points',line:1.5,date:'2026-12-30',a:'A',h:'B',over:'+100',under:null};
  const clean=readQuotes('nba',[row,{...row,market:'First Basket'}],games);
  assert.deepEqual([clean.usable.length,clean.usable[0]===row,clean.damaged],[1,true,[]]);
  assert.equal(readQuotes('nfl',[{...row,market:'Receptions'}],games).damaged.length,0,'markets the feed has and no tool uses');
});
test('without an earlier run to compare with, unknown names count only where no name was recognised',()=>{
  const g=new Map([['1',{id:'1',a:'A',h:'B'}]]), row=(player,market)=>({player,market,line:1.5,a:'A',h:'B',over:'+100',under:'-120'}), p=market=>({sport:'nba',game:'1',id:'7',market,side:'Over',player:'Gone Guy',odds:'+100',tools:{x:{}}});
  const posted=readQuotes('nba',[row('Al Bee','Points'),row('Who Dat','Points'),row('Who Dat','Assists')],[{id:1,a:'A',h:'B',day:'d'}]);
  const captures=[{tool:'x',status:'ok',markets:['Points','Assists'],picks:[{game:'1',market:'Points',id:'3',title:'Al Bee · Points',line:1.5}],skipped:[]}];
  const judge=quoteJudge('nba',posted,captures,{games:g});
  assert.equal(judge.doubt(p('Points')),null);
  assert.equal(judge.doubt(p('Assists')),'has a name that matches no player');
});

/* ---------- at the source ---------- */
test('a listing the feed cannot read counts as a market that was not read, not as a line taken down',async()=>{
  const game={date:'2099-12-30',a:'BOS',h:'CHI'}, good={event_ticker:'KXNBAPTS-99DEC30BOSCHI',status:'active',title:'Al Bee: 15+ points',floor_strike:14.5,yes_ask_dollars:'0.5',yes_ask_size_fp:'9',no_ask_dollars:'0.52',no_ask_size_fp:'9'};
  const read=async(list)=>{const failed=[];const quotes=await publicQuotes('nba',[game],{only:['Points'],onFailure:x=>failed.push(...x),read:async()=>({ok:true,status:200,headers:new Headers(),json:async()=>({markets:list,cursor:''})})});return {quotes:quotes.length,failed};};
  assert.deepEqual(await read([good,{...good,title:'Cy Dee: 10+ points',status:'closed'}]),{quotes:1,failed:[]});
  assert.deepEqual(await read([good,{...good,title:'15+ points'},{...good,title:undefined}]),{quotes:1,failed:[{market:'Points',game}]});
  assert.deepEqual((await read([{...good,floor_strike:undefined}])).failed.length,1);
  assert.deepEqual((await read([good,{...good,title:'15+ points',yes_ask_dollars:'1.0',no_ask_dollars:'0'}])).failed,[],'nothing to bet on, nothing lost');
});
