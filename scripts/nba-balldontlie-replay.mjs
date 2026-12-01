import {nbaBookPlayer} from '../site/nba-sportsbooks.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {matchNbaGame,normalizeNbaBdlOffers} from './nba-balldontlie.mjs';

const fields={pts:'points',reb:'reboundsTotal',ast:'assists',fg3m:'threePointersMade',stl:'steals',blk:'blocks'};
const markets={points:['pts'],rebounds:['reb'],assists:['ast'],threes:['fg3m'],steals:['stl'],blocks:['blk'],
  points_rebounds:['pts','reb'],points_assists:['pts','ast'],rebounds_assists:['reb','ast'],
  points_rebounds_assists:['pts','reb','ast']};
const team=t=>teamCode('nba',t);
const person=(team,name)=>[team,nbaBookPlayer(name)].join('|');
const list=data=>Array.isArray(data)?data:[];
const number=value=>Number.isFinite(value)?value:null;
const participated=p=>{
  const minutes=p.statistics?.minutes;
  return typeof minutes==='string'&&/^(?:\d+:\d\d|PT(?:\d+M)?(?:\d+(?:\.\d+)?S)?)$/.test(minutes)&&/[1-9]/.test(minutes);
};

async function nbaPage(path,read){
  try{
    const r=await read(new URL(path,'https://www.nba.com'),{signal:AbortSignal.timeout(12000)});
    if(!r.ok)return {status:r.status};
    const html=await r.text();
    const state=JSON.parse(html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1]||'null');
    return {status:state?.props?.pageProps?200:'missing-nba-page-data',data:state?.props?.pageProps};
  }catch{return {status:'nba-page-unavailable'};}
}

export function officialPropResult(offer,player){
  if(!player||!participated(player)||offer.period!=='game')return null;
  const achieved=key=>number(player.statistics?.[fields[key]]);
  if(Object.hasOwn(markets,offer.market)){
    const values=markets[offer.market].map(achieved);
    if(values.includes(null))return null;
    return values.reduce((a,b)=>a+b,0);
  }
  if(['double_double','triple_double'].includes(offer.market)){
    const values=['pts','reb','ast','stl','blk'].map(achieved);
    if(values.includes(null))return null;
    return Number(values.filter(x=>x>=10).length>=(offer.market==='double_double'?2:3));
  }
  return null;
}

export function openingResult(offer,player){
  if(!offer.opening||!(Date.parse(offer.updatedAt)<Date.parse(offer.tip)))return {status:'opening-not-pregame'};
  const actual=officialPropResult(offer,player);
  if(actual===null)return {status:'no-verified-outcome'};
  if(offer.kind==='milestone'&&['double_double','triple_double'].includes(offer.market)&&
    [.5,1].includes(offer.line)&&['yes','no'].includes(offer.side))
    return {value:actual,status:(actual===1)===(offer.side==='yes')?'hit':'miss'};
  if(offer.kind==='milestone'&&['yes','no'].includes(offer.side)&&Number.isInteger(offer.line)&&offer.line>=1){
    if(['double_double','triple_double'].includes(offer.market))return {status:'unknown-rules'};
    return {value:actual,status:(actual>=offer.line)===(offer.side==='yes')?'hit':'miss'};
  }
  if(offer.kind==='over_under'&&['over','under'].includes(offer.side))
    return {value:actual,status:actual===offer.line?'push':(actual>offer.line)===(offer.side==='over')?'hit':'miss'};
  return {status:'unknown-rules'};
}

export function gradeOpeningSnapshot(snapshots){
  return snapshots.flatMap(({offers,players})=>{
    const officialPlayers=new Map(players), duplicates=new Map();
    const identity=o=>[o.book,o.playerId,o.market,o.period,o.kind,o.line,o.side].join('|');
    for(const offer of offers)duplicates.set(identity(offer),(duplicates.get(identity(offer))||0)+1);
    return offers.map(offer=>{
      const matched=officialPlayers.get(person(offer.team,offer.player));
      const result=duplicates.get(identity(offer))>1?{status:'ambiguous-opening'}:openingResult(offer,matched);
      return {...offer,...result,nbaPlayerId:matched?.personId??null};
    });
  });
}

// Uses final NBA records as outcomes. Player identity is based on the dated BDL game
// box, so a player's current team never changes the historical join.
export async function replayNbaOpening({dates,bdl,read=fetch,maxGames=6}){
  const lookup=await bdl('/nba/v1/games',{'dates[]':dates,per_page:100});
  const summary=[], snapshots=[], spotChecks=[];
  let count=0;
  for(const date of dates){
    if(count>=maxGames)break;
    const index=await nbaPage('/games?date='+date,read);
    const cards=list(index.data?.gameCardFeed?.modules).flatMap(m=>list(m.cards).map(c=>c.cardData));
    const games=[...new Map(cards.filter(g=>g?.gameStatus===3&&/^\d{10}$/.test(g.gameId))
      .map(g=>[g.gameId,{id:g.gameId,date,iso:g.gameTimeUtc,a:team(g.awayTeam?.teamTricode),h:team(g.homeTeam?.teamTricode)}])).values()];
    const bdlBox=await bdl('/nba/v1/box_scores',{date});
    const pairs=list(lookup.data).filter(g=>g.date===date).flatMap(raw=>{
      const game=matchNbaGame(raw,games);
      return game?[{raw,game}]:[];
    }).slice(0,Math.min(3,maxGames-count));
    count+=pairs.length;
    summary.push({date,schedule:index.status,providerGames:lookup.status,providerBox:bdlBox.status,
      officialFinals:games.length,matchedGames:pairs.length});
    for(const {raw,game} of pairs){
      const [official,open]=await Promise.all([
        nbaPage('/game/'+game.a.toLowerCase()+'-vs-'+game.h.toLowerCase()+'-'+game.id+'/box-score',read),
        bdl('/nba/v2/odds/player_props/opening',{game_id:raw.id,'vendors[]':['draftkings','fanatics']})
      ]);
      const final=official.data?.game;
      const box=list(bdlBox.data).filter(b=>team(b.home_team?.abbreviation)===game.h&&
        team(b.visitor_team?.abbreviation)===game.a);
      const officialPlayers=new Map(), providerPlayers=new Map();
      if(final?.gameId===game.id&&final.gameStatus===3)
        for(const t of [final.awayTeam,final.homeTeam])
          for(const p of list(t?.players)){
            const key=person(team(t.teamTricode),p.firstName+' '+p.familyName);
            const statistics=Object.fromEntries(['minutes',...Object.values(fields)].map(k=>[k,p.statistics?.[k]]));
            officialPlayers.set(key,officialPlayers.has(key)?null:{personId:p.personId,statistics});
          }
      if(box.length===1)for(const t of [box[0].visitor_team,box[0].home_team])
        for(const p of list(t?.players)){
          if(!Number.isInteger(p.player?.id))continue;
          const code=team(t.abbreviation), name=p.player.first_name+' '+p.player.last_name;
          const actual=officialPlayers.get(person(code,name));
          providerPlayers.set(p.player.id,{...p.player,team:{abbreviation:code}});
          if(!actual||!participated(actual))continue;
          for(const [field,nbaField] of Object.entries(fields)){
            const bdlValue=number(p[field]), nbaValue=number(actual.statistics?.[nbaField]);
            if(bdlValue!==null&&nbaValue!==null)spotChecks.push({date,nbaGameId:game.id,player:name,team:code,
              field,bdl:bdlValue,nba:nbaValue,match:bdlValue===nbaValue});
          }
        }
      const {offers,rejected}=normalizeNbaBdlOffers(open.data,game,providerPlayers,open.observedAt,{opening:true});
      snapshots.push({game,offers,players:[...officialPlayers]});
      summary.push({date,nbaGameId:game.id,providerGameId:raw.id,official:official.status,opening:open.status,
        openingOffers:offers.length,rejected});
    }
  }
  return {summary,spotChecks,snapshots,rows:gradeOpeningSnapshot(snapshots)};
}
