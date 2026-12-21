// Run the pre-registered lag test (PREREG.md) on a snapshot file and a results file.
//   node research/nfl-odds/run.mjs SNAPSHOTS.jsonl RESULTS.jsonl SOFT_BOOK [SHARP_BOOK ...]    (no sharp book given = consensus of the other books)
import {readFileSync} from 'node:fs';
import {paths,flags,summarize,byMarket,intakeReport,legKey} from './lag-core.mjs';
const [snapFile,resFile,soft,...sharp]=process.argv.slice(2);
const read=f=>readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l);}catch{return null;}}).filter(Boolean);
const snaps=read(snapFile), results=new Map(read(resFile).map(r=>[legKey(r)+'|'+r.side,r.result]));
const intake=intakeReport(snaps);console.log('Intake:',intake.verdict,'|',intake.observationsOrChangesOnly);
const fl=flags(paths(snaps),{soft,sharp:sharp.length?sharp:'consensus',results});
const s=summarize(fl);
const f=x=>x.mean==null?'n/a':`${(x.mean*100).toFixed(2)} pts (t ${x.t?.toFixed(1)}; ${x.n} flags in ${x.games} games)`;
console.log(`${soft}: ${s.flags} flags, ${s.takeable} takeable`);console.log('  closing value:',f(s.closingValue));console.log('  outcome edge: ',f(s.outcomeEdge));
for(const r of byMarket(fl))console.log(`  ${r.market}: closing value ${r.mean==null?'n/a':(r.mean*100).toFixed(2)+' pts'} (t ${r.t?.toFixed(1)}), adjusted p ${r.adjP.toFixed(3)}`);
