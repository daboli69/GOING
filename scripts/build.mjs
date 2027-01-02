// Builds dist/ for GitHub Pages: the site folder plus one real HTML file per route, so deep links load without a server.
//   GOING_BASE=/GOING/ node scripts/build.mjs
import { cp, mkdir, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { moved, routes, sections } from '../site/config.mjs';
import { isCollege } from '../site/college-core.mjs';
import { compactNflParlays } from './nfl-parlay-archive.mjs';
import { compactNbaParlays } from './nba-parlay-archive.mjs';
import { pack } from '../site/nba-pack.mjs';
import { publishTrackerHistory } from './tracker-history.mjs';
import { nbaModelAccuracy } from '../site/nba-model-accuracy.mjs';
import { nflModelAccuracy } from '../site/nfl-model-accuracy.mjs';
import { nbaCalibrationReport } from '../site/nba-calibration.mjs';
import { nflMarketRecord } from '../site/model-market.mjs';
import { ladderTracker } from '../site/christmas-ladder-core.mjs';
import { goingWinnerEvidence } from '../site/going-ladders-evidence.mjs';
import { publishChristmasAlternates } from './christmas-ladder-data.mjs';
import { ensureSeasons } from './season-files.mjs';
import { dateKey } from '../site/ui.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const site=join(root,'site'), dist=join(root,'dist');
const base=(process.env.GOING_BASE||'/').replace(/\/?$/,'/');
// Absolute site address for link previews (actions/configure-pages base_url, e.g. https://goingplaybook.com).
const origin=(process.env.GOING_SITE||'').replace(/\/$/,'');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

await rm(dist,{recursive:true,force:true});
await cp(site,dist,{recursive:true});
const dataDir=join(dist,'data');
await publishTrackerHistory(join(dataDir,'tracker'));
for(const file of await ensureSeasons(dataDir,dateKey()))console.log('New season: published an empty '+file);
const dataFiles=new Set(await readdir(dataDir).catch(()=>[]));
const readArchive=async file=>JSON.parse(await readFile(join(dataDir,file),'utf8'));
const optionalArchive=file=>readArchive(file).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
const [nba,trackerIndex]=await Promise.all([optionalArchive('models/nba.json'),optionalArchive('tracker/index.json')]);
const modelPicks=[];
for(const month of trackerIndex?.months||[]){
  for(const row of await readArchive('tracker/picks-'+month+'.json'))if(row.kind==='model')modelPicks.push(row);
}
const nbaCalibration=nba?nbaCalibrationReport(nba,await optionalArchive('tracker/nba-closing-lines.json')):null;
if(nba)await writeFile(join(dataDir,'models','nba-accuracy.json'),JSON.stringify({...nbaModelAccuracy(nba,modelPicks.filter(row=>row.sport==='nba')),calibration:nbaCalibration}));
{
  const nfl=await optionalArchive('models/nfl.json');
  // GOING LONG member accuracy: the feed's recent games plus the tracker's pregame captures of older ones.
  if(nfl)await writeFile(join(dataDir,'models','nfl-accuracy.json'),JSON.stringify(nflModelAccuracy(nfl,modelPicks.filter(row=>row.sport==='nfl'))));
  await writeFile(join(dataDir,'models','market-compare.json'),JSON.stringify({updated:new Date().toISOString(),
    nba:nbaCalibration?.market??null,nfl:nfl?nflMarketRecord(nfl):null}));
}
if(trackerIndex)await writeFile(join(dataDir,'tracker','christmas-ladder.json'),JSON.stringify(ladderTracker(modelPicks)));
if(trackerIndex)await writeFile(join(dataDir,'tracker','going-ladders-winners.json'),JSON.stringify({
  updated:new Date().toISOString(),bins:goingWinnerEvidence(modelPicks,Date.now())
}));
await publishChristmasAlternates(dataDir,optionalArchive);
for(const file of dataFiles){
  const year=file.match(/^nfl-(\d{4})\.json$/)?.[1];
  if(!year)continue;
  const archive=await readArchive(file);
  await writeFile(join(dataDir,'nfl-parlay-'+year+'.json'),JSON.stringify(compactNflParlays(archive)));
}
for(const file of dataFiles){
  const year=file.match(/^nba-(\d{4})\.json$/)?.[1], shotFile='nba-shots-'+year+'.json';
  if(!year||!dataFiles.has(shotFile))continue;
  const [archive,shots]=await Promise.all([readArchive(file),readArchive(shotFile)]);
  await writeFile(join(dataDir,'nba-parlay-'+year+'.json'),JSON.stringify(pack(compactNbaParlays(archive,shots))));
}
// The Jackpot's share of two larger files: this season's games, and every box score of two seasons, packed.
const smaller=async(from,to,make)=>{const x=await readFile(join(dataDir,from),'utf8').then(JSON.parse).catch(()=>null);if(x)await writeFile(join(dataDir,to),JSON.stringify(make(x)));};
await Promise.all([smaller('nba-trends-games.json','nba-season-games.json',list=>{const last=Math.max(...list.map(g=>g[1]));return list.filter(g=>g[1]===last);}),
  smaller('models/nba-situations.json','models/nba-situations-packed.json',x=>pack(x,['players']))]);
// Content versions for the season archives, written into each page (see dataURL in site/ui.mjs). Boards and forecasts that
// open pages poll for updates are left out.
const archives={};
for(const file of (await readdir(dataDir).catch(()=>[])).filter(f=>f.endsWith('.json'))
  .concat(['models/nba-opportunity.json','models/nba-situations.json','models/nba-situations-packed.json','models/nfl-opportunity.json'])){
  if(/^(best-bets|safe-legs|book-lag|nfl-book-lag|alert-record|ev-record|alert-checks|price-finder|best-estimate|evidence|nfl-teasers|nfl-prop-pattern|nfl-trends|fbs-trends|nba-trends)/.test(file)&&!file.endsWith('-games.json'))continue;
  const bytes=await readFile(join(dataDir,file)).catch(()=>null);
  if(bytes?.length>50000)archives[file]=createHash('sha256').update(bytes).digest('hex').slice(0,16);
}
// Version every script and stylesheet by a hash of the site code. GitHub Pages lets browsers cache files for ten
// minutes; without this a visitor right after a deploy can mix old and new modules. Every import of a module gets the
// same versioned name, so each module still loads once. Data-only deploys keep the same version (and the cache).
const code=(await readdir(site)).filter(f=>/\.(mjs|css)$/.test(f)).sort();
const hash=createHash('sha1');for(const f of code)hash.update(f).update(await readFile(join(site,f)));
const v=hash.digest('hex').slice(0,10);
for(const f of code.filter(f=>f.endsWith('.mjs'))){
  const p=join(dist,f),src=await readFile(p,'utf8');
  await writeFile(p,src.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\/[\w.-]+\.mjs)\2/g,(_,kw,q,spec)=>`${kw}${q}${spec}?v=${v}${q}`));
}
// Static imports of each module, so every page can preload its whole module tree in one round trip. app.mjs loads each
// section's code on demand; without these hints the browser would discover it only after app.mjs runs.
const deps={};
for(const f of code.filter(f=>f.endsWith('.mjs')))deps[f]=[...(await readFile(join(site,f),'utf8')).matchAll(/\bfrom\s*['"]\.\/([\w.-]+\.mjs)['"]/g)].map(m=>m[1]);
const tree=(...roots)=>{const seen=new Set(),walk=f=>{if(seen.has(f)||!deps[f])return;seen.add(f);deps[f].forEach(walk);};roots.forEach(walk);return [...seen];};
const core=tree('app.mjs');
const sectionCode=r=>r.id==='christmas-ladder'?['christmas-ladder.mjs']:r.id==='going-ladders'?['going-ladders.mjs']:r.id==='nfl-trends'||r.id==='fbs-trends'?['nfl-trends.mjs']:['best-bets','nfl-teasers','nfl-prop-pattern','payout-builder'].includes(r.id)?['evidence-boards.mjs']:r.id==='nfl-weather'||r.id==='nfl-weather-research'?['nfl-weather-page.mjs']:r.id==='nfl-milestones'?['nfl-milestones-page.mjs']:r.id==='nba-book-lag'||r.id==='nfl-book-lag'?['book-lag-page.mjs']:r.id==='plus-ev'?['plus-ev-page.mjs']:r.id==='calculators'?['calculators.mjs']:r.id==='nba-price-finder'||r.id==='nfl-price-finder'?['price-finder-page.mjs']:r.id==='nba-trends'?['nba-trends.mjs']:r.id==='market-watch'?['market-watch.mjs']:r.id==='tracker'?['tracker.mjs']:r.id==='nba-parlay-tracker'?['nba-parlay-tracker.mjs']:r.id==='nfl-parlay-tracker'?['nfl-parlay-tracker.mjs']:/-models$/.test(r.id)?['models.mjs']:
  isCollege(r.sport)?['college.mjs']:{nfl:['nfl.mjs'],nba:['nba.mjs'],nhl:['nhl.mjs'],mlb:['yard.mjs','yard-engine.mjs','yard-more.mjs'],ufc:['fights.mjs']}[r.sport]||[];
const pageFiles=Object.fromEntries([...(await readFile(join(site,'page-code.mjs'),'utf8')).matchAll(/'([\w-]+)':\(\)=>import\('\.\/([\w.-]+)'\)/g)].map(m=>[m[1],m[2]]));
const preload=r=>tree(...core,...sectionCode(r),...(pageFiles[r.id]?[pageFiles[r.id]]:[])).filter(f=>f!=='app.mjs').map(f=>`<link rel="modulepreload" href="${f}?v=${v}">`).join('\n');
// Pages whose data is large start those downloads right away (site/early.mjs). A season file is named with the newest season.
const earlyFiles={'nba-parlays':['nba-parlay-','market-watch/ladder-fanatics-nba.json','tracker/nba-stat-leans.json'],'nba-sgp':['nba-parlay-'],
  'nba-jackpot':['nba-parlay-','market-watch/ladder-fanatics-nba.json','tracker/nba-stat-leans.json','models/nba-opportunity.json','nba-season-games.json','models/nba-situations-packed.json']};
const early=r=>{
  const files=(earlyFiles[r.id]||[]).map(f=>f.endsWith('.json')?f:Object.keys(archives).filter(x=>x.startsWith(f)&&/^\d{4}\.json$/.test(x.slice(f.length))).sort().at(-1)).filter(Boolean)
    .map(f=>f+(archives[f]?'?v='+archives[f]:''));
  return files.length?`<script type="application/json" id="early-files">${JSON.stringify(files)}</script>\n<script type="module" async src="early.mjs?v=${v}"></script>\n`:'';
};
const describe=r=>{
  if(r.id==='home')return 'Compare odds, research player props and track results across pro and college sports with GOING.';
  if(r.id==='christmas-ladder')return 'Roll $40 toward your Christmas payout target with ranked singles, NBA alternate parlays, and a rollover log.';
  if(r.id==='nba-trends')return 'GOING UP: NBA situational trends from every game since 2022-23 with closing lines, graded every night, plus a Trend Builder.';
  if(r.id==='nba-prop-leans')return 'GOING UP Prop Leans: which NBA players should land above or below their usual numbers tonight, stat by stat, with the reason, alternate lines and bet slip buttons.';
  if(r.id==='nba-live')return 'GOING UP Live: NBA scores, player stats against their pregame lines and live book prices next to Kalshi, updated every minute during games.';
  if(r.id==='nba-injury-news')return 'GOING UP Injury News: every NBA injury update, newest first, and the recent absences in the next games.';
  if(r.id==='nfl-injury-news')return 'GOING LONG Injury News: every NFL injury update, newest first.';
  if(r.id==='tonight')return 'GOING Tonight: your bets, picks still open, injury news and every NBA and NFL game today.';
  if(r.id==='nba-book-lag')return 'GOING UP Book Lag: NBA props where DraftKings or Fanatics trail Kalshi\'s fair price, with a forward-tested record.';
  if(r.id==='nfl-book-lag')return 'GOING LONG Book Lag: NFL props where DraftKings or Fanatics trail Kalshi\'s price, with a record replayed after every game.';
  if(r.id==='plus-ev')return 'GOING +EV Bets: NBA, NFL and college football prices at Fanatics and DraftKings above the fair chance at Kalshi, Novig and Pinnacle, checked around the clock.';
  if(r.id==='calculators')return 'GOING Bet Calculators: what a profit boost, bonus bet, hedge or NFL half point is worth, plus fair odds and parlay math.';
  if(r.id==='nba-price-finder'||r.id==='nfl-price-finder')return (r.sport==='nba'?'GOING UP':'GOING LONG')+' Price Finder: '+r.sport.toUpperCase()+' props DraftKings or Fanatics pay more for than the other books\' fair chance.';
  if(r.id==='updates')return 'GOING site updates: what changed or was added on GOING, newest first.';
  if(r.id==='nfl-milestones')return 'GOING LONG Incentives & Milestones: what NFL players still need for contract bonuses, records and round numbers, with this week’s chance and matching bets.';
  if(r.id==='nfl-weather')return 'GOING LONG Weather Plays: each game’s lines and kickoff forecast, the weather total play, player prop leans and fantasy calls, with a forward record.';
  if(r.id==='nfl-weather-research')return 'GOING LONG Weather Research: what rain, wind, snow, cold and domes do to NFL scoring, fantasy points and totals, checked on GOING’s data.';
  if(r.id==='best-bets')return 'GOING Best Bets by Evidence: the plays GOING can back with a record, across sports, best evidence first.';
  if(r.id==='payout-builder')return 'GOING Payout Builder: the parlay most likely to hit at the odds you want, built only from live book prices checked against Kalshi and the player’s season data.';
  if(r.id==='nfl-teasers')return 'GOING LONG Teaser Finder: NFL 6-point teaser legs with how often each spot has covered since 2010.';
  if(r.id==='nfl-prop-pattern')return 'GOING LONG Prop Pattern: NFL rush-attempt Unders and passing-yard Overs, priced against GOING\u2019s calibrated chances.';
  if(r.id==='fbs-ensemble')return 'GOING FBS: ensemble forecasts for every college football game (Elo, power ratings, offense and defense), with kickoff weather.';
  if(r.id==='fbs-trends')return 'GOING FBS: college football situational trends mined from every FBS game since 2022 with closing lines, graded every week, plus a Trend Builder.';
  if(r.id==='nfl-trends')return 'GOING LONG: NFL situational trends mined from every game since 1999, graded every week, plus a Trend Builder.';
  if(r.id==='going-ladders')return 'Create a custom ladder, protect cash and track settled wagers against your cash target.';
  const sec=sections[r.sport];
  return sec?`${sec.name}: ${r.title} for ${sec.league==='CBB'||sec.league==='CWB'||sec.league==='FBS'?sec.sport.toLowerCase():sec.league} research, refreshed through the day.`:
    'GOING: models and matchup dashboards for the NBA, NFL, NHL, MLB, UFC and college basketball and football.';
};
const shell=(await readFile(join(site,'index.html'),'utf8')).replace('src="app.mjs"',`src="app.mjs?v=${v}"`).replace('href="style.css"',`href="style.css?v=${v}"`).replace('href="edition.css"',`href="edition.css?v=${v}"`);
// Content policy: only GOING's own scripts run, plus the one inline theme script, allowed by its hash. Pages cannot send
// headers, so it is a meta tag. Data and images still come from the public feeds each page names.
const inline=[...shell.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'");
const policy=`<meta http-equiv="Content-Security-Policy" content="script-src 'self' ${inline.join(' ')}; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' mailto:">`;
// Give new artwork a new URL so link previews can refresh while old image links keep working.
const cardImage=origin&&origin+base+'brand/going-playbook-v2.jpg';
const cardAlt='Going. Going. Gone. Compare odds. Track results. Basketball, football, baseball and hockey.';
const page=r=>{
  const sec=sections[r.sport];
  const title=r.id==='home'?'GOING':(sec?sec.name:'GOING')+' · '+r.title;
  const url=origin?origin+base+r.path.split('#')[0]:'';
  const meta=[['og:type','website'],['og:site_name','GOING'],['og:title',title],['og:description',describe(r)],url&&['og:url',url],
    cardImage&&['og:image',cardImage],cardImage&&['og:image:width','1200'],cardImage&&['og:image:height','630'],
    cardImage&&['og:image:type','image/jpeg'],cardImage&&['og:image:alt',cardAlt],
    ['twitter:card','summary_large_image'],['twitter:title',title],['twitter:description',describe(r)],
    cardImage&&['twitter:image',cardImage],cardImage&&['twitter:image:alt',cardAlt]].filter(Boolean)
    .map(([k,x])=>`<meta ${k.startsWith('og:')?'property':'name'}="${k}" content="${esc(x)}">`).join('\n');
  return shell.replace('<meta charset="utf-8">','<meta charset="utf-8">\n'+policy).replace('<base href="/">',`<base href="${esc(base)}">`).replace(/<meta name="description" content="[^"]*">/,`<meta name="description" content="${esc(describe(r))}">`)
    .replace('</head>',meta+'\n<script type="application/json" id="archive-versions">'+JSON.stringify(archives)+'</script>\n'+early(r)+preload(r)+'\n</head>').replace('data-sport="going"',`data-sport="${r.sport}"`).replace('<title>GOING</title>',`<title>${esc(title)}</title>`);
};
const written=new Set();
for(const r of routes){
  const file=r.path.split('#')[0].replace(/(^|\/)$/,'$1index.html');
  if(written.has(file))continue;
  written.add(file);
  await mkdir(dirname(join(dist,file)),{recursive:true});
  await writeFile(join(dist,file),page(r));
}
// Retired and merged pages forward to their new address, keeping any filters in the link.
for(const [from,to] of Object.entries(moved)){
  if(written.has(from))throw new Error('Moved page is still a live page: '+from);
  const url=esc(base+to),script=JSON.stringify(base+to).replace(/</g,'\\u003c');
  await mkdir(dirname(join(dist,from)),{recursive:true});
  await writeFile(join(dist,from),`<!doctype html><html lang="en"><meta charset="utf-8"><title>Moved · GOING</title><link rel="canonical" href="${url}"><meta http-equiv="refresh" content="1;url=${url}">`+
    `<script>{const [path,hash]=${script}.split('#');location.replace(path+location.search+(location.hash||(hash?'#'+hash:'')))}</script><p>This page moved to <a href="${url}">its new address</a>.</p></html>`);
}
await writeFile(join(dist,'404.html'),page(routes[0]));
await writeFile(join(dist,'.nojekyll'),'');
// Offline support: stamp the worker with this build's version and the files every page needs.
const offline=['./',`app.mjs?v=${v}`,`style.css?v=${v}`,`edition.css?v=${v}`,...core.filter(f=>f!=='app.mjs').map(f=>`${f}?v=${v}`),
  'fonts/archivo-latin-wght-normal.woff2','fonts/barlow-condensed-latin-800-italic.woff2','brand/going-wordmark.svg'];
const worker=await readFile(join(site,'sw.js'),'utf8');
await writeFile(join(dist,'sw.js'),worker.replace("'__VERSION__'",JSON.stringify(v)).replace('__CORE__',JSON.stringify(offline)));
console.log(`Built ${written.size} pages into dist/ with base ${base}, code version ${v}`);
