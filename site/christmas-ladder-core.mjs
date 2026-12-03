import {collegeSports} from './college-core.mjs';
import {christmasLadder} from './config.mjs';
import {sportPath} from './feeds.mjs';
import {dateAdd,dateKey} from './ui.mjs';
import {impliedProb} from './track-core.mjs';
import {marketForecast,marketSnapshot,marketStale,teamCode} from './market-watch-data.mjs';
import {alternateOptions,ladderBook,ladderBookAllowed,ladderOptionBookAllowed,ladderPriceAllowed,ladderPropQuoteRecent,
  ladderSportsbook,ladderSuggestionBook,ladderSuggestionOptions} from './christmas-ladder-alts.mjs';
import {gradeNbaParlayLeg,nbaFinalBox} from './nba-parlay-tracking.mjs';
import {nflBoxGrade,parseNflFinal} from './nfl-finals.mjs';
import {fightSettlement} from './fights-core.mjs';
import {isAnytimeTdNo} from './parlay-core.mjs';

export const {start:ladderStart,end:ladderEnd}=christmasLadder;
export const startCents=4000;
export const defaultGoalCents=1_000_000;
export const alternateStart='2026-12-02', alternateStartCents=2000;
export const alternateDeadline=Date.parse('2026-12-26T05:00:00Z');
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

export function alternateLadderPace(day,balance,goal=defaultGoalCents){
  const {days}=ladderPace(day<alternateStart?alternateStart:day,balance,goal);
  const rungs=balance>0&&balance<goal?Math.min(days,Math.max(1,Math.round(Math.log2(goal/balance)))):0;
  return {days,rungs,multiple:rungs?(goal/balance)**(1/rungs):null};
}

export const ladderEntryPriceAllowed=(price,alternate=false)=>alternate?
  Number.isSafeInteger(price)&&Math.abs(price)>=100:ladderPriceAllowed(price);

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

function fightOptions(board,day,now,balance,target,alternate){
  const options=[];
  for(const card of board?.cards||[]){
    if(card.date!==day||!(Date.parse(card.start)>now)||dateKey(new Date(card.start))!==day)continue;
    for(const bout of card.bouts||[]){
      const market=bout.market, stamp=Date.parse(market?.checked), forecast=Date.parse(bout.forecastAt);
      if(bout.status!=='scheduled'||!(stamp<=now)||marketStale(market?.checked,now)||!ladderBookAllowed('ufc',market.provider)||
        !bout.forecast?.prob?.every(Number.isFinite)||!(forecast<=now&&forecast<Date.parse(card.start))||
        bout.fighters?.length!==2)continue;
      const [one,two]=bout.fighters, prices=[one,two].map(f=>Number(market.moneyline?.[f.id]));
      if(prices.some(p=>!Number.isFinite(p)||Math.abs(p)<100))continue;
      const implied=prices.map(impliedProb), total=implied[0]+implied[1];
      [one,two].forEach((fighter,i)=>{
        const price=prices[i];
        if(!ladderEntryPriceAllowed(price,alternate))return;
        const payout=ladderReturn(balance,price);
        options.push({key:['ufc',bout.id,fighter.id,price,market.checked].join('|'),sport:'ufc',id:bout.id,day,iso:card.start,
          a:one.id,h:two.id,side:fighter.id,event:card.id,team:fighter.name,opponent:(i?one:two).name,checked:market.checked,
          book:market.provider.trim(),price,probability:implied[i]/total,modelChance:bout.forecast.prob[i],payout,onPace:payout>=target});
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

export function ladderOptions(inputs,day,balance,now=Date.now(),goal=defaultGoalCents,alternates=null,fights=null,alternate=false){
  if(day<(alternate?alternateStart:ladderStart)||day>ladderEnd||day!==dateKey(new Date(now))||balance<=0||balance>=goal)return [];
  const {days,multiple}=alternate?alternateLadderPace(day,balance,goal):ladderPace(day,balance,goal);
  const target=days===1?goal:Math.ceil(balance*multiple);
  const options=fightOptions(fights,day,now,balance,target,alternate);
  for(const [sport,{market,model,fanatics}] of Object.entries(inputs)){
    if(!Object.hasOwn(ladderSports,sport))continue;
    const seen=new Set();
    const boards=sport==='nba'?[fanatics,market]:[market];
    const games=boards.filter(board=>marketSnapshot(board)&&!marketStale(board.checked,now))
      .flatMap(board=>board.games.map(game=>[game,board.checked]));
    const booksByGame=new Map();
    for(const [game,snapshotTime] of games){
      const start=Date.parse(game.iso);
      if(seen.has(game.id)||!/^\d+$/.test(game.id)||game.a===game.h||start<=now||dateKey(new Date(start))!==day)continue;
      const books=game.books.flatMap(b=>{
        const checked=b?.checked??snapshotTime;
        if(!(alternate?ladderSportsbook(b?.name):ladderBookAllowed(sport,b?.name))||![b.home,b.away].every(p=>ladderEntryPriceAllowed(p,true))||
          !(Date.parse(checked)<=now)||marketStale(checked,now)||sport==='nba'&&!ladderPropQuoteRecent(checked,now))return [];
        const home=impliedProb(b.home),away=impliedProb(b.away);
        return [{...b,checked,homeFair:home/(home+away)}];
      });
      if(!books.length||!alternate&&sport==='nba'&&books.length!==1)continue;
      if(alternate){
        const prior=booksByGame.get(game.id)??{game,books:new Map()};
        for(const book of books){
          const old=prior.books.get(book.name);
          if(!old||Date.parse(book.checked)>Date.parse(old.checked))prior.books.set(book.name,book);
        }
        booksByGame.set(game.id,prior);
        continue;
      }
      seen.add(game.id);
      addMoneylines(game,books);
    }
    for(const {game,books} of booksByGame.values())addMoneylines(game,[...books.values()]);
    function addMoneylines(game,books){
      const home=books.reduce((sum,b)=>sum+b.homeFair,0)/books.length;
      const rawForecast=marketForecast(sport,model,game);
      const published=Date.parse(collegeSports[sport]?model?.updated:model?.generated_at);
      const forecast=published<=now?rawForecast:null;
      for(const side of ['away','home']){
        const best=books.reduce((a,b)=>impliedProb(a[side])<=impliedProb(b[side])?a:b);
        const price=best[side],checked=best.checked,book=!alternate&&sport==='nba'?ladderBook:best.name.trim();
        if(!ladderEntryPriceAllowed(price,alternate))continue;
        const probability=side==='home'?home:1-home, modelChance=forecast==null?null:side==='home'?forecast:1-forecast;
        const payout=ladderReturn(balance,price);
        options.push({key:[sport,game.id,side,book,price,checked].join('|'),sport,id:String(game.id),day,iso:game.iso,
          a:game.a,h:game.h,aId:game.aId,hId:game.hId,checked,side,
          team:side==='home'?game.hName||game.h:game.aName||game.a,
          opponent:side==='home'?game.aName||game.a:game.hName||game.h,
          book,price,probability,modelChance,payout,onPace:payout>=target});
      }
    }
  }
  const suggestions=ladderSuggestionOptions(alternates,day,now);
  const featured=alternate?[]:alternateOptions(alternates,day,now);
  for(const option of [...featured,...suggestions]){
    const payout=ladderReturn(balance,option.price);
    options.push({...option,payout,onPace:payout>=target,
      ...(alternate?{referenceOnly:!ladderPropQuoteRecent(option.checked,now)}:{})});
  }
  if(alternate){
    // Compare how today's quote changes the chance of finishing under the study's pricing stress test.
    const drag=d=>Math.exp(-.08*Math.max(0,Math.log(d/2)));
    return options.map(option=>{
      const decimal=1/impliedProb(option.price);
      const p=(option.legs?.length ? .95/decimal : option.probability)*drag(decimal);
      const next=alternateLadderPace(dateAdd(day,1),option.payout,goal);
      const continuation=option.payout>=goal?1:next.rungs?
        (option.payout/goal)*(.95*drag(next.multiple))**next.rungs:0;
      return {...option,paceScore:p*continuation,marketBased:!option.legs?.length};
    }).sort((a,b)=>Number(!!a.referenceOnly)-Number(!!b.referenceOnly)||b.paceScore-a.paceScore||
      Math.abs(Math.log((1/impliedProb(a.price))/multiple))-Math.abs(Math.log((1/impliedProb(b.price))/multiple))||
      a.iso.localeCompare(b.iso)||a.key.localeCompare(b.key));
  }
  return options.sort((a,b)=>Number(b.onPace)-Number(a.onPace)||b.probability-a.probability||
    Number(b.sport==='nba')-Number(a.sport==='nba')||
    (b.modelChance??-1)-(a.modelChance??-1)||b.payout-a.payout||a.key.localeCompare(b.key));
}

export const lastLadderRestart=history=>history.findLast(row=>row.kind==='restart');
const activeRun=history=>history.slice(history.findLastIndex(row=>row.kind==='restart')+1);
export const lastLadderPick=history=>activeRun(history).findLast(row=>row.kind!=='balance');

export function ladderStatus(history,alternate=false){
  const last=history.at(-1);
  if(!last)return {balance:alternate?alternateStartCents:startCents,pending:null};
  if(last.kind==='balance'||last.kind==='restart')return {balance:last.balance,pending:null};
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

export function restartLadder(history,balance,goal,now=Date.now()){
  const day=dateKey(new Date(now)), state=ladderStatus(history);
  if(day<ladderStart||day>ladderEnd||state.pending||
    !Number.isSafeInteger(balance)||balance<1||!Number.isSafeInteger(goal)||goal<=balance)return null;
  return [...history,{kind:'restart',day,at:new Date(now).toISOString(),balance,goal}];
}

export function saveLadderPick(history,option,now=Date.now(),goal=defaultGoalCents,alternate=false){
  if(!option||option.estimatedPrice||!ladderEntryPriceAllowed(option.price,alternate)||
    option.legs?.some(leg=>isAnytimeTdNo(leg.market,leg.side))||
    alternate&&(option.legs?.length>1||option.priceSource!=='user-entered'))return null;
  const suggestion=option.confirmPrice===true;
  if(suggestion?option.legs?.length!==1||!['nba','nfl'].includes(option.sport)||
      option.book!==option.legs[0].provider||!ladderSuggestionBook(option.book)||option.priceSource!=='user-entered':
    alternate?option.legs?.length||!ladderSportsbook(option.book):
      !ladderOptionBookAllowed(option)||option.legs?.some(leg=>!ladderPriceAllowed(leg.price)))return null;
  const {balance,pending}=ladderStatus(history,alternate), day=dateKey(new Date(now));
  const quoted=Date.parse(option.checked),start=Date.parse(option.iso);
  if(!balance||balance>=goal||pending||day!==option.day||day<(alternate?alternateStart:ladderStart)||day>ladderEnd||
    activeRun(history).some(p=>p.kind!=='balance'&&p.day===day)||!(start>now)||dateKey(new Date(start))!==day||
    !(quoted<=now&&quoted<start)||!suggestion&&marketStale(option.checked,now))return null;
  const payout=alternate&&option.cashReturn!=null?option.cashReturn:ladderReturn(balance,option.price);
  if(alternate&&payout<=balance)return null;
  if(!Number.isSafeInteger(payout))return null;
  return [...history,{...option,savedAt:new Date(now).toISOString(),stake:balance,payout,result:null}];
}

export const ladderPickId=pick=>[pick.savedAt,pick.day,pick.key,pick.iso].join('|');

export function updateLadderPrice(history,id,price,alternate=false,cashReturn=null){
  const last=history.at(-1);
  if(!last||last.kind||last.result||ladderPickId(last)!==id||!ladderEntryPriceAllowed(price,alternate))return null;
  const payout=alternate&&cashReturn!=null?cashReturn:ladderReturn(last.stake,price);
  if(alternate&&payout<=last.stake)return null;
  if(!Number.isSafeInteger(payout))return null;
  return [...history.slice(0,-1),{...last,quotedPrice:last.quotedPrice??last.price,price,payout,
    ...(alternate?{cashReturn}:{}),priceSource:'user-entered'}];
}

export function settleLadderPick(history,id,grade,now=Date.now(),manual=false){
  const last=history.at(-1);
  if(!last||last.kind||ladderPickId(last)!==id||!['won','lost','push','void'].includes(grade?.result)||
    !manual&&last.result)return null;
  const payout=manual?last.cashReturn??ladderReturn(last.stake,last.price):grade.payout??last.payout;
  return [...history.slice(0,-1),{...last,payout,result:grade.result,
    value:manual?null:grade.value??null,settledAt:last.settledAt??new Date(now).toISOString(),
    resultSource:manual?'Manual':grade.resultSource??'Automatic'}];
}

export function ladderParlayGrade(pick,summaries,now=Date.now()){
  const legs=pick.legs.map((leg,i)=>gradeNbaParlayLeg(
    {...leg,stat:leg.market,side:leg.side||'Over'},nbaFinalBox(summaries[i],leg.id),now
  ));
  if(legs.length===1){
    const {result,value,resultSource}=legs[0];
    return result?{result,value,resultSource}:null;
  }
  if(legs.some(leg=>leg.result==='lost'))return {result:'lost'};
  if(legs.some(leg=>!leg.result))return null;
  const won=legs.filter(leg=>leg.result==='won');
  if(!won.length)return {result:'void'};
  if(won.length<legs.length)return {result:'won',payout:ladderReturn(pick.stake,won[0].price)};
  return {result:'won'};
}

export function ladderNflGrade(leg,summary,now=Date.now()){
  const fixture=leg.fixture;
  if(!fixture||!/^\d+$/.test(String(fixture.espn)))return null;
  const game=summary?.header?.competitions?.find(c=>String(c.id)===String(fixture.espn));
  if(/^STATUS_CANCEL(?:L)?ED$/.test(game?.status?.type?.name||''))
    return {result:'void',resultSource:'ESPN · Canceled'};
  return nflBoxGrade(parseNflFinal(summary,fixture),{...leg,player:leg.name},now);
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
