// FBS v2 trends test data: the FBS Trends engine (unchanged) run on every week since 2016 with closing lines from
// lines.json. Each week's trends are mined from earlier games only, then graded. Writes data/trend_picks.csv.
//   node research/fbs-v2/trends.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import {compactFbs} from '../../scripts/fbs-trends.mjs';
import {buildIndex,gameTrends} from '../../site/nfl-trends-core.mjs';

const [LO,HI]=process.argv.length>3?[+process.argv[2],+process.argv[3]]:[2016,2026];
const FILE=new URL(`./data/trend_picks_${LO}_${HI}.csv`,import.meta.url);
const lines=JSON.parse(readFileSync(new URL('./data/lines.json',import.meta.url)));
const history=lines.filter(g=>g.as!=null&&g.date).map(g=>({...g,spread:g.closeSpread??null,total:g.closeTotal??null,
  aml:g.aml||null,hml:g.hml||null}));
const compact=compactFbs(history);
const index=buildIndex(compact);
const games=index.games.map((g,gi)=>({...g,gi}));
const weeks=new Map();
for(const g of games){
  if(g.season<LO||g.season>HI||g.spread==null||g.as==null)continue;
  const k=g.season+':'+g.type+':'+g.week;if(!weeks.has(k))weeks.set(k,[]);weeks.get(k).push(g);
}
const rows=['season,week,type,date,game,rank,market,bet,side,w,l,n,expected,z,score,result,spread,total,home'];
let done=0;
for(const [key,list] of weeks){
  for(const g of gameTrends(index,list))g.trends.forEach((t,i)=>rows.push([g.season,g.week,g.type,g.date,g.id,i,t.market,
    JSON.stringify(t.bet),t.side,t.w,t.l,t.n,t.expected??'',t.z,t.score,t.result??'',g.spread??'',g.total??'',g.home].join(',')));
  if(++done%20===0){console.log(done,'of',weeks.size,'weeks',key);writeFileSync(FILE,rows.join('\n'));}
}
writeFileSync(FILE,rows.join('\n'));
console.log('trend picks:',rows.length-1,'from',weeks.size,'weeks');
