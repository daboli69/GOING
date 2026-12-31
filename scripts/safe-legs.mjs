// Legs for Build My Parlay on the homepage (site/home-parlay.mjs). Writes site/data/safe-legs.json on every deploy: for each NBA, NFL and
// college football game, a short list of likely bets at Fanatics and DraftKings with the fair chance at the sharp markets. Never the whole
// board. The NBA and NFL boards are the ones the deploy has read already; college is one request. Not used by any alert.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {dec,imp,injuryLevels,normName} from '../site/quote-core.mjs';
import {more} from '../site/book-lag-names.mjs';
import {RULES,fairOver,sharpBooks} from './plus-ev.mjs';
import {alertsPerHour,collegePerHour,gameLine,keyMissing,livePerHour,needUntil,propOffers,proplineReader,readBoard,teamOf} from './propline.mjs';
import {stats} from './propline-quotes.mjs';

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url));
const mine={fanatics:'Fanatics',draftkings:'DraftKings'}, sports=['nba','nfl','fbs'], games=['h2h','spreads','totals'];
// In every range of chance: the two props and the one game line that give up least to the book. Only bet types GOING has tested (no steals,
// quarters, halves or team totals), a chance from Kalshi or from two sharp markets, no whole-number lines, which can push, and nobody with
// an injury tag.
export const LEGS={chance:[.45,.6,.7,.8,.88,.965],props:2,lines:1,maxCost:.12,rows:450,maxAgeMin:15,leadMin:15};
const typesOf=sport=>({...stats[sport],...Object.fromEntries(games.map(k=>[k,more[sport][k]]))});
export function safeLegs(sport,events,{now=Date.now(),injuries,rules=RULES,legs=LEGS}={}){
  const names=typesOf(sport), hurt=injuryLevels(injuries,name=>teamOf(sport,name)), lines=new Map(), groups=new Map();
  for(const o of propOffers(sport,events,now,{lines:true})){
    const start=Date.parse(o.game.iso)-now;
    if(!names[o.market]||now-Date.parse(o.checked)>legs.maxAgeMin*60000||start<legs.leadMin*60000||start>rules.days*864e5||sharpBooks.includes(o.book)&&o.kind==='milestone')continue;
    const key=[o.game.id,o.market,normName(o.player),o.line].join('|'), line=lines.get(key)??lines.set(key,{Over:{},Under:{}}).get(key), old=line[o.side][o.book];
    if(!old||mine[o.book]&&dec(o.american)>dec(old.american))line[o.side][o.book]=o;
  }
  for(const line of lines.values()){
    const fair=sharpBooks.flatMap(b=>{const p=line.Over[b]&&line.Under[b]?fairOver(b,line.Over[b].american,line.Under[b].american,rules):null;return p==null?[]:[[b,p]];}), all=fair.map(f=>f[1]);
    if(!fair.length||fair.length<2&&fair[0][0]!=='kalshi'||Math.max(...all)-Math.min(...all)>rules.maxApart)continue;
    for(const side of ['Over','Under']){
      const by=all.map(p=>side==='Over'?p:1-p), chance=by.reduce((s,p)=>s+p,0)/by.length, band=legs.chance.findLastIndex(x=>chance>=x);
      if(band<0||band===legs.chance.length-1)continue;
      for(const b of Object.keys(mine)){
        const o=line[side][b];if(!o)continue;
        const game=gameLine(o.market), need=imp(o.american), ev=chance*dec(o.american)-1;
        if(o.line%1===0&&o.market!=='h2h'||ev<-legs.maxCost||by.some(p=>Math.abs(p-need)>rules.maxGap)||!game&&hurt(o.player,[o.game.a,o.game.h]))continue;
        const row={player:o.player,...(o.team?{team:o.team}:{}),stat:names[o.market],side,line:o.line,...(o.milestone!=null?{milestone:o.milestone}:{}),game:o.game.a+'@'+o.game.h,tip:o.game.iso,
          book:mine[b],american:o.american,fair:+chance.toFixed(4),markets:by.length,...(game?{main:true}:{})}, key=[o.game.id,b,band,game].join('|');
        (groups.get(key)??groups.set(key,[]).get(key)).push({row,rank:ev-(by.length>1?0:.01)});
      }
    }
  }
  const out=[];
  for(const list of groups.values()){
    const seen=new Set(), most=list[0].row.main?legs.lines:legs.props;
    for(const {row} of list.sort((a,b)=>b.rank-a.rank)){if(seen.size>=most)break;const who=normName(row.player);if(!seen.has(who)){seen.add(who);out.push(row);}}
  }
  return out.sort((a,b)=>a.tip.localeCompare(b.tip)).slice(0,legs.rows);
}
// The one college request comes out of college's own share of the day (scripts/college-ev.mjs), so it only stops when what is left is needed for
// the alerts and NBA Live.
export const collegeReserve=(now,reset)=>needUntil(now,reset,h=>alertsPerHour(h)-collegePerHour(h)+livePerHour(h))+20;
async function main(){
  const key=process.env.PROPLINE_API_KEY, now=Date.now(), at=new Date(now).toISOString(), out={updated:at};
  if(!key){console.log('Parlay legs: '+keyMissing+'.');return;}
  const read=proplineReader(key,{reserve:100,behind:true,timeout:60000}), college=proplineReader(key,{reserve:collegeReserve,timeout:60000}), books=[...Object.keys(mine),...sharpBooks];
  const before=await fetch('https://goingplaybook.com/data/safe-legs.json',{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null);
  await Promise.all(sports.map(async sport=>{
    try{
      // Novig is left out for the NBA and NFL, because the board this deploy has already read does not have it.
      const events=await readBoard(sport==='fbs'?college:read,sport,Object.keys(typesOf(sport)),sport==='fbs'?books:books.filter(b=>b!=='novig'));
      const injuries=sport==='fbs'?{}:JSON.parse(await readFile(join(data,'live','injuries-'+sport+'.json'),'utf8'));
      if(sport!=='fbs'&&!Object.keys(injuries).length)throw new Error('the injury report is empty');
      out[sport]={updated:at,legs:safeLegs(sport,events,{now,injuries})};
    }catch(e){console.log('::warning::Parlay legs, '+sport+': '+e.message);if(before?.[sport])out[sport]=before[sport];}   // the page leaves old ones out by itself
  }));
  await writeFile(join(data,'safe-legs.json'),JSON.stringify(out));
  console.log('Parlay legs: '+sports.map(s=>(out[s]?.legs.length??0)+' '+s.toUpperCase()).join(', ')+'.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
