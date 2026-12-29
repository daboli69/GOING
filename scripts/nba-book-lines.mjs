// DraftKings NBA player lines from GOING's licensed odds provider (scripts/propline.mjs). DraftKings' terms forbid collecting
// its own site, so nothing here contacts it. Runs only where PROPLINE_API_KEY is set, never in the browser.
import {markets} from '../site/nba-parlay-engine.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {joinSlate,keyMissing,propOffers,proplineReader,readBoard,signed} from './propline.mjs';

export const nbaStats={player_points:'Points',player_rebounds:'Rebounds',player_assists:'Assists',player_threes:'Threes'};
const code=t=>teamCode('nba',t);
export const joinNba=(slate,events,now,options)=>joinSlate('nba',slate,events,now,{code,...options});

// Provider rows -> GOING quotes: `quotes` are the two-sided main lines, `alternates` the "N+" milestones.
export function draftKingsLines(matched,offers){
  const main=new Map(), alternates=new Map();
  for(const o of offers){
    const game=matched.get(o.game.id), market=nbaStats[o.market];
    if(o.book!=='draftkings'||!game||!market||!o.team)continue;
    const row={player:o.player,team:code(o.team)===code(game.a)?game.a:game.h,market,date:game.date,a:game.a,h:game.h,provider:'DraftKings',capturedAt:o.checked};
    const key=[game.id??o.game.id,o.playerId??o.player,market].join('|');
    if(o.kind==='over_under'){
      // The book posts one main line per player and stat. Two different ones cannot be told apart, so neither is used.
      const old=main.get(key), side=o.side.toLowerCase();
      if(old===null)continue;
      if(old&&(old.line!==o.line||old[side]))main.set(key,null);
      else main.set(key,{...row,line:o.line,...old,[side]:signed(o.american)});
    }else if(o.kind==='milestone'&&o.milestone>=1){
      const step=key+'|'+o.milestone;
      alternates.set(step,alternates.has(step)?null:{...row,line:o.line,milestone:o.milestone,over:signed(o.american)});
    }
  }
  return {quotes:[...main.values()].filter(q=>q?.over&&q.under),alternates:[...alternates.values()].filter(Boolean)};
}

// Both boards for the given slate games. If the provider cannot be read, every market is reported as failed, so callers keep the
// last complete board.
const postedBy=8*3600_000;
export async function readDraftKingsLines(games,{key=process.env.PROPLINE_API_KEY,read,now=()=>Date.now()}={}){
  const none=()=>({main:{quotes:[],failed:[]},milestones:{quotes:[],failed:[]}});
  if(!games.length)return none();
  const failed=markets.map(market=>({market})), bad={main:{quotes:[],failed},milestones:{quotes:[],failed}};
  if(!read&&!key){console.warn('DraftKings NBA lines: '+keyMissing+'.');return bad;}
  try{
    const at=now(), events=await readBoard(read??proplineReader(key,{behind:true,timeout:90000}),'nba',Object.keys(nbaStats),'draftkings'), matched=joinNba(games,events,at);
    if(matched.size<games.length)console.warn('Odds provider matched '+matched.size+' of '+games.length+' NBA games.');
    if(!matched.size){
      // Books post player props on the morning of a game. Late at night, with only tomorrow left, an empty board is the right answer.
      if(Math.min(...games.map(g=>Date.parse(g.iso)))-at>=postedBy){console.log('DraftKings has not posted props for the next NBA games yet.');return none();}
      throw new Error('no scheduled game was matched');
    }
    const {quotes,alternates}=draftKingsLines(matched,propOffers('nba',events,at));
    return {main:{quotes,failed:[]},milestones:{quotes:alternates,failed:[]}};
  }catch(e){console.warn('DraftKings NBA lines unavailable: '+e.message);return bad;}
}
