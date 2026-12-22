// GOING GOAL v2 Track Record: grades the forward tests in site/goal-forward.mjs from the pick tracker.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {goalRecord,promoRecord,ensembleRecord} from '../site/goal-forward.mjs';
import {nhlTag,seasonFor} from '../site/season.mjs';
import {dateKey} from '../site/ui.mjs';

const dir=process.env.TRACKER_DIR||fileURLToPath(new URL('../site/data/tracker/',import.meta.url));
const files=(await readdir(dir).catch(()=>[])).filter(f=>/^picks-\d{4}-\d\d\.json$/.test(f));
const picks=(await Promise.all(files.map(f=>readFile(join(dir,f),'utf8').then(JSON.parse).catch(()=>[])))).flat();
const promos=await readFile(join(dir,'goal-promos.json'),'utf8').then(JSON.parse).catch(()=>null);
const season=nhlTag(seasonFor('nhl',dateKey()));
const archive=await readFile(fileURLToPath(new URL(`../site/data/nhl-${season}.json`,import.meta.url)),'utf8').then(JSON.parse).catch(()=>null);
const ensembleLog=await readFile(join(dir,'nhl-ensemble.json'),'utf8').then(JSON.parse).catch(()=>null);
const record={updated:new Date().toISOString(),...goalRecord(picks),promos:promoRecord(promos,archive),ensemble:ensembleRecord(ensembleLog,archive)};
await writeFile(join(dir,'goal-record.json'),JSON.stringify(record));
const {legs,tests,before}=record;
const pr=record.promos,en=record.ensemble;
console.log(`GOING GOAL ensemble: ${en.games.n} graded games; betting test ${en.tests.betting.status}.`);
console.log(`GOING GOAL promos: Icebreaker ${pr.ice.days} days (${pr.ice.status}), Hat Trick ${pr.hat.n} skater-games (${pr.hat.status}), Crease ${pr.crease.days} days (${pr.crease.status}).`);
console.log(`GOING GOAL record: ${legs.n} graded priced legs since ${record.start} (${before.n} before); betting test ${tests.betting.status}, closing-line test ${tests.clv.status}.`);
