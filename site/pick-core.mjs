// What a pick is, for the pages and the pick tracker alike. No page code here: nothing in this file, or in the sport files
// built on it (nba-picks, nfl-picks, nhl-picks), may read the DOM, HTML or a page's filters. See docs/pick-generation.md.
//
// Words used across these files:
//   slate    the inputs for one sport and day (or NFL week): {day, today, games, odds, data, ...}, all passed in
//   quote    one posted price row: {player, market, line, over, under, provider, date, a, h}
//   pick     one side of one line for one player and game, as My Plays saves it and the tracker records it
//   capture  one tool's picks at one moment, with whether they can be trusted (scripts/pick-capture.mjs)
import {nbaName} from './nba-names.mjs';

// Edge, in points, that a play needs to appear in GOING GOAL's Best Plays. The page opens with this filter and the tracker
// uses it to decide which plays the tool picked.
export const nhlBestEdge=3;

export const isFinal=g=>g&&(['OFF','FINAL'].includes(g.status)||(!g.status&&g.sa!=null&&g.sh!=null));
const eastern=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export const dayOf=(d=new Date())=>eastern.format(d);
export const dayOfGame=(g,today)=>g?.date||(g?.iso?dayOf(new Date(g.iso)):today);
export const gameOf=(slate,team)=>slate.games.find(g=>g.a===team||g.h===team);
const pickDay=(sport,slate,g)=>sport==='nfl'?dayOfGame(g,slate.today):slate.day;

// For matching a quote to a player. Each name is worked out once.
const plainNames=new Map();
function plainName(s){
  let name=plainNames.get(s);
  if(name===undefined)plainNames.set(s,name=nbaName(s));
  return name;
}
const aliases={'Points':'points','Threes':'threes','Assists':'assists','Rebounds':'rebounds','Shots on Goal':'shots','Anytime Goals':'goals','Saves':'saves','Receiving':'receiving','Rushing':'rushing','Passing':'passing','Anytime TD':'td','First TD':'firsttd'};
// The market a price row is for, as the tools name it; null when no tool knows it.
export const marketOf=m=>typeof m==='string'?Object.keys(aliases).find(name=>name.toLowerCase()===m.toLowerCase()||aliases[name]===m.toLowerCase())??null:null;
function matcher(sport,slate,p,m){
  const g=gameOf(slate,p.team),names=[m.toLowerCase(),aliases[m]],id=String(p.id),name=plainName(p.name),day=pickDay(sport,slate,g);
  return o=>names.includes(o.market?.toLowerCase())&&(String(o.id)===id||plainName(o.player)===name)
    &&(!o.team||o.team===p.team)&&(!o.date||o.date===day)&&(!o.a||o.a===g?.a)&&(!o.h||o.h===g?.h);
}
export const quotesFor=(sport,slate,p,m,quotes)=>quotes.filter(matcher(sport,slate,p,m));
export const quoteFor=(sport,slate,p,m)=>slate.odds.find(matcher(sport,slate,p,m));

// The one place a pick is built. `more` holds the line, side, price and whatever numbers the tool has.
export const makePick=(sport,slate,p,m,g=gameOf(slate,p.team),more={})=>({id:p.id,title:p.name+' · '+m,market:m,sport,
  date:pickDay(sport,slate,g),game:g?.id,team:p.team,provider:quoteFor(sport,slate,p,m)?.provider,...more});

// What identifies a recorded pick. The line is not part of it: when a line moves, the same record follows it.
export const captureKey=p=>[p.sport,p.date,p.game,p.id,p.market,p.side].join('|');
