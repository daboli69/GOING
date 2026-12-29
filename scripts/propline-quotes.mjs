// Fanatics and DraftKings player props checked against Kalshi's price in the same answer from the odds provider, for the NBA and
// the NFL. Every quote goes through the gates in site/quote-core.mjs. Used by the alerts and the NFL Book Lag page.
import {gate,LIMITS} from '../site/quote-core.mjs';
import {propOffers,signed,sportKey,teamOf} from './propline.mjs';
import {nbaStats} from './nba-book-lines.mjs';
import {nflStats} from './propline-replay.mjs';
import {more} from '../site/book-lag-names.mjs';

export const stats={nba:nbaStats,nfl:nflStats};
// Provider markets for one request that covers a table of stats. Half and quarter lines come only when every period is asked for.
export const marketsOf=table=>[...new Set(Object.keys(table).map(k=>k.split(':')[0]))];
export const booksRead='draftkings,fanatics,kalshi';
const bookName={draftkings:'DraftKings',fanatics:'Fanatics'};

// `games` limits the read to these provider game ids. Returns the checked quotes and the stats Kalshi had no price for.
export function bookQuotes(sport,events,{now=Date.now(),injuries,games=null,table=stats[sport],limits={...LIMITS,maxAgeMin:10}}={}){
  const offers=propOffers(sport,events,now,{lines:true}).filter(o=>table[o.market]&&(!games||games.has(o.game.id)));
  const pairs=new Map(), key=o=>[o.book,o.game.id,o.market,o.player,o.line].join('|');
  for(const o of offers)if(o.kind!=='milestone')(pairs.get(key(o))??pairs.set(key(o),{o}).get(key(o)))[o.side]=o;
  const lines=(book)=>[...pairs.values()].filter(p=>p.o.book===book&&p.Over&&p.Under).map(p=>({game:p.o.game.id,player:p.o.player,market:table[p.o.market],line:p.o.line,
    over:signed(p.Over.american),under:signed(p.Under.american),capturedAt:p.Over.checked<p.Under.checked?p.Over.checked:p.Under.checked}));
  const kalshi=lines('kalshi'), boardChecked={};
  const raw=offers.filter(o=>bookName[o.book]).map(o=>{
    const book=bookName[o.book], pair=o.kind==='over_under'?pairs.get(key(o))?.[o.side==='Over'?'Under':'Over']?.american??null:null;
    if(!(boardChecked[book]>o.checked))boardChecked[book]=o.checked;
    return {sport:sport.toUpperCase(),book,game:o.game.id,tip:o.game.iso,matchup:o.game.a+'@'+o.game.h,team:o.team,player:o.player,market:table[o.market],...(more[sport][o.market]?{more:true}:{}),
      line:o.line,side:o.side,american:o.american,checked:o.checked,kind:o.kind,pair,source:{event:o.game.id,market:o.market.split(':')[0],...o.bet},...(o.ids?{slip:o.ids}:{})};
  });
  const have=new Set(kalshi.map(k=>k.market)), wanted=new Set(raw.filter(q=>!q.more).map(q=>q.market));
  return {quotes:gate(raw,{now:new Date(now).toISOString(),kalshi,dkMain:lines('draftkings'),injuries,boardChecked,limits,teamCode:name=>teamOf(sport,name)}),unread:[...wanted].filter(m=>!have.has(m))};
}

// One bet as the odds provider's bet tracker takes it, which settles it from the official stats.
const moreBet=q=>q.source.selection?{selection:q.source.selection,...(/^(Over|Under)$/.test(q.source.selection)?{side:q.source.selection}:{}),
  ...(q.source.point==null?{}:{point:q.source.point}),...(q.source.period?{period:q.source.period}:{}),...(q.source.team?{team:q.source.team}:{})}:
  /double|_td$/.test(q.source.market)?{selection:q.player,side:q.side==='Over'?'Yes':'No'}:{selection:q.player,side:q.side,point:q.line};
export const providerBet=(q,ref)=>({ref,stake:1,sport_key:sportKey[q.sport.toLowerCase()],event_id:Number(q.source.event),market:q.source.market,
  ...(q.more?moreBet(q):{selection:q.player,side:q.side,point:q.line}),price:Number(q.american)});
