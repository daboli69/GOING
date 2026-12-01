import {collegeSports} from './college-core.mjs';
import {christmasLadder} from './config.mjs';
import {sportPath} from './feeds.mjs';
import {dateKey} from './ui.mjs';
import {impliedProb} from './track-core.mjs';
import {marketForecast,marketSnapshot,marketStale,teamCode} from './market-watch-data.mjs';
import {alternateOptions,ladderPriceAllowed} from './christmas-ladder-alts.mjs';
import {gradeNbaParlayLeg,nbaFinalBox} from './nba-parlay-tracking.mjs';
import {fightSettlement} from './fights-core.mjs';
import {nbaBookRecent} from './nba-sportsbooks.mjs';

export const {start:ladderStart,end:ladderEnd}=christmasLadder;
export const startCents=4000;
export const defaultGoalCents=1_000_000;
export const ladderSports={
  nba:{label:'NBA',tool:'nba-model',path:sportPath.nba},
  nfl:{label:'NFL',tool:'nfl-model',path:sportPath.nfl},
  nhl:{label:'NHL',path:sportPath.nhl},
  cbb:{label:'Men’s college basketball',tool:'cbb-baseline',path:collegeSports.cbb.path},
  cwb:{label:'Women’s college basketball',tool:'cwb-baseline',path:collegeSports.cwb.path},
  fbs:{label:'College football',tool:'fbs-baseline',path:collegeSports.fbs.path},
  ufc:{label:'UFC',tool:'ufc-ensemble'}
};

export function parseLadderAmount(amount,{allowZero=false}={}){
  const dollars=String(amount).trim();
  if(!/^\d+(?:\.\d{1,2})?$/.test(dollars))return null;
  const cents=Math.round(Number(dollars)*100);
  return Number.isSafeInteger(cents)&&cents>=(allowZero?0:1)?cents:null;
}

export function ladderPace(day,balance,goal=defaultGoalCents){
  const days=Math.max(0,1+Math.round((Date.parse(ladderEnd)-Date.parse(day<ladderStart?ladderStart:day))/86400000));
  return {days,multiple:days&&balance>0&&balance<goal?(goal/balance)**(1/days):null};
}

export const ladderReturn=(cents,price)=>Math.round(cents/impliedProb(price));
export const bandOf=p=>String(Math.min(9,Math.floor(p*10)));

export function ladderTracker(picks){
  const sports={};
  const seen=new Set();
  for(const pick of picks){
    const tool=ladderSports[pick.sport]?.tool, p=pick.tools?.[tool]?.prob;
    const seenAt=Date.parse(pick.at), start=Date.parse(pick.start);
    if(!tool||pick.market!=='Winner'||!['model','game'].includes(pick.kind)||!Number.isFinite(p)||p<.5||p>1||
      !['won','lost'].includes(pick.result)||!(seenAt<start))continue;
    const key=pick.sport+'|'+pick.game;
    if(seen.has(key))continue;
    seen.add(key);
    const bands=sports[pick.sport]??={};
    const band=bands[bandOf(p)]??={won:0,n:0};
    band.n++;
    band.won+=Number(pick.result==='won');
  }
  return sports;
}

function pairedBooks(books){
  return [...new Map(books.flatMap(b=>{
    if(typeof b?.name!=='string'||!b.name.trim()||!Number.isFinite(b.away)||!Number.isFinite(b.home)||
      Math.abs(b.away)<100||Math.abs(b.home)<100)return [];
    const away=impliedProb(b.away),home=impliedProb(b.home);
    return [[b.name.trim().toLowerCase(),{...b,homeFair:home/(home+away)}]];
  })).values()];
}

function fightOptions(board,day,now,balance,target){
  const options=[];
  for(const card of board?.cards||[]){
    if(card.date!==day||!(Date.parse(card.start)>now)||dateKey(new Date(card.start))!==day)continue;
    for(const bout of card.bouts||[]){
      const market=bout.market, stamp=Date.parse(market?.checked), forecast=Date.parse(bout.forecastAt);
      if(bout.status!=='scheduled'||!(stamp<=now)||marketStale(market?.checked,now)||!market.provider||
        !bout.forecast?.prob?.every(Number.isFinite)||!(forecast<=now&&forecast<Date.parse(card.start))||
        bout.fighters?.length!==2)continue;
      const [one,two]=bout.fighters, prices=[one,two].map(f=>Number(market.moneyline?.[f.id]));
      if(prices.some(p=>!Number.isFinite(p)||Math.abs(p)<100))continue;
      const implied=prices.map(impliedProb), total=implied[0]+implied[1];
      [one,two].forEach((fighter,i)=>{
        const price=prices[i];
        if(!ladderPriceAllowed(price))return;
        const payout=ladderReturn(balance,price);
        options.push({key:['ufc',bout.id,fighter.id,price,market.checked].join('|'),sport:'ufc',id:bout.id,day,iso:card.start,
          a:one.id,h:two.id,side:fighter.id,event:card.id,team:fighter.name,opponent:(i?one:two).name,checked:market.checked,
          book:market.provider,price,probability:implied[i]/total,modelChance:bout.forecast.prob[i],books:1,payout,onPace:payout>=target});
      });
    }
  }
  return options;
}

export function ladderFightGrade(pick,board){
  const card=board?.cards?.find(card=>card.id===pick.event);
  const bout=card?.bouts?.find(bout=>bout.id===pick.id);
  return fightSettlement(pick,bout)?.result??null;
}

export function ladderOptions(inputs,day,balance,now=Date.now(),goal=defaultGoalCents,alternates=null,fights=null,nbaBook=''){
  if(day<ladderStart||day>ladderEnd||day!==dateKey(new Date(now))||balance<=0||balance>=goal)return [];
  const {days,multiple}=ladderPace(day,balance,goal);
  const target=days===1?goal:Math.ceil(balance*multiple);
  const options=fightOptions(fights,day,now,balance,target);
  for(const [sport,{market,model}] of Object.entries(inputs)){
    if(!Object.hasOwn(ladderSports,sport)||!marketSnapshot(market)||marketStale(market.checked,now))continue;
    if(sport==='nba'&&nbaBook&&!nbaBookRecent(market.checked,now))continue;
    for(const game of market.games){
      const start=Date.parse(game.iso);
      if(!/^\d+$/.test(game.id)||game.a===game.h||start<=now||dateKey(new Date(start))!==day)continue;
      const books=pairedBooks(game.books);
      if(!books.length)continue;
      const home=books.reduce((n,b)=>n+b.homeFair,0)/books.length;
      const rawForecast=marketForecast(sport,model,game);
      const published=Date.parse(collegeSports[sport]?model?.updated:model?.generated_at);
      const forecast=published<=now?rawForecast:null;
      const eligible=sport==='nba'&&nbaBook?books.filter(b=>b.name.trim().toLowerCase()===nbaBook.toLowerCase()):books;
      if(!eligible.length)continue;
      for(const side of ['away','home']){
        const best=eligible.reduce((a,b)=>impliedProb(a[side])<=impliedProb(b[side])?a:b);
        if(!ladderPriceAllowed(best[side]))continue;
        const probability=side==='home'?home:1-home, modelChance=forecast==null?null:side==='home'?forecast:1-forecast;
        const payout=ladderReturn(balance,best[side]);
        options.push({key:[sport,game.id,side,best.name,best[side],market.checked].join('|'),sport,id:String(game.id),day,iso:game.iso,
          a:game.a,h:game.h,aId:game.aId,hId:game.hId,checked:market.checked,side,
          team:side==='home'?game.hName||game.h:game.aName||game.a,
          opponent:side==='home'?game.aName||game.a:game.hName||game.h,
          book:best.name,price:best[side],probability,modelChance,books:books.length,payout,onPace:payout>=target});
      }
    }
  }
  for(const option of alternateOptions(alternates,day,now,nbaBook)){
    const payout=ladderReturn(balance,option.price);
    options.push({...option,payout,onPace:payout>=target});
  }
  return options.sort((a,b)=>Number(b.onPace)-Number(a.onPace)||b.probability-a.probability||
    Number(b.sport==='nba')-Number(a.sport==='nba')||
    (b.modelChance??-1)-(a.modelChance??-1)||b.payout-a.payout||a.key.localeCompare(b.key));
}

export const lastLadderPick=history=>history.findLast(row=>row.kind!=='balance');

export function ladderStatus(history){
  const last=history.at(-1);
  if(!last)return {balance:startCents,pending:null};
  if(last.kind==='balance')return {balance:last.balance,pending:null};
  if(last.result==='lost')return {balance:0,pending:null};
  if(last.result==='won')return {balance:last.payout,pending:null};
  return {balance:last.stake,pending:last.result?null:last};
}

export function editLadderBalance(history,balance,now=Date.now()){
  const current=ladderStatus(history);
  if(current.pending||!Number.isSafeInteger(balance)||balance<0)return null;
  if(balance===current.balance)return history;
  return [...history,{kind:'balance',day:dateKey(new Date(now)),balance}];
}

export function saveLadderPick(history,option,now=Date.now(),goal=defaultGoalCents){
  if(!option||option.estimatedPrice||!ladderPriceAllowed(option.price)||
    option.legs?.some(leg=>!ladderPriceAllowed(leg.price)))return null;
  const {balance,pending}=ladderStatus(history), day=dateKey(new Date(now));
  const age=now-Date.parse(option.checked),start=Date.parse(option.iso);
  if(!balance||balance>=goal||pending||day!==option.day||day<ladderStart||day>ladderEnd||
    history.some(p=>p.kind!=='balance'&&p.day===day)||!(start>now)||dateKey(new Date(start))!==day||
    age<0||marketStale(option.checked,now))return null;
  return [...history,{...option,stake:balance,payout:ladderReturn(balance,option.price),result:null}];
}

export function ladderParlayGrade(pick,summaries,now=Date.now()){
  const legs=pick.legs.map((leg,i)=>gradeNbaParlayLeg(
    {...leg,stat:leg.market,side:leg.side||'Over'},nbaFinalBox(summaries[i],leg.id),now
  ));
  if(legs.some(leg=>leg.result==='lost'))return {result:'lost'};
  if(legs.some(leg=>!leg.result))return null;
  const won=legs.filter(leg=>leg.result==='won');
  if(!won.length)return {result:'void'};
  if(won.length<legs.length)return {result:'won',payout:ladderReturn(pick.stake,won[0].price)};
  return {result:'won'};
}

export function ladderGrade(pick,summary){
  const game=summary?.header?.competitions?.[0];
  if(String(summary?.header?.id)!==pick.id||String(game?.id??pick.id)!==pick.id)return null;
  const type=game?.status?.type;
  if(/^STATUS_CANCEL(?:L)?ED$/.test(type?.name||''))return 'void';
  if(!type?.completed||!/^STATUS_FINAL(?:_|$)/.test(type.name||''))return null;
  const away=game.competitors?.find(c=>c.homeAway==='away'), home=game.competitors?.find(c=>c.homeAway==='home');
  const same=(competitor,id,code)=>id!=null?String(competitor?.team?.id)===String(id):
    teamCode(pick.sport,competitor?.team?.abbreviation)===code;
  if(!same(away,pick.aId,pick.a)||!same(home,pick.hId,pick.h))return null;
  const score=c=>typeof c?.score==='number'||typeof c?.score==='string'&&/^\d+$/.test(c.score)?Number(c.score):NaN;
  const a=score(away),h=score(home);
  if(!Number.isFinite(a)||!Number.isFinite(h)||a<0||h<0)return null;
  return a===h?'push':(h>a?pick.side==='home':pick.side==='away')?'won':'lost';
}
