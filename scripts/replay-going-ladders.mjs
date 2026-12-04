import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {dateAdd} from '../site/ui.mjs';
import {newLadder,wagerDay,weekendPreset} from '../site/going-ladders-core.mjs';
import {collectGoingOffers,gradeGoingWager,sports} from '../site/going-ladders-data.mjs';
import {planLadder} from '../site/going-ladders-plan.mjs';
import {goingWinnerEvidence} from '../site/going-ladders-evidence.mjs';

const [dir,asOf,finalsPath,propsPath]=process.argv.slice(2);
const now=Date.parse(asOf);
if(!dir||!Number.isFinite(now)){
  console.error('Usage: node scripts/replay-going-ladders.mjs ARCHIVE_DATA_DIR AS_OF_ISO [OFFICIAL_FINALS_JSON_GZ] [REBUILT_PROP_JSON]');
  process.exit(1);
}
const read=path=>readFile(join(dir,path+'.json'),'utf8').then(JSON.parse).catch(error=>{
  if(error.code==='ENOENT')return null;
  throw error;
});
const date=wagerDay(now);
const manifest=await read('live/manifest');
const propFeed=propsPath?JSON.parse(await readFile(propsPath,'utf8')):
  await read('tracker/going-ladders-props')??await read('tracker/christmas-ladder-alternates');
const tracker=await read('tracker/index');
const picks=(await Promise.all((tracker?.months??[]).map(m=>read('tracker/picks-'+m)))).flatMap(rows=>rows??[]);
const inputs=Object.fromEntries(await Promise.all(Object.keys(sports).filter(s=>s!=='ufc').map(async sport=>{
  const models=['nba','nfl'].includes(sport)?'models/'+sport:['cbb','cwb','fbs'].includes(sport)?'college/'+sport:sport==='mlb'?'yard/board':null;
  return [sport,{market:await read('market-watch/'+sport),models:models?await read(models):null}];
})));
const slates=await Promise.all([0,1,2,3].flatMap(n=>['nba','nhl'].map(async sport=>{
  const day=dateAdd(date,n);
  return {sport,day,games:await read('live/slate-'+sport+'-'+day)};
})));
const data={inputs,slates,manifest,propFeed:propFeed&&{...propFeed,updated:propFeed.updated??manifest?.updated},
  fanatics:await read('market-watch/ladder-fanatics-nba'),gameLines:await read('live/ladder-game-lines'),
  fights:await read('fights/board'),yardPrices:await read('yard/odds'),winners:{updated:asOf,bins:goingWinnerEvidence(picks,now)}};
const {offers,coverage}=collectGoingOffers(data,now);
const finals=finalsPath?JSON.parse(gunzipSync(await readFile(finalsPath))).raw:{};
const report={asOf,coverage,counts:{},scenarios:{}};
for(const {sport,book,kind} of offers){
  const type=[sport,book,kind].join(' · ');
  report.counts[type]=(report.counts[type]??0)+1;
}
for(const [name,changes] of Object.entries({
  weekend:{from:now,goal:100000},
  protectPrincipal:{from:now,goal:10000,frequency:'sequential',protectMode:'recover'},
  partial:{from:now,goal:4000,frequency:'sequential',stakeMode:'percent',stakeValue:75,protectMode:'profit-percent',protectValue:25},
  nextDay:{from:now,goal:4000,frequency:'daily'}
})){
  // Evaluate up to three Eastern dates starting at the stored cutoff. The preset itself is unchanged.
  const rules={...weekendPreset(now),until:now+72*3600000,...changes};
  const plan=planLadder(newLadder(rules,now),offers,now);
  const selected=plan.best?.chance?plan.best:null, offer=selected?.offer;
  const saved=offer&&finals[offer.sport+'|'+offer.id];
  const actual=saved?await gradeGoingWager({offer},Date.parse(saved.observedAt),async()=>JSON.parse(saved.text)):null;
  report.scenarios[name]={status:plan.status,eligible:plan.menu.length,bestChance:plan.bestChance,wait:plan.wait,
    wager:offer?{key:offer.key,label:offer.label,price:offer.price,stake:selected.stake,expectedWin:offer.probability,
      projectedCompletion:selected.chance,protectedOnWin:selected.win.saved,cashAfterLoss:selected.loss.available+selected.loss.protected,
      observedGrade:actual?.result??null,gradeSource:actual?.source??null}:null};
}
console.log(JSON.stringify(report,null,2));
