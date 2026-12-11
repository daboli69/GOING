// Archive the closing moneyline for every completed NBA game the six-model feed forecast, so the
// model page can compare its record with the betting favorite. Persisted on the tracker branch.
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {nbaGradedGames} from '../site/nba-calibration.mjs';

const root=new URL('../site/data/',import.meta.url),name='tracker/nba-closing-lines.json';
const read=file=>readFile(new URL(file,root),'utf8').then(JSON.parse).catch(()=>null);
const [feed,prior]=await Promise.all([read('models/nba.json'),read(name)]);
if(!feed)process.exit(0);
const games=nbaGradedGames(feed,prior);
const missing=games.filter(g=>g.hml==null&&(g.tries||0)<3).slice(-80);
const url=id=>`https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/${id}/competitions/${id}/odds`;
let next=0;
await Promise.all(Array.from({length:4},async()=>{
  while(next<missing.length){
    const g=missing[next++];
    try{
      const r=await fetch(url(g.gid),{signal:AbortSignal.timeout(15000)});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const o=((await r.json()).items||[]).find(x=>!/live/i.test(x.provider?.name||''));
      const hml=o?.homeTeamOdds?.close?.moneyLine?.american??o?.homeTeamOdds?.moneyLine;
      const aml=o?.awayTeamOdds?.close?.moneyLine?.american??o?.awayTeamOdds?.moneyLine;
      if(hml!=null&&aml!=null)Object.assign(g,{hml:String(hml),aml:String(aml),book:o.provider?.name??null});
      else g.tries=(g.tries||0)+1;
    }catch{g.tries=(g.tries||0)+1;}
  }
}));
await mkdir(new URL('tracker/',root),{recursive:true});
const tmp=new URL(name+'.tmp',root);
await writeFile(tmp,JSON.stringify({updated:new Date().toISOString(),games}));
await rename(tmp,new URL(name,root));
console.log('NBA closing lines: '+games.filter(g=>g.hml!=null).length+' of '+games.length+' graded games priced.');
