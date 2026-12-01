import {action,esc} from './ui.mjs';

export const nbaBooks=['DraftKings','Fanatics'];
export const nbaVendor={draftkings:'DraftKings',fanatics:'Fanatics'};
export const nbaVerifiedFeedAge=20*60000;
export const nbaCoreProps={points:'Points',rebounds:'Rebounds',assists:'Assists',threes:'Threes'};
export const nbaBookRecent=(stamp,now=Date.now())=>{
  const age=now-Date.parse(stamp);
  return age>=0&&age<=nbaVerifiedFeedAge;
};

// Keep name normalization deliberately narrow. The game and team are also required.
export const nbaBookPlayer=name=>String(name||'').normalize('NFKD').replace(/\p{M}/gu,'')
  .toLowerCase().replace(/[^a-z0-9]/g,'');

export const selectedNbaBook=value=>nbaBooks.includes(value)?value:'DraftKings';
export const nbaBookOptions=[['','Existing GOING sources'],...nbaBooks];
export function nbaBookButtons(label,field,book){
  const selected=nbaBooks.includes(book)?book:'';
  return `<div class="tools sportsbook-picker" role="group" aria-label="${esc(label)}">
    <span class="field">${esc(label)}</span>
    ${[['','GOING default'],...nbaBooks.map(name=>[name,name])].map(([value,name])=>{
      const pressed=value===selected,key=field+':'+value;
      return `<button type="button" class="pill${pressed?' on':''}" ${action('set',key)}
        data-book="${esc(key)}" aria-pressed="${pressed}">${esc(name)}</button>`;
    }).join('')}
  </div>`;
}
export const nbaQuotePrice=value=>Number.isInteger(Number(value))&&
  /^[+-]?\d+$/.test(String(value??''))&&Math.abs(Number(value))>=100?Number(value):null;

export function approvedNbaPrices(snapshot,book,date,games,now=Date.now()){
  const captured=Date.parse(snapshot?.capturedAt);
  if(snapshot?.date!==date||snapshot.version!==1||!(captured<=now&&now-captured<=nbaVerifiedFeedAge))
    return {main:[],alternates:[]};
  const open=new Map(games.filter(g=>['FUT','PRE'].includes(g.status)&&Date.parse(g.iso)>now)
    .map(g=>[String(g.id),g]));
  const prices=(Array.isArray(snapshot.quotes)?snapshot.quotes:[]).filter(q=>{
    const game=open.get(String(q.gameId)), checked=Date.parse(q.capturedAt), updated=Date.parse(q.providerUpdatedAt);
    return game&&q.a===game.a&&q.h===game.h&&[game.a,game.h].includes(q.team)&&
      q.provider===book&&q.date===date&&q.period==='game'&&Object.values(nbaCoreProps).includes(q.market)&&
      q.source==='BALLDONTLIE'&&q.validation==='passed'&&nbaBookPlayer(q.player)&&Number.isFinite(q.line)&&
      checked<=captured&&now-checked<=nbaVerifiedFeedAge&&updated<=checked&&checked-updated<=5*60000;
  });
  return {
    main:prices.filter(q=>q.lineKind==='main'&&nbaQuotePrice(q.over)!=null&&nbaQuotePrice(q.under)!=null),
    alternates:prices.filter(q=>q.lineKind==='milestone'&&Number.isInteger(q.milestone)&&q.line===q.milestone-.5&&
      nbaQuotePrice(q.over)!=null&&q.under==null)
  };
}

export function joinNbaBookQuotes(direct,verified){
  const identity=q=>[q.date,q.a,q.h,q.team,nbaBookPlayer(q.player),q.market,q.milestone??'main'].join('|');
  const choices=new Map(direct.map(q=>[identity(q),q]));
  for(const offer of verified)choices.set(identity(offer),offer);
  return [...choices.values()];
}
