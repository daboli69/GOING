import {isAnytimeTdNo,legKey} from './parlay-core.mjs';
import {americanNumber,impliedProb} from './track-core.mjs';
import {christmasLadder} from './config.mjs';
import {dateKey} from './ui.mjs';
import {legFair,marketCap} from './market-chance.mjs';
import {teamCode} from './market-watch-data.mjs';

const band=rate=>Math.min(9,Math.floor(rate*10));
const bucket=(leg,formBand=band(leg.form.season.rate))=>[leg.stat,leg.side,leg.alternate?'alt':'main',formBand].join('|');
const priceAge=45*60000;
export const ladderBook='Fanatics';
export const isLadderBook=name=>typeof name==='string'&&/^fanatics(?: sportsbook)?$/i.test(name.trim());
export const ladderSportsbook=name=>typeof name==='string'&&!!name.trim()&&!/kalshi|polymarket|exchange/i.test(name);
export const ladderBookAllowed=(sport,name)=>sport==='nba'?isLadderBook(name):ladderSportsbook(name);
const fallbackBooks=['DraftKings','Kalshi'];
const nameKey=player=>player.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
const alternateMarkets=new Map(['Points','Rebounds','Assists','Threes'].map(name=>[name.toLowerCase(),name]));
const nbaAltBook=leg=>leg.alternate===true&&leg.side==='Over'&&fallbackBooks.includes(leg.provider);
export const ladderLegBookAllowed=(sport,leg)=>ladderBookAllowed(sport,leg.provider)||
  sport==='nba'&&nbaAltBook(leg)||sport==='nfl'&&leg.provider==='Kalshi'&&(!leg.alternate||leg.side==='Over');
export const ladderOptionBookAllowed=option=>option.legs?.length?
  (option.legs.length===1||option.book!=='Kalshi')&&option.legs.every(leg=>
    leg.provider===option.book&&ladderLegBookAllowed(option.sport,leg)):
  ladderBookAllowed(option.sport,option.book);
export const ladderScoringMilestone=prop=>prop.kind==='milestone'&&Number.isInteger(prop.line)&&prop.line>=1&&
  alternateMarkets.has(prop.market);
export const ladderPropQuoteRecent=(stamp,now)=>{
  const age=now-Date.parse(stamp);
  return age>=0&&age<=20*60000;
};
const priced=leg=>leg.price!=null&&impliedProb(leg.price)!=null;
const availabilityMissing=leg=>leg.flags?.includes('Injury report unavailable');
const footballMarkets=new Set(['Receiving','Rushing','Passing','Receptions','Rush Attempts','Pass Attempts','Completions']);
export const ladderPriceAllowed=price=>Number.isSafeInteger(price)&&Math.abs(price)>=100&&price>=christmasLadder.shortestPrice;
export const ladderSuggestionBook=book=>isLadderBook(book)||fallbackBooks.includes(book);

export function ladderBoardProps(snapshot,day,now){
  if(snapshot?.through!==day||!ladderPropQuoteRecent(snapshot.checked,now)||!Array.isArray(snapshot.props))return [];
  return snapshot.props.flatMap(prop=>{
    const start=Date.parse(prop.iso), updated=Date.parse(prop.checked);
    if(!isLadderBook(prop.book)||!prop.player||!prop.market||!Number.isFinite(prop.line)||
      !(start>now)||dateKey(new Date(start))!==day||!(updated<=now&&now-updated<=priceAge))return [];
    const prices=Object.fromEntries(Object.entries(prop.prices||{}).filter(([side,price])=>
      ['Over','Under','Yes','No'].includes(side)&&ladderPriceAllowed(price)));
    return Object.keys(prices).length?[{...prop,prices}]:[];
  });
}

// Compare equivalent scoring thresholds for the same player and game, with Fanatics first.
export function ladderNbaAlternateQuotes(fanatics,games,sources,day,now){
  const upcoming=games.filter(g=>['FUT','PRE'].includes(g.status)&&Date.parse(g.iso)>now&&dateKey(new Date(g.iso))===day);
  const code=value=>teamCode('nba',value);
  const key=(game,player,market,line)=>[game,nameKey(player),market,line].join('|');
  const offers=new Map(), offeredByFanatics=new Set();
  const exactGames=new Map(upcoming.map(g=>[g.id,g]));
  const save=(game,q,market,line,over,provider,milestone)=>{
    const selection=key(game.id,q.player,market,line), id=selection+'|'+provider;
    if(provider!==ladderBook&&offeredByFanatics.has(selection))return;
    const top=offers.get(id);
    const stamp=Date.parse(q.checked), previous=Date.parse(top?.capturedAt);
    if(stamp<previous)return;
    offers.set(id,{id:game.id,iso:game.iso,player:q.player,team:q.team,a:game.a,h:game.h,date:day,
      market,line,milestone,over:stamp===previous&&top.over!==over?null:over,provider,capturedAt:q.checked});
  };
  for(const q of ladderBoardProps(fanatics,day,now)){
    const game=exactGames.get(q.game), market=alternateMarkets.get(q.market);
    if(!game||!market||!ladderPropQuoteRecent(q.checked,now))continue;
    if(ladderScoringMilestone(q)&&q.prices.Yes!=null){
      offeredByFanatics.add(key(game.id,q.player,market,q.line-.5));
      save(game,q,market,q.line-.5,q.prices.Yes,ladderBook,q.line);
    }else if(q.kind==='over_under'&&q.prices.Over!=null)offeredByFanatics.add(key(game.id,q.player,market,q.line));
  }
  const byTeams=new Map(upcoming.map(g=>[code(g.a)+'|'+code(g.h),g]));
  for(const [i,rows] of sources.entries())for(const q of rows??[]){
    const provider=fallbackBooks[i], market=alternateMarkets.get(q.market?.toLowerCase());
    const game=byTeams.get(code(q.a)+'|'+code(q.h)), over=americanNumber(q.over);
    if(!provider||q.provider!==provider||q.date!==day||!game||!market||!q.player||!Number.isFinite(q.line)||q.line<.5||q.line%1!==.5||
      provider==='DraftKings'&&q.milestone!==q.line+.5||!ladderPriceAllowed(over)||
      !ladderPropQuoteRecent(q.capturedAt,now))continue;
    save(game,{...q,checked:q.capturedAt},market,q.line,over,provider,q.line+.5);
  }
  return [...offers.values()].filter(q=>q.over!=null).sort((a,b)=>a.iso.localeCompare(b.iso)||
    a.player.localeCompare(b.player)||a.market.localeCompare(b.market)||a.line-b.line||a.provider.localeCompare(b.provider));
}

export function ladderNbaMainLegs(legs,fanatics,day,now){
  const key=(game,player,market,line,side)=>[game,nameKey(player),market,line,side].join('|');
  const quotes=new Map();
  for(const q of ladderBoardProps(fanatics,day,now)){
    const stat=alternateMarkets.get(q.market);
    if(q.kind!=='over_under'||!stat||!ladderPropQuoteRecent(q.checked,now))continue;
    for(const [side,price] of Object.entries(q.prices))
      quotes.set(key(q.game,q.player,stat,q.line,side),{price,provider:ladderBook,capturedAt:q.checked});
  }
  return legs.flatMap(l=>{
    const match=quotes.get(key(l.game,l.name,l.stat,l.line,l.side));
    return match?[{...l,...match}]:[];
  });
}

export function ladderScreen(leg,sport){
  const form=leg.form?.season;
  if(!form||leg.cut||!priced(leg)||availabilityMissing(leg)||!['Over','Under'].includes(leg.side))return false;
  if(sport==='nba'){
    const move=leg.line%1===.5&&(!leg.alternate||leg.side==='Over'&&leg.form.last10?.rate>=.7);
    return move&&form.n>=10&&form.rate>=.7&&leg.form.last5?.hits>=4&&
      !leg.flags?.some(flag=>/questionable|doubtful|day.to.day|^dtd$|^gtd$/i.test(flag));
  }
  return (!leg.alternate||leg.side==='Over'&&leg.form.last8?.rate>=.7&&form.rate>=.7)&&footballMarkets.has(leg.stat)&&leg.line%1===.5&&leg.context?.inactivesPosted===true&&
    !leg.context.status&&!leg.context.quarterback?.uncertain&&form.n>=8&&form.rate>=.65&&
    leg.form.last8?.n>=6&&!leg.flags?.includes('Limited comparable-role history');
}

// Select one pregame observation per game, market, side and form band.
// The later slates are held out. A failing band cannot rank live picks.
export function propEvidence(rows,sport,{includeSlates=false}={}){
  const byCell=new Map(), dates=new Set();
  for(const row of rows){
    if(!['won','lost'].includes(row.result)||!['Selected','Eligible'].includes(row.decision)||!ladderScreen(row,sport))continue;
    const start=Date.parse(row.tip),quote=Date.parse(row.capturedAt),seen=Date.parse(row.observedAt);
    if(!(quote<=seen&&seen<start&&seen-quote<=priceAge))continue;
    const rate=row.form.season.rate;
    for(const formBand of [band(rate),'all']){
      const key=row.provider+'|'+bucket(row,formBand);
      if(!byCell.has(key))byCell.set(key,new Map());
      const games=byCell.get(key),prior=games.get(row.game);
      const distance=Math.abs(rate-(formBand==='all' ? .85 : (formBand+.5)/10));
      if(!prior||distance<prior.distance)games.set(row.game,{date:row.date,won:Number(row.result==='won'),rate,distance,
        baseline:sport==='nfl'?(row.chance??rate):rate});
    }
    dates.add(row.date);
  }
  const days=[...dates].sort();
  if(days.length<8)return {};
  const cutoff=days[Math.floor(days.length*2/3)], result={};
  for(const [key,games] of byCell){
    const sample=[...games.values()], train=sample.filter(x=>x.date<cutoff), test=sample.filter(x=>x.date>=cutoff);
    if(train.length<20||test.length<12)continue;
    const mean=(data,fn)=>data.reduce((sum,x)=>sum+fn(x),0)/data.length;
    const probability=mean(train,x=>x.won);
    const brier=mean(test,x=>(x.won-Math.min(x.rate,probability))**2), baseline=mean(test,x=>(x.won-x.baseline)**2);
    if(brier>baseline||Math.abs(mean(test,x=>x.won)-probability)>.12||probability<.6)continue;
    result[key]={probability,n:train.length,testN:test.length,testWins:test.reduce((sum,x)=>sum+x.won,0),brier,baseline,
      provider:key.split('|')[0],formBand:key.split('|').at(-1),cutoff,
      ...(includeSlates?{trainSlates:new Set(train.map(x=>x.date)).size,testSlates:new Set(test.map(x=>x.date)).size}:{})};
  }
  return result;
}

export function screenedLadderProps(legs,sport,evidence,now,estimate=null){
  const results=[];
  for(const leg of legs){
    const checked=Date.parse(leg.capturedAt);
    if(!ladderScreen(leg,sport)||leg.flags?.includes('Player injury report unavailable')||!ladderPriceAllowed(Number(leg.price))||
      !(checked<=now&&now-checked<=priceAge&&Date.parse(leg.tip)>now))continue;
    const cell=bucket(leg), broad=bucket(leg,'all');
    const calibration=evidence[leg.provider+'|'+cell]??evidence[leg.provider+'|'+broad]??
      (sport==='nba'&&leg.alternate?(evidence['Kalshi|'+cell]??evidence['Kalshi|'+broad]):null);
    const {season:form}=leg.form;
    const base=estimate?.(leg);
    const probability=calibration?Math.min(form.rate,calibration.probability):base;
    if(!(probability>0&&probability<=1))continue;
    results.push(ladderProp(leg,sport,probability,calibration??null));
  }
  return results;
}

function ladderProp(leg,sport,estimate,calibration=null){
  const context=leg.context||{};
  // A leg's own history cannot make it likelier than its price says it is.
  const probability=marketCap(estimate,leg.fair??legFair({price:leg.price,provider:leg.provider,sport}));
  return {sport,id:leg.game,iso:leg.tip,a:leg.a,h:leg.h,team:leg.team,player:leg.player,name:leg.name,market:leg.stat,side:leg.side,
    line:leg.line,milestone:leg.milestone,price:americanNumber(leg.price),provider:leg.provider,checked:leg.capturedAt,
    trackerKey:legKey(leg),alternate:!!leg.alternate,builder:leg.builder===true||sport==='nfl'&&leg.alternate,
    probability,form:leg.form.season,calibration,referenceLine:leg.mainLine??leg.referenceLine,reasons:leg.reasons,
    profile:sport==='nba'?{type:context.type,position:context.position,pace:context.pace,roleMinutes:context.roleMinutes,
      roleAttempts:context.roleAttempts,assistRead:context.assistRead}:null};
}

export function ladderSuggestionProps(legs,sport,estimate,fixtures=new Map(),evidence=null){
  return legs.flatMap(leg=>{
    const probability=estimate(leg);
    if(isAnytimeTdNo(leg.stat,leg.side)||leg.cut||!leg.form?.season||!ladderSuggestionBook(leg.provider)||americanNumber(leg.price)==null||
      !(probability>=0&&probability<=1))return [];
    const fixture=fixtures.get(leg.game);
    const test=evidence&&ladderScreen(leg,sport)&&!leg.flags?.includes('Player injury report unavailable')?
      evidence[leg.provider+'|'+bucket(leg)]??evidence[leg.provider+'|'+bucket(leg,'all')]:null;
    return [{...ladderProp(leg,sport,probability),...(fixture?{fixture}:{}),...(test?{ladderEvidence:test}:{})}];
  });
}

export function ladderSuggestionOptions(source,day,now){
  if(source?.date!==day||!Array.isArray(source.pool))return [];
  const options=new Map();
  for(const leg of source.pool){
    const start=Date.parse(leg.iso), checked=Date.parse(leg.checked);
    if(isAnytimeTdNo(leg.market,leg.side)||!['nba','nfl'].includes(leg.sport)||!ladderSuggestionBook(leg.provider)||!['Over','Under'].includes(leg.side)||
      !Number.isFinite(leg.line)||!leg.id||!leg.player||!leg.form||!Number.isSafeInteger(leg.price)||Math.abs(leg.price)<100||
      !(leg.probability>=0&&leg.probability<=1)||!(checked<=now&&start>now&&checked<start)||dateKey(new Date(start))!==day)continue;
    const book=isLadderBook(leg.provider)?ladderBook:leg.provider;
    const key=['suggestion',leg.sport,leg.id,leg.player,leg.market,leg.side,leg.line,book].join('|');
    if(options.has(key)&&Date.parse(options.get(key).checked)>=checked)continue;
    const team=leg.sport.toUpperCase()+(leg.builder?' builder leg':leg.alternate?' alternate prop':' player prop');
    options.set(key,{key,team,book,sport:leg.sport,day,iso:leg.iso,checked:leg.checked,
      price:leg.price,probability:leg.probability,legs:[{...leg,provider:book}],confirmPrice:true});
  }
  return [...options.values()];
}

export function alternateOptions(source,day,now){
  if(source?.date!==day||!Array.isArray(source.legs))return [];
  const byBook=new Map(), options=[];
  const legKey=l=>[l.id,l.player,l.market,l.side||'Over',l.line,l.price,l.checked,l.provider].join('/');
  for(const leg of source.legs){
    const start=Date.parse(leg.iso);
    const sport=leg.sport||'nba';
    if(isAnytimeTdNo(leg.market,leg.side)||!['nba','nfl'].includes(sport)||!ladderLegBookAllowed(sport,leg)||!ladderPropQuoteRecent(leg.checked,now)||
      !ladderPriceAllowed(leg.price)||!(start>now)||dateKey(new Date(start))!==day)continue;
    const book=isLadderBook(leg.provider)?ladderBook:leg.provider.trim();
    const offered={...leg,provider:book};
    options.push({key:'prop|'+sport+'|'+legKey(offered),sport,team:sport.toUpperCase()+(leg.builder?' builder leg':leg.alternate?' alternate prop':' player prop'),
      book,legs:[offered],day,iso:leg.iso,checked:leg.checked,price:leg.price,probability:leg.probability});
    if(sport==='nba'&&leg.alternate!==false&&book!=='Kalshi'){
      if(!byBook.has(book))byBook.set(book,new Map());
      const byGame=byBook.get(book);
      if(!byGame.has(leg.id))byGame.set(leg.id,[]);
      byGame.get(leg.id).push(offered);
    }
  }
  // A weaker leg with a shorter payout can never improve either dimension of a cross-game pair.
  for(const [book,byGame] of byBook){
    const games=[...byGame.values()].map(legs=>{
      let longest=0;
      return legs.sort((a,b)=>b.probability-a.probability||impliedProb(a.price)-impliedProb(b.price))
        .filter(leg=>{
          const decimal=1/impliedProb(leg.price);
          if(decimal<=longest)return false;
          longest=decimal;return true;
        });
    });
    for(let i=0;i<games.length;i++)for(const one of games[i])for(const other of games.slice(i+1))for(const two of other){
      if(one.player===two.player)continue;
      const legs=[one,two].sort((a,b)=>Date.parse(a.iso)-Date.parse(b.iso));
      const decimal=1/(impliedProb(one.price)*impliedProb(two.price));
      const price=decimal>=2?Math.floor((decimal-1)*100):-Math.ceil(100/(decimal-1));
      // Fréchet bound from estimated marginals, without an independence multiplier.
      const probability=Math.max(0,one.probability+two.probability-1);
      options.push({key:['parlay',...legs.map(legKey)].join('|'),
        sport:'nba',team:'NBA alternate parlay',book,legs,day,iso:legs[0].iso,checked:one.checked<two.checked?one.checked:two.checked,
        price,probability,estimatedPrice:true});
    }
  }
  return options;
}
