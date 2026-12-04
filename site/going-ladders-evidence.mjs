import {ladderSports} from './christmas-ladder-core.mjs';

export const sportPriority=sport=>sport==='nba'?0:sport==='nfl'?1:2;
const winnerBand=p=>p>=.8?'80+':p>=.7?'70–79':'60–69';
const winnerKey=(sport,version,p)=>[sport,version??'',winnerBand(p)].join('|');
const probability=p=>Number.isFinite(p)&&p>=0&&p<=1;

function wilsonLower(wins,n){
  const z=1.96, p=wins/n, variance=(p*(1-p)+z*z/(4*n))/n;
  return (p+z*z/(2*n)-z*Math.sqrt(variance))/(1+z*z/n);
}

// Score the saved side and probability once per game and model version.
export function goingWinnerEvidence(picks,now){
  const games=new Map();
  for(const row of picks){
    const tool=ladderSports[row.sport]?.tool, p=row.tools?.[tool]?.prob;
    const decision=Date.parse(row.at), tip=Date.parse(row.start), graded=Date.parse(row.graded);
    if(!tool||row.market!=='Winner'||!row.game||!row.date||!probability(p)||p<.6||
      !['won','lost'].includes(row.result)||!(decision<tip&&tip<=graded&&graded<=now&&now-tip<=120*86400000))continue;
    const key=[row.sport,row.version??'',row.game].join('|');
    if(!games.has(key)||decision>games.get(key).decision)
      games.set(key,{sport:row.sport,version:row.version,p,won:Number(row.result==='won'),date:row.date,decision});
  }
  const bins=new Map();
  for(const game of games.values()){
    const key=winnerKey(game.sport,game.version,game.p), sample=bins.get(key)??[];
    sample.push(game);
    bins.set(key,sample);
  }
  return Object.fromEntries([...bins].map(([key,rows])=>{
    const n=rows.length,wins=rows.reduce((sum,x)=>sum+x.won,0);
    const rate=wins/n, average=rows.reduce((sum,x)=>sum+x.p,0)/n;
    const dates=[...new Set(rows.map(x=>x.date))].sort();
    return [key,{n,wins,rate,average,slates:dates.length,from:dates[0],through:dates.at(-1),lower:wilsonLower(wins,n)}];
  }));
}

export function goingOfferEvidence(offer,winnerBins,books){
  const primary=sportPriority(offer.sport)<2;
  const model=offer.rawProbability, market=offer.benchmark;
  if(offer.leg&&primary){
    const test=offer.leg.ladderEvidence;
    if(!test||test.provider!==offer.leg.provider||!(test.n>=20&&test.testN>=12&&test.trainSlates>=4&&test.testSlates>=3)||
      !probability(test.brier)||!probability(test.baseline)||test.brier>test.baseline||
      !probability(test.testWins/test.testN)||test.testWins/test.testN<.6||!probability(test.probability))return null;
    if(!(model>=.6&&market>=.6&&Math.abs(model-market)<=.2))return null;
    return {label:'Held-out prop evidence',wins:test.testWins,n:test.testN,slates:test.testSlates,
      rate:Math.min(test.probability,test.testWins/test.testN),since:test.cutoff};
  }
  if(offer.kind!=='moneyline'||offer.modelProbability!==true)return null;
  const band=winnerBins?.[winnerKey(offer.sport,offer.modelVersion,model)];
  if(!band||!probability(band.rate)||!probability(band.lower)||!probability(band.average))return null;
  if(primary){
    if(!(model>=.64&&market>=.64&&Math.abs(model-market)<=.15&&band.n>=25&&band.slates>=5&&
      band.lower>=.5&&Math.abs(band.average-band.rate)<=.12))return null;
  }else{
    if(!(model>=.82&&market>=.82&&Math.abs(model-market)<=.09&&band.n>=50&&band.slates>=12&&
      band.lower>=.72&&Math.abs(band.average-band.rate)<=.08&&books>=2))return null;
  }
  return {label:primary?'Tracked winner cohort':'High agreement · two books and tracker',
    wins:band.wins,n:band.n,slates:band.slates,rate:band.rate,since:band.from};
}
