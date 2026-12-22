// Builds the Fanatics Jackpot track record from the graded leg trackers. The trackers are too large to
// load in the browser, so this writes a small summary next to them.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readLegTracker} from './leg-tracker-storage.mjs';
import {trackerFiles} from '../site/tracker-layout.mjs';
import {nbaJackpotRecord,nbaPoolRecord,nflJackpotRecord} from '../site/jackpot-record.mjs';
import {researchLab} from '../site/lab-core.mjs';
import {nbaLegChance} from '../site/nba-parlay-engine.mjs';
import {implied} from '../site/math.mjs';
import {playersRecord} from '../site/jackpot-players-record.mjs';
import {readdir} from 'node:fs/promises';

const dir=process.env.TRACKER_DIR||fileURLToPath(new URL('../site/data/tracker/',import.meta.url));
const read=name=>readFile(join(dir,name),'utf8').then(JSON.parse).catch(()=>null);
// The jackpot's previous estimate: the season hit rate pulled toward 50%, or toward the price for plus-money milestones.
const previousNba=leg=>{
  const plus=leg.milestone!=null&&Number(leg.price)>0;
  return Math.min(.999,Math.max(.001,nbaLegChance(leg,plus?implied(leg.price):.5)));
};

const output={updated:new Date().toISOString()};
try{
  const {store}=await readLegTracker(dir);
  const legs=[...store.values()];
  output.nba=nbaJackpotRecord(legs,{modelChance:previousNba});
  output.nbaPool=nbaPoolRecord(legs,{modelChance:leg=>Math.min(.999,Math.max(.001,nbaLegChance(leg)))});
  // GOING's modeled odds against the book's, from the daily archive of pregame projections.
  try{
    const files=(await readdir(dir)).filter(f=>/^nba-opportunity-\d{4}-\d{2}-\d{2}\.json$/.test(f));
    const states=new Map();
    for(const f of files){const st=await read(f);if(st?.players)states.set(f.slice(16,26),st);}
    output.nbaPlayers=playersRecord(legs,states);
    console.log(`Jackpot players record: ${states.size} archived projection days.`);
  }catch(error){console.warn('Jackpot players record skipped:',error.message);}
  // GOING UP Research Log: calibration, correlations and forward tests, from the same graded legs.
  try{
    const lab=researchLab(legs);
    await writeFile(join(dir,'lab.json'),JSON.stringify(lab));
    console.log(`Research Log: ${lab.sample.legs} graded legs, ${lab.sample.ladders} ladders, forward pair test ${lab.pairs.forward.n} combinations.`);
  }catch(error){console.warn('Research Log skipped:',error.message);}
}catch(error){console.warn('NBA jackpot record skipped:',error.message);}
try{
  const index=await read('nfl-parlay-legs-index.json'), boardIndex=await read('td-board-index.json');
  const legs=(await Promise.all((trackerFiles(index,'nfl-parlay-legs')||[]).map(f=>read(f.file)))).flat().filter(Boolean);
  const boards=(await Promise.all((boardIndex?.months||[]).map(m=>read(`td-board-${m}.json`)))).flat().filter(Boolean);
  const fanatics=(await Promise.all((index?.months||[]).map(m=>read(`fanatics-nfl-td-${m}.json`)))).flat().filter(Boolean);
  output.nfl=nflJackpotRecord(legs,boards,{fanatics});
}catch(error){console.warn('NFL jackpot record skipped:',error.message);}
// The NBA Jackpot forward test (scripts/nba-jackpot-freeze.mjs runs first in the deploy).
output.nbaForward=await read('jackpot-forward.json').catch(()=>null);
await writeFile(join(dir,'jackpot-record.json'),JSON.stringify(output));
for(const sport of ['nba','nfl'])if(output[sport]){
  const {record,previous,calibration}=output[sport];
  console.log(`${sport.toUpperCase()} jackpot: ${record.won}/${record.slates} replayed tickets hit (${previous.won}/${previous.slates} with the previous estimate); `+
    `${calibration.n} graded legs, market log loss ${calibration.market.logLoss.toFixed(4)} vs model ${calibration.model.logLoss.toFixed(4)}.`);
}
