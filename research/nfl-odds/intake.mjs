// Check a sample of a provider's historical odds BEFORE paying for more.
//   node research/nfl-odds/intake.mjs SNAPSHOTS.jsonl      (one JSON snapshot per line; shape in lag-core.mjs)
import {readFileSync} from 'node:fs';
import {intakeReport} from './lag-core.mjs';
const rows=readFileSync(process.argv[2],'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l);}catch{return null;}}).filter(Boolean);
console.log(JSON.stringify(intakeReport(rows),null,2));
