// GOING GOAL v2 Track Record: grades the forward tests in site/goal-forward.mjs from the pick tracker.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {goalRecord} from '../site/goal-forward.mjs';

const dir=process.env.TRACKER_DIR||fileURLToPath(new URL('../site/data/tracker/',import.meta.url));
const files=(await readdir(dir).catch(()=>[])).filter(f=>/^picks-\d{4}-\d\d\.json$/.test(f));
const picks=(await Promise.all(files.map(f=>readFile(join(dir,f),'utf8').then(JSON.parse).catch(()=>[])))).flat();
const record={updated:new Date().toISOString(),...goalRecord(picks)};
await writeFile(join(dir,'goal-record.json'),JSON.stringify(record));
const {legs,tests,before}=record;
console.log(`GOING GOAL record: ${legs.n} graded priced legs since ${record.start} (${before.n} before); betting test ${tests.betting.status}, closing-line test ${tests.clv.status}.`);
