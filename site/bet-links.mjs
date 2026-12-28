// Links that open a filled-in bet slip at a sportsbook. A bet is found by a key both the server (scripts/bet-slips.mjs) and the page
// (bet-slip.mjs) can make. Both link forms are the books' own share links, as the odds provider documents them.
import {normName} from './quote-core.mjs';
import {teamCode} from './market-watch-data.mjs';

export const BOOKS={f:'Fanatics',d:'DraftKings'};
export const bookLetter=name=>/fanatics/i.test(name??'')?'f':/draft ?kings/i.test(name??'')?'d':null;
export const teamKey=(sport,t)=>teamCode(sport,t);
const lines=/moneyline|spread|total/i;
export const isLine=market=>lines.test(market);
// O and U are the over and the under of a line. M is a milestone, "15+", kept apart because a book can price it differently from Over 14.5.
export function betKeys({player,side='Over',line,milestone},market){
  const who=isLine(market)?String(player):normName(player), at=x=>who+'|'+Number(x)+'|';
  if(side==='Under')return [at(line)+'U'];
  const over=at(milestone!=null?milestone-.5:line);
  return milestone!=null?[over+'M',over+'O']:[over+'O',over+'M'];
}
// legs: [[outcome, market, event]], all at one book.
export function slipLink(book,legs){
  if(!legs.length||legs.some(l=>!l?.[0]||book==='f'&&(!l[1]||!l[2])))return null;
  if(book==='d')return 'https://sportsbook.draftkings.com/?outcomes='+legs.map(l=>encodeURIComponent(l[0])).join('+');
  if(book!=='f')return null;
  const slip={legs:legs.map(([selectionId,marketId,eventId])=>({eventId:String(eventId),marketId:String(marketId),selectionId:String(selectionId)}))};
  return 'https://fanatics.onelink.me/5kut?deep_link_value=consume-betslip&deep_link_sub1='+encodeURIComponent(JSON.stringify(slip))+
    '&pid=share_bet&af_force_deeplink=true&af_dp='+encodeURIComponent('fanaticssportsbook://discover')+'&source_caller=sdk';
}
