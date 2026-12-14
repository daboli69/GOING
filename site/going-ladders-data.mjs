import {dateAdd} from './ui.mjs';
import {readMarkets,readMarketModels} from './market-watch.mjs';
import {teamCode,marketForecast} from './market-watch-data.mjs';
import {readJson,readSnapshot} from './pro-refresh.mjs';
import {americanNumber,impliedProb,mlbStat,outcome} from './track-core.mjs';
import {ladderFightGrade,ladderGrade,ladderNflGrade,ladderParlayGrade,ladderSports} from './christmas-ladder-core.mjs';
import {isAnytimeTdNo} from './parlay-core.mjs';
import {wagerDay} from './going-ladders-core.mjs';
import {freshQuote} from './going-ladders-plan.mjs';
import {nhlFinalGrade,parseNhlFinal} from './nhl-finals.mjs';
import {goingOfferEvidence,sportPriority} from './going-ladders-evidence.mjs';

export const sports={...ladderSports,mlb:{label:'MLB',path:'baseball/mlb'}};
export const markets={prop:'Player props',builder:'Builder legs',moneyline:'Moneylines',spread:'Spreads',total:'Totals'};
export const standardBooks=['Fanatics','DraftKings','FanDuel','BetMGM','Caesars','BetRivers','ESPN BET','Kalshi'];
export const bookName=name=>typeof name==='string'?standardBooks.find(b=>
  b.toLowerCase().replaceAll(' ','')===name.trim().toLowerCase().replace(/ sportsbook$/,'').replaceAll(' ',''))??name.trim():'';
const hours={nba:3,nfl:4,nhl:3,mlb:4,cbb:3,cwb:3,fbs:4,ufc:6};
const validPrice=raw=>{const p=americanNumber(raw);return Number.isSafeInteger(p)?p:null;};
const probability=p=>Number.isFinite(p)&&p>0&&p<1;
const sameGame=(sport,a,b)=>String(a.id)===String(b.id)||Date.parse(a.iso)===Date.parse(b.iso)&&
  teamCode(sport,a.a)===teamCode(sport,b.a)&&teamCode(sport,a.h)===teamCode(sport,b.h);
const displayLine=l=>l>0?'+'+l:String(l);
const marketSport=Object.keys(sports).filter(s=>s!=='ufc');
const scoreEndpoint='https://site.web.api.espn.com/apis/site/v2/sports';

export async function loadGoingOffers(previous={}) {
  const today=wagerDay(Date.now());
  const slateFiles=[0,1,2,3].flatMap(n=>['nba','nhl'].map(sport=>({
    sport,day:dateAdd(today,n),file:'live/slate-'+sport+'-'+dateAdd(today,n)+'.json'
  })));
  const [bySport,gameLines,manifest,propFeed,fights,slates,fanatics,yardPrices,winners]=await Promise.all([
    Promise.all(marketSport.map(async sport=>[sport,await Promise.all([readMarkets(sport),readMarketModels(sport)])])),
    readSnapshot('live/ladder-game-lines.json'),readSnapshot('live/manifest.json'),readSnapshot('tracker/going-ladders-props.json'),
    readSnapshot('fights/board.json'),
    Promise.all(slateFiles.map(async x=>({...x,games:await readSnapshot(x.file)}))),
    readSnapshot('market-watch/ladder-fanatics-nba.json'),readSnapshot('yard/odds.json'),
    readSnapshot('tracker/going-ladders-winners.json')
  ]);
  return {inputs:Object.fromEntries(bySport.map(([sport,[market,models]])=>[sport,{
    market:market??previous.inputs?.[sport]?.market,models:models??previous.inputs?.[sport]?.models
  }])),gameLines:gameLines??previous.gameLines,manifest,propFeed:propFeed??previous.propFeed,fights:fights??previous.fights,slates,
    fanatics:fanatics??previous.fanatics,yardPrices:yardPrices??previous.yardPrices,winners:winners??previous.winners};
}

function yardProps(board,prices,now){
  const generated=Date.parse(board?.generated_at);
  if(!(generated<=now)||!board.slate_date||board.slate_date!==prices?.slate_date||board.fallback||prices.stale)return [];
  const playerKey=name=>String(name).normalize('NFD').replace(/[^a-zA-Z0-9]/g,'').toLowerCase();
  const result=[];
  function player(p,key,market,expectedLine,over,under,push=0){
    const quote=prices.props?.[key]?.[playerKey(p.name)];
    const fixtures=board.games?.filter(g=>g.game_pk===p.game_pk)??[];
    if(!quote||quote.line!==expectedLine||fixtures.length!==1||!p.id)return;
    const [g]=fixtures, tip=Date.parse(g.time), checked=Date.parse(quote.checked??quote.updated??prices.updated);
    if(!(generated<tip)||quote.game_pk!=null&&String(quote.game_pk)!==String(g.game_pk))return;
    const saved={sport:'mlb',id:String(g.game_pk),player:p.id,name:p.name,market,line:expectedLine};
    for(const [side,p,raw,provider] of [['Over',over,quote.over_american,quote.over_book],['Under',under,quote.under_american,quote.under_book]]){
      if(!probability(p))continue;
      result.push({...saved,leg:saved,kind:'prop',side,tip,checked,price:validPrice(raw),book:bookName(provider),probability:p,refund:push,
        label:saved.name+' '+side+' '+expectedLine+' '+market,matchup:g.away+' @ '+g.home,source:'GOING YARD exact-line model'});
    }
  }
  for(const p of board.players??[]){
    const hits=p.hit_gated?.p_hit, combo=p.hrr_proj?.p_over15;
    if(probability(hits))player(p,'hits','Hits',.5,hits,1-hits);
    if(probability(combo))player(p,'hrr','H+R+RBI',1.5,combo,1-combo);
  }
  for(const p of board.pitcher_props??[]){
    const line=prices.props?.pk?.[playerKey(p.name)]?.line;
    if(!Number.isFinite(line)||!p.kengine?.dist)continue;
    let over=0,under=0,push=0;
    for(const [k,p] of Object.entries(p.kengine.dist)){
      if(+k>line)over+=p;
      else if(+k<line)under+=p;
      else push+=p;
    }
    player(p,'pk','Strikeouts',line,over,under,push);
  }
  return result;
}

export function collectGoingOffers(data,now=Date.now()){
  const rows=new Map();
  const coverage={unpriced:0,stale:0,integerGameLines:0,missingBooks:[],props:!!data?.propFeed?.updated,verifiedTickets:0,
    evidenceExcluded:0,qualified:{}};
  function add(row){
    const {sport,kind,id,side,line,price,checked,tip}=row;
    if(!row.book||!price||!probability(row.probability)||!(tip>now)||!Number.isFinite(checked))return;
    if(!freshQuote(row,now)){coverage.stale++;return;}
    const key=[sport,kind,id,row.leg?.player,row.leg?.market,side,line,row.book].join('|');
    const previous=rows.get(key);
    if(previous?.checked>=checked)return;
    rows.set(key,{...row,key,settle:(sport==='ufc'?row.cardStart:tip)+hours[sport]*3600000,priceProbability:impliedProb(price)});
  }

  function game(sport,g,odds,checked,models){
    const tip=Date.parse(g.iso), book=bookName(odds.name);
    if(!(tip>now)||!book||!/^\d+$/.test(String(g.id)))return;
    if(!freshQuote({checked,tip},now)){coverage.stale++;return;}
    const source=Date.parse(models?.generated_at??models?.updated);
    const home=source<=now&&now-source<=2*86400000?marketForecast(sport,models,g):null;
    const version=['cbb','cwb','fbs'].includes(sport)?models?.games?.find(row=>String(row.id)===String(g.id))?.forecast?.version:null;
    const base={sport,book,tip,checked,id:String(g.id),a:g.a,h:g.h,aId:g.aId,hId:g.hId,iso:g.iso,
      matchup:(g.aName??g.a)+' @ '+(g.hName??g.h)};
    function pair(kind,left,right,prices,lines,labels,p){
      const [a,b]=prices.map(validPrice);
      if(a==null||b==null){coverage.unpriced++;return;}
      const noVig=impliedProb(a)/(impliedProb(a)+impliedProb(b));
      for(const [i,side] of [left,right].entries()){
        add({...base,kind,side,line:lines[i],price:i?b:a,label:labels[i],
          probability:probability(p)?(i?p:1-p):(i?1-noVig:noVig),
          benchmark:i?1-noVig:noVig,modelProbability:probability(p),modelVersion:version,
          source:probability(p)?'GOING game-winner model':'Paired book prices, with the vig removed'});
      }
    }
    pair('moneyline','away','home',[odds.away,odds.home],[null,null],[g.aName??g.a,g.hName??g.h].map(name=>name+' ML'),home);
    if(Number.isFinite(odds.spread)){
      const h=odds.spread, a=-h;
      if(Number.isInteger(h))coverage.integerGameLines++;
      else pair('spread','away','home',[odds.awaySpreadPrice,odds.homeSpreadPrice],[a,h],
        [(g.aName??g.a)+' '+displayLine(a),(g.hName??g.h)+' '+displayLine(h)]);
    }
    if(Number.isFinite(odds.total)&&odds.total>0){
      const total=odds.total;
      if(Number.isInteger(total))coverage.integerGameLines++;
      else pair('total','Over','Under',[odds.over,odds.under],[total,total],['Over '+total,'Under '+total]);
    }
  }

  for(const sport of marketSport){
    const {market,models}=data?.inputs?.[sport]??{};
    if(!market)coverage.missingBooks.push(sport);
    for(const g of market?.games??[])for(const odds of g.books??[])game(sport,g,odds,Date.parse(odds.checked??market.checked),models);
    for(const g of ['cbb','cwb','fbs'].includes(sport)?models?.games??[]:[]){
      if(g.status!=='scheduled'||!g.market)continue;
      const {spread,total,moneyline,provider}=g.market;
      game(sport,{id:g.id,iso:g.start,a:g.away.code,h:g.home.code,aId:g.away.id,hId:g.home.id,aName:g.away.name,hName:g.home.name},
        {name:provider,away:moneyline?.away,home:moneyline?.home,spread:spread?.home?.line,
          homeSpreadPrice:spread?.home?.odds,awaySpreadPrice:spread?.away?.odds,total:total?.line,over:total?.over,under:total?.under},
        Date.parse(g.marketAt),models);
    }
  }
  for(const g of data.fanatics?.games??[]){
    const nba=data.inputs?.nba;
    const match=nba?.market?.games.find(m=>sameGame('nba',m,g));
    for(const odds of g.books??[])game('nba',match??g,odds,Date.parse(odds.checked??g.checked),nba?.models);
  }

  function slate(sport,g,checked){
    if(!['FUT','PRE'].includes(g.status)||!g.odds)return;
    const {market,models}=data.inputs?.[sport]??{};
    const matched=market?.games.filter(x=>sameGame(sport,x,g))??[];
    // The NHL schedule carries league game IDs. ESPN IDs are required for result grading.
    if(sport==='nhl'&&matched.length!==1&&!String(g.id).startsWith('401'))return;
    const od=g.odds, match=matched.length===1?matched[0]:null;
    game(sport,match??{...g,a:teamCode(sport,g.a),h:teamCode(sport,g.h)},
      {name:od.provider,away:od.am,home:od.hm,spread:od.spread,total:od.total,
        awaySpreadPrice:od.ao,homeSpreadPrice:od.ho,over:od.over,under:od.under},checked,models);
  }
  if(data?.manifest?.updated)for(const {sport,day,games} of data.slates??[]){
    if(!data.manifest.missing?.includes('slate '+sport+' '+day))
      for(const g of games??[])slate(sport,g,Date.parse(data.manifest.updated));
  }
  for(const [sport,dataLines] of Object.entries(data?.gameLines??{})){
    if(!['nfl','mlb'].includes(sport))continue;
    for(const g of dataLines.games??[])slate(sport,g,Date.parse(dataLines.checked));
  }
  for(const leg of data?.propFeed?.pool??[]){
    if(!['nba','nfl','nhl'].includes(leg.sport)||!Number.isFinite(leg.line)||!leg.player||!leg.id||
      !['Over','Under'].includes(leg.side)||isAnytimeTdNo(leg.market,leg.side)||!(leg.form?.n>=3)||
      leg.sport==='nfl'&&!leg.fixture?.espn)continue;
    const pushes=leg.form.pushes??0;
    const refund=Number.isInteger(leg.line)?leg.push??pushes/(leg.form.n+pushes):0;
    const p=leg.push==null?leg.probability*(1-refund):leg.probability;
    const threshold=leg.milestone!=null?leg.milestone+'+':leg.side+' '+leg.line;
    add({sport:leg.sport,kind:leg.alternate||leg.builder?'builder':'prop',id:leg.id,side:leg.side,line:leg.line,
      label:leg.name+' '+threshold+' '+leg.market,matchup:leg.a&&leg.h?leg.a+' @ '+leg.h:leg.team,
      leg,book:bookName(leg.provider),checked:Date.parse(leg.checked),tip:Date.parse(leg.iso),
      price:validPrice(leg.price),probability:p,refund,
      source:leg.sport==='nhl'?'GOING GOAL player-prop model':'GOING Suggested Parlays exact-line estimate'});
  }
  for(const row of yardProps(data.inputs?.mlb?.models,data.yardPrices,now))add(row);
  for(const card of data?.fights?.cards??[]){
    for(const bout of card.bouts??[]){
      if(bout.status!=='scheduled'||bout.fighters?.length!==2)continue;
      // A card's start is safer than treating its scheduled bout time as a firm placement cutoff.
      const [a,h]=bout.fighters, {market}=bout, tip=Date.parse(card.start);
      const prices=[a,h].map(fighter=>validPrice(market?.moneyline?.[fighter.id]));
      if(prices.some(price=>price==null))continue;
      const yes=prices.map(impliedProb), forecast=Date.parse(bout.forecastAt);
      [a,h].forEach((fighter,index)=>{
        const p=forecast<=now&&forecast<tip?bout.forecast?.prob?.[index]:null;
        add({sport:'ufc',kind:'moneyline',id:bout.id,side:fighter.id,event:card.id,cardStart:tip,tip,
          price:prices[index],book:bookName(market.provider),checked:Date.parse(market.checked),label:fighter.name+' ML',
          a:a.id,h:h.id,matchup:a.name+' vs '+h.name,probability:probability(p)?p:yes[index]/(yes[0]+yes[1]),
          benchmark:yes[index]/(yes[0]+yes[1]),modelProbability:probability(p),modelVersion:bout.forecast?.version,
          source:probability(p)?'GOING FIGHTS ensemble':'Paired book prices, with the vig removed'});
      });
    }
  }
  // Large model disagreements can dominate a target optimizer even when the model is uncalibrated
  // at those odds. Retain the raw probability and cap the policy estimate by the available market benchmark.
  const exactGroup=o=>[o.sport,o.id,o.leg?.player,o.leg?.market,o.line,o.book,o.checked].join('|');
  const propPairs=new Map(), winnerBooks=new Map();
  const winnerSide=o=>[o.sport,o.id,o.side].join('|');
  for(const row of rows.values()){
    if(row.kind==='moneyline'&&row.benchmark>=.82&&sportPriority(row.sport)===2){
      const key=winnerSide(row), books=winnerBooks.get(key)??new Set();
      books.add(row.book);
      winnerBooks.set(key,books);
    }
    if(!row.leg)continue;
    const key=exactGroup(row), sides=propPairs.get(key)??{};
    sides[row.side]=row.priceProbability;
    propPairs.set(key,sides);
  }
  const published=Date.parse(data.winners?.updated);
  const winnerBins=published<=now&&now-published<=3*86400000?data.winners.bins:null;
  const offers=[...rows.values()].map(o=>{
    const offered=propPairs.get(exactGroup(o)), paired=offered?.Over>0&&offered?.Under>0;
    const market=o.benchmark??(paired?o.priceProbability/(offered.Over+offered.Under):o.priceProbability)*(1-(o.refund??0));
    const row={...o,rawProbability:o.probability,benchmark:market,benchmarkSource:o.benchmark!=null||paired?'paired no-vig':'one-sided break-even'};
    const quality=goingOfferEvidence(row,winnerBins,winnerBooks.get(winnerSide(row))?.size??0);
    if(quality)coverage.qualified[o.sport]=(coverage.qualified[o.sport]??0)+1;
    else coverage.evidenceExcluded++;
    return {...row,quality,recommendable:!!quality,probability:Math.min(o.probability,market,quality?.rate??1),marketProbability:market};
  });
  return {offers,coverage};
}

export function gradeGoingGame(offer,summary){
  const outcome=ladderGrade(offer,summary);
  if(!outcome||outcome==='void'||offer.kind==='moneyline')return outcome;
  const competitors=summary.header.competitions[0].competitors;
  const before=side=>Number(competitors.find(c=>c.homeAway===side).score);
  const home=before('home'), away=before('away');
  const difference=offer.kind==='spread'?(offer.side==='home'?home-away:away-home)+offer.line:
    (home+away-offer.line)*(offer.side==='Over'?1:-1);
  return difference===0?'push':difference>0?'won':'lost';
}

export async function gradeGoingWager(wager,now=Date.now(),read=readJson,snapshot=readSnapshot){
  const offer=wager.offer;
  if(offer.tip>now)return null;
  if(offer.sport==='ufc'){
    const result=ladderFightGrade(offer,await snapshot('fights/board.json'));
    return result?{result,source:'GOING FIGHTS final'}:null;
  }
  if(offer.leg&&offer.sport==='nhl'){
    const {leg}=offer;
    const box=await read('https://api-web.nhle.com/v1/gamecenter/'+encodeURIComponent(offer.id)+'/boxscore');
    const grade=nhlFinalGrade(parseNhlFinal(box,offer.id),{...leg,id:leg.player},now);
    return grade?.result?{result:grade.result,source:grade.resultSource}:null;
  }
  if(offer.leg&&offer.sport==='mlb'){
    const feed=await read('https://statsapi.mlb.com/api/v1.1/game/'+encodeURIComponent(offer.id)+'/feed/live');
    if(String(feed?.gamePk)!==offer.id||feed.gameData?.status?.abstractGameState!=='Final')return null;
    const value=mlbStat(feed.liveData?.boxscore,offer.leg.player,offer.leg.market);
    return Number.isFinite(value)?{result:outcome(value,offer.line,offer.side),source:'MLB Stats API final box score'}:null;
  }
  const id=offer.sport==='nfl'&&offer.leg?offer.leg.fixture?.espn:offer.id;
  if(!/^\d+$/.test(String(id))||!sports[offer.sport]?.path)return null;
  const summary=await read(scoreEndpoint+'/'+sports[offer.sport].path+'/summary?event='+id);
  if(!summary)return null;
  const grade=offer.leg?(offer.sport==='nba'?ladderParlayGrade({legs:[offer.leg]},[summary],now):ladderNflGrade(offer.leg,summary,now)):
    {result:gradeGoingGame(offer,summary)};
  if(!grade?.result)return null;
  const {at,from}=finalTime(summary,id,offer.tip,now);
  return {result:grade.result,source:grade.resultSource??'ESPN final',settled:at??now,settledFrom:from};
}

// When the game ended. ESPN's NBA summaries often omit endDate, so the last play's wall clock stands in. Without
// either, the caller records the check time, which can be hours late: settledFrom says which one was used.
export function finalTime(summary,id,tip,now){
  const ok=t=>Number.isFinite(t)&&t>=tip&&t<=now;
  const competition=summary?.header?.competitions?.find(game=>String(game.id)===String(id));
  const ended=Date.parse(competition?.endDate);
  if(ok(ended))return {at:ended,from:'ESPN end time'};
  const plays=[...(summary?.plays||[]),...(summary?.drives?.previous||[]).flatMap(drive=>drive.plays||[])];
  const last=Math.max(...plays.map(play=>Date.parse(play.wallclock)).filter(ok));
  if(ok(last))return {at:last,from:'ESPN last play'};
  return {at:null,from:'Time checked'};
}
