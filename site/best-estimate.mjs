// The best single forecast GOING can show for an NBA or NFL game: the sportsbook price with the margin removed, Pinnacle's when
// it is posted. The six-model ensembles added nothing to it (research/sharp-books/RESULTS.md), so they are shown beside it and
// are never mixed in. Data: data/best-estimate.json (scripts/best-estimate.mjs) and the Market Watch snapshot.
import {teamCode} from './market-watch-data.mjs';

export const maxAge=3*3600000, checkNews=.10;
const start={nba:6*3600000,nfl:36*3600000};   // Week 18 has placeholder kickoffs until the league sets them
const chance=p=>p>0&&p<1?p:null, number=x=>Number.isFinite(x)?x:null;
const near=(sport,rows,game)=>(rows||[]).filter(r=>teamCode(sport,r.a)===teamCode(sport,game.a)&&teamCode(sport,r.h)===teamCode(sport,game.h))
  .map(r=>[Math.abs(Date.parse(r.iso)-Date.parse(game.iso)),r]).filter(([gap])=>gap<=start[sport]).sort((x,y)=>x[0]-y[0])[0]?.[1];
// A price must be recent, or for a started game the last one before the start.
const usable=(checked,iso,now)=>{const at=Date.parse(checked),t=Math.min(now,Date.parse(iso));return at<=t+120000&&t-at<=maxAge;};

// game {a,h,iso} -> {p: home chance, margin: home, total, source, checked} or null.
export function bestEstimate(sport,game,{board,markets,now=Date.now()}={}){
  const sharp=near(sport,board?.[sport],game);
  if(sharp&&chance(sharp.p)&&usable(sharp.checked,game.iso,now))
    return {p:sharp.p,margin:number(sharp.margin),total:number(sharp.total),source:'Pinnacle',checked:sharp.checked};
  const row=near(sport,markets?.games,game);
  if(!row||!chance(row.noVig)||!usable(markets.checked,game.iso,now))return null;
  const book=row.books?.find(b=>/^draft\s*kings$/i.test(b?.name))??row.books?.[0];
  return {p:row.noVig,margin:Number.isFinite(book?.spread)?0-book.spread:null,total:number(book?.total),source:row.count>1||!book?'Sportsbooks':book.name,checked:markets.checked};
}
// A gap this wide often means the model missed news. In 60 such games (research/sharp-books) results did not favor the model.
export const newsGap=(estimate,model)=>estimate&&Number.isFinite(model)&&Math.abs(model-estimate.p)>=checkNews-1e-9?model-estimate.p:null;
// Upcoming games that have odds and no game in `shown` (the forecast board), soonest first: [{a,h,iso,estimate}].
export function withoutForecast(sport,shown,{board,markets,now=Date.now()}={}){
  const out=[];
  for(const g of [...(board?.[sport]||[]),...(markets?.games||[])]){
    if(!(Date.parse(g.iso)>now)||near(sport,shown,g)||near(sport,out,g))continue;
    const estimate=bestEstimate(sport,g,{board,markets,now});
    if(estimate)out.push({a:teamCode(sport,g.a),h:teamCode(sport,g.h),iso:g.iso,estimate});
  }
  return out.sort((x,y)=>Date.parse(x.iso)-Date.parse(y.iso));
}
