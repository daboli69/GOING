import {setTimeout as pause} from 'node:timers/promises';
import {teamCode} from '../site/market-watch-data.mjs';
import {nbaBookPlayer,nbaCoreProps,nbaQuotePrice,nbaVendor} from '../site/nba-sportsbooks.mjs';

export const nbaPropPath='/v2/odds/player_props';
export const nbaAuditCriteria=Object.freeze({days:2,busyGames:8,minSides:30,coverage:.9,exact:.95,
  fresh:.9,maxQuoteAge:5*60000,maxCaptureGap:120000,maxTipGap:5*60000});
const iso=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT/.test(value)&&Number.isFinite(Date.parse(value));
const team=value=>teamCode('nba',value);
const id=value=>Number.isSafeInteger(value)&&value>0;
const marketName=value=>typeof value==='string'&&/^[a-z][a-z0-9_]{0,79}$/.test(value);
const lineNumber=value=>/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(String(value??''))?Number(value):null;
const fullGame=new Set([...Object.keys(nbaCoreProps),'double_double','triple_double','steals','blocks',
  'points_assists','points_rebounds','rebounds_assists','points_rebounds_assists']);
export const matchPeriod=type=>type.match(/_(\d+q|\d+h|first\d+min)$/)?.[1]||(fullGame.has(type)?'game':'unknown');
const key=({date,gameId,team,player,market,period,line,side})=>
  JSON.stringify([date,String(gameId),team,nbaBookPlayer(player),market,period,line,side]);
const group=({book,market,period,kind})=>[book,market,period,kind].join('|');
const passesDay=d=>d.reference>=nbaAuditCriteria.minSides&&d.matched/d.reference>=nbaAuditCriteria.coverage&&
  d.exact/d.matched>=nbaAuditCriteria.exact&&d.fresh/d.matched>=nbaAuditCriteria.fresh;

export function nbaBdlReader(token,{read=fetch,spacing=12500}={}){
  let next=0;
  return async (path,params={})=>{
    if(!token)return {status:'missing-secret'};
    if(!/^\/(?:nba\/)?v[12]\/[a-z0-9_/]+$/.test(path))throw new Error('Invalid NBA provider endpoint');
    const url=new URL(path,'https://api.balldontlie.io');
    for(const [k,v] of Object.entries(params))
      for(const value of Array.isArray(v)?v:[v])url.searchParams.append(k,String(value));
    const scheduled=Math.max(next,Date.now());
    next=scheduled+spacing;
    await pause(Math.max(0,scheduled-Date.now()));
    try{
      const response=await read(url,{headers:{Authorization:token,Accept:'application/json'},redirect:'error',
        signal:AbortSignal.timeout(15000)});
      const observedAt=new Date().toISOString();
      if(!response.ok){
        if(response.status===429){
          const retry=response.headers.get('retry-after');
          const delay=/^\d+$/.test(retry||'')?Number(retry)*1000:Date.parse(retry)-Date.now();
          next=Math.max(next,Date.now()+(delay>=0?Math.min(delay,120000):60000));
        }
        return {status:response.status,observedAt};
      }
      const body=await response.json();
      if(!body||typeof body!=='object'||!('data' in body))return {status:'invalid-response',observedAt};
      return {status:200,observedAt,data:body.data,more:body.meta?.next_cursor??null};
    }catch{return {status:'request-failed',observedAt:new Date().toISOString()};}
  };
}

export function matchNbaGame(row,games){
  if(!id(row?.id)||!iso(row.datetime))return null;
  const start=Date.parse(row.datetime);
  const a=team(row.visitor_team?.abbreviation), h=team(row.home_team?.abbreviation);
  if(!a||!h)return null;
  const matches=games.filter(g=>team(g.a)===a&&team(g.h)===h&&
    Math.abs(Date.parse(g.iso)-start)<=nbaAuditCriteria.maxTipGap);
  return matches.length===1?matches[0]:null;
}

export function normalizeNbaBdlOffers(rows,game,players,observedAt,{opening=false}={}){
  const offers=[], rejected={};
  const fail=reason=>{rejected[reason]=(rejected[reason]||0)+1;};
  for(const row of Array.isArray(rows)?rows:[]){
    if(!Object.hasOwn(nbaVendor,row?.vendor)||!id(row.game_id)||!id(row.player_id)||!marketName(row.prop_type)){
      fail('invalid-identity');continue;
    }
    const line=lineNumber(row.line_value), updatedAt=opening?row.opened_at:row.updated_at;
    if(!Number.isFinite(line)||!iso(updatedAt)){fail('invalid-line-or-timestamp');continue;}
    const kind=row.market?.type;
    const sides=kind==='over_under'?[['over',row.market.over_odds],['under',row.market.under_odds]]:
      kind==='milestone'?[['yes',row.market.odds===undefined?row.market.yes_odds:row.market.odds],
        ['no',row.market.no_odds]]:[];
    const book=nbaVendor[row.vendor], player=players.get(row.player_id);
    const playerTeam=team(player?.team?.abbreviation);
    const name=player?[player.first_name,player.last_name].filter(Boolean).join(' '):'';
    const mapped=game&&[team(game.a),team(game.h)].includes(playerTeam)&&nbaBookPlayer(name);
    let count=0;
    for(const [side,amount] of sides){
      const price=nbaQuotePrice(amount);
      if(price==null)continue;
      count++;
      offers.push({book,market:row.prop_type,period:matchPeriod(row.prop_type),kind,line,side,price,
        playerId:row.player_id,providerGameId:row.game_id,offerId:row.id,updatedAt,observedAt,opening,
        gameId:game?.id??null,date:game?.date??null,tip:game?.iso??null,player:mapped?name:null,
        team:mapped?[game.a,game.h].find(t=>team(t)===playerTeam):null});
    }
    if(!count)fail('unrecognized-market-or-price');
  }
  return {offers,rejected};
}

export function compareNbaOffers(provider,reference,slates){
  const refs=new Map(), prices=new Map(), groups=new Map(), rows=[];
  const slateCount=new Map(slates.map(s=>[s.date,s.games]));
  const sample=(offer,date)=>{
    const k=group(offer);
    if(!groups.has(k))groups.set(k,{book:offer.book,market:offer.market,period:offer.period,kind:offer.kind,days:{}});
    return groups.get(k).days[date]??={reference:0,matched:0,exact:0,fresh:0,provider:0};
  };
  const add=(map,k,row)=>map.set(k,[...(map.get(k)||[]),row]);
  for(const p of provider){
    if(p.opening||!p.date)continue;
    sample(p,p.date).provider++;
    if(p.player&&p.team&&p.gameId!=null)add(prices,group(p)+key(p),p);
  }
  for(const ref of reference){
    const observed=Date.parse(ref.observedAt), tip=Date.parse(ref.tip);
    if(!slateCount.has(ref.date)||!(observed<tip)||!ref.player||!ref.team||
      nbaQuotePrice(ref.price)==null||!['main','milestone','unknown','alternate'].includes(ref.lineKind))continue;
    add(refs,group(ref)+key(ref),ref);
  }
  for(const [k,entries] of refs){
    const [ref]=entries, m=sample(ref,ref.date);
    m.reference++;
    const candidates=prices.get(k)||[];
    const p=candidates.length===1?candidates[0]:null;
    const observed=Date.parse(p?.observedAt), updated=Date.parse(p?.updatedAt);
    const age=observed-updated, gap=Math.abs(observed-Date.parse(ref.observedAt));
    const matched=entries.length===1&&p!=null&&observed<Date.parse(ref.tip)&&gap<=nbaAuditCriteria.maxCaptureGap;
    const exact=matched&&p.price===ref.price, fresh=matched&&age>=0&&age<=nbaAuditCriteria.maxQuoteAge;
    if(matched)m.matched++;
    if(exact)m.exact++;
    if(fresh)m.fresh++;
    rows.push({...ref,providerPrice:p?.price??null,providerObservedAt:p?.observedAt??null,
      providerUpdatedAt:p?.updatedAt??null,providerOfferId:p?.offerId??null,
      matched,exact,fresh,reason:entries.length>1?'duplicate-reference':candidates.length>1?'duplicate-provider':
        !p?'missing-provider':!matched?'timing':!exact?'price':!fresh?'stale':'pass'});
  }
  const coverage=[...groups.values()].map(group=>{
    const qualifying=Object.entries(group.days).filter(([,d])=>passesDay(d)).map(([day])=>day);
    return {...group,qualifying,passed:qualifying.length>=nbaAuditCriteria.days&&
      qualifying.some(day=>slateCount.get(day)>=nbaAuditCriteria.busyGames)};
  });
  return {coverage,rows};
}

export function validatedNbaSnapshot(audit,approval,date,now=Date.now()){
  const approved=new Set((approval?.cohorts||[]).filter(c=>{
    const passed=c.verifiedSlates?.filter(passesDay)||[];
    return passed.some(s=>s.games>=nbaAuditCriteria.busyGames)&&new Set(passed.map(s=>s.date)).size>=nbaAuditCriteria.days&&
      c.settlement==='verified'&&c.period==='game'&&Object.hasOwn(nbaCoreProps,c.market);
  }).map(group));
  const groups=new Map();
  for(const row of audit.rows){
    if(row.date!==date||!row.exact||!row.fresh||!approved.has(group(row))||
      !(Date.parse(row.tip)>now&&Date.parse(row.providerObservedAt)<=now&&now-Date.parse(row.providerObservedAt)<=10*60000)||
      !['main','milestone'].includes(row.lineKind)||!row.a||!row.h||!Object.hasOwn(nbaCoreProps,row.market))continue;
    const id=group(row)+key({...row,side:row.lineKind});
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(row);
  }
  const quotes=[];
  for(const sides of groups.values()){
    const q=sides[0], milestone=q.lineKind==='milestone'?q.line:null;
    if(milestone!=null&&(!Number.isInteger(milestone)||milestone<1))continue;
    const over=sides.find(r=>r.side===(milestone==null?'over':'yes'));
    const under=sides.find(r=>r.side==='under');
    if(!over||milestone==null&&(!under||sides.length!==2)||milestone!=null&&sides.length!==1)continue;
    const stamps=[over,under].filter(Boolean);
    quotes.push({date,gameId:q.gameId,player:q.player,team:q.team,a:q.a,h:q.h,period:q.period,
      market:nbaCoreProps[q.market],line:milestone==null?q.line:milestone-.5,
      milestone:milestone??undefined,lineKind:q.lineKind,over:over.providerPrice,under:under?.providerPrice,
      provider:q.book,source:'BALLDONTLIE',validation:'passed',referenceSource:q.referenceSource,
      capturedAt:stamps.map(s=>s.providerObservedAt).sort()[0],providerUpdatedAt:stamps.map(s=>s.providerUpdatedAt).sort()[0]});
  }
  return {version:1,date,capturedAt:new Date(now).toISOString(),quotes};
}
