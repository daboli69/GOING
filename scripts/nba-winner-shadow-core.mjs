import {createHash} from 'node:crypto';
import {teamCode} from '../site/market-watch-data.mjs';
import {dateAdd,dateKey} from '../site/ui.mjs';
import {teamOf} from './propline.mjs';

export const protocol=Object.freeze({
  id:'nba-winner-equal-weights-2026-12-02-v1',firstSlate:'2026-12-02',
  cutoffMinutes:60,quoteMaxAgeMinutes:90,minGames:200,minSlates:30,
  settlementGraceDays:7,minBrierImprovement:.005,bootstrapDraws:10000,bootstrapSeed:20261202,
  books:['draftkings','fanatics','fanduel','betmgm','caesars'],
  members:['Logistic regression','Random forest','XGBoost','Histogram gradient boosting',
    'RBF support-vector model','MLP neural network'],
  elo:{initial:1500,homeAdvantage:65,k:20,revert:.25,resultLagHours:6}
});
const hour=3600000;
const dayMs=24*hour;
const minute=60000;
const time=x=>typeof x==='number'?x:Date.parse(x);
const iso=x=>new Date(x).toISOString();
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const norm=x=>({NO:'NOP',WSH:'WAS',UTAH:'UTA'}[teamCode('nba',x)]||teamCode('nba',x));
const same=(a,b)=>!!a&&!!b&&norm(a.away)===norm(b.away)&&norm(a.home)===norm(b.home);
const sameGame=(a,b)=>same(a,b)&&Math.abs(time(a.tip)-time(b.tip))<=5*minute;
const prob=p=>typeof p==='number'&&p>=0&&p<=1;
const american=p=>Number.isSafeInteger(p)&&Math.abs(p)>=100;
const implied=p=>p>0?100/(100+p):-p/(100-p);
export const noVig=(home,away)=>american(home)&&american(away)?implied(home)/(implied(home)+implied(away)):null;
export const newTrial=()=>({protocol:protocol.id,eloHistory:{},schedules:{},candidates:{},frozen:{},settlements:{},polls:[],report:null});
const validOrder=(t,cap)=>Number.isFinite(time(t))&&time(t)<=time(cap);
const finalScore=g=>Number.isSafeInteger(g?.hs)&&g.hs>0&&Number.isSafeInteger(g.as)&&g.as>0&&g.hs!==g.as;

// PropLine score row -> the same shape. Its start time moves to the real tip once a game begins, so ESPN's scheduled tip is used
// when ESPN lists the same teams within 45 minutes. A game it cannot place on ESPN's schedule keeps its own time.
export function propLineGame(event,espn,observedAt){
  const away=teamOf('nba',event.away_team),home=teamOf('nba',event.home_team);
  if(!away||!home||!Number.isFinite(time(event.commence_time)))return null;
  const match=espn.filter(g=>same(g,{away,home})&&Math.abs(time(g.tip)-time(event.commence_time))<=45*minute);
  const tip=match.length===1?match[0].tip:event.commence_time,day=dateKey(new Date(tip));
  return {id:'propline:'+event.id,day,tip,away,home,as:event.away_score,hs:event.home_score,season:Number(day.slice(0,4))-(day.slice(5)<'08'),
    cupFinal:false,postseason:match[0]?.seasonType===3,postponed:/postponed|cancel/i.test(event.status),
    status:event.status==='upcoming'?'scheduled':event.status,observedAt};
}
export function propLineMoneylines(events,observedAt){
  return events.flatMap(event=>(event.bookmakers||[]).flatMap(book=>{
    const market=book.markets?.find(m=>m.key==='h2h'&&!m.period&&!m.suspended_at);
    const price=team=>market?.outcomes?.find(o=>teamOf('nba',o.name)===teamOf('nba',team))?.price;
    return market?[{observedAt,record:{id:event.id+':'+book.key,game_id:'propline:'+event.id,vendor:book.key,updated_at:market.last_update,
      moneyline_home_odds:price(event.home_team),moneyline_away_odds:price(event.away_team)}}]:[];
  }));
}
// Finals not in the rating history yet. The first ones came from another provider, under other ids.
export const newFinals=(history,rows)=>{const known=new Set(Object.values(history).map(r=>[r.day,norm(r.away),norm(r.home)].join('|')));
  return rows.filter(r=>!known.has([r.day,norm(r.away),norm(r.home)].join('|')));};

export function espnGame(event){
  const competition=event.competitions?.[0], status=event.status?.type;
  const team=side=>competition?.competitors?.find(c=>c.homeAway===side);
  const a=team('away'),h=team('home'),tip=event.date;
  if(!event.id||!Number.isFinite(time(tip))||!a?.team?.abbreviation||!h?.team?.abbreviation)return null;
  return {id:String(event.id),day:dateKey(new Date(tip)),tip,away:a.team.abbreviation,home:h.team.abbreviation,
    as:Number(a.score),hs:Number(h.score),seasonType:event.season?.type??null,
    postponed:/POSTPONED|CANCELED|CANCELLED/i.test(status?.name||''),
    status:status?.completed&&/^STATUS_FINAL(?:_|$)/.test(status.name)?'final':status?.state};
}

export function frozenForecast(snapshot,g,cutoff){
  const f=snapshot?.data?.games?.[g.id], cap=snapshot?.observedAt, revision=f?.headline;
  const timestamps=[revision?.saved_at,snapshot?.data?.generated_at,snapshot?.committedAt,cap,cutoff];
  if(!f?.has_forecast||f.completed||!sameGame(g,{...f,tip:f.tipoff_utc})||
    !revision?.model_version||!/six-model combined forecast, frozen settings/i.test(revision.p_label||'')||
    !prob(revision.p_home)||!timestamps.slice(0,-1).every((t,i)=>validOrder(t,timestamps[i+1])))return null;
  const members=Object.fromEntries((f.models||[]).map(m=>[m.name,m.p_home]));
  if(f.models?.length!==protocol.members.length||!protocol.members.every(m=>prob(members[m])))return null;
  return {stack:revision.p_home,equal:protocol.members.reduce((sum,m)=>sum+members[m],0)/protocol.members.length,
    members,version:revision.model_version,savedAt:revision.saved_at,generatedAt:snapshot.data.generated_at,
    commit:snapshot.commit,committedAt:snapshot.committedAt,observedAt:cap,forecastTip:f.tipoff_utc};
}

export function marketPairs(rows,game,cutoff){
  const byBook=new Map();
  for(const {record:q,observedAt} of rows){
    if(String(q.game_id)!==game.id||!protocol.books.includes(q.vendor)||!validOrder(q.updated_at,observedAt)||
      !validOrder(observedAt,cutoff)||time(cutoff)-time(q.updated_at)>protocol.quoteMaxAgeMinutes*minute)continue;
    const fair=noVig(q.moneyline_home_odds,q.moneyline_away_odds);
    const prior=byBook.get(q.vendor);
    const candidate={book:q.vendor,providerGameId:game.id,quoteId:q.id,publishedAt:q.updated_at,observedAt,
      home:q.moneyline_home_odds,away:q.moneyline_away_odds,pHome:fair,conflict:false};
    if(!prior||time(q.updated_at)>time(prior.publishedAt))byBook.set(q.vendor,candidate);
    else if(time(q.updated_at)===time(prior.publishedAt)&&(candidate.home!==prior.home||candidate.away!==prior.away))prior.conflict=true;
  }
  return [...byBook.values()].filter(q=>q.pHome!=null&&!q.conflict)
    .map(({conflict,...q})=>q).sort((a,b)=>a.book.localeCompare(b.book));
}

function eloExpected(a,h){
  return 1/(1+10**(-(h-a+protocol.elo.homeAdvantage)/400));
}

export function eloForecast(history,g,asOf){
  const rows=Object.values(history).filter(r=>!r.cupFinal&&!r.postseason&&finalScore(r)&&
    validOrder(r.observedAt,asOf)&&time(r.tip)+protocol.elo.resultLagHours*hour<=time(asOf))
    .sort((a,b)=>time(a.tip)-time(b.tip)||a.id.localeCompare(b.id));
  if(!rows.length||!rows.some(r=>r.season===2025))return null;
  const ratings=new Map(), pending=[];
  const rating=t=>ratings.get(norm(t))??protocol.elo.initial;
  function apply(deadline){
    while(pending.length&&pending[0].available<=deadline){
      const {away,home,delta}=pending.shift();
      ratings.set(norm(away),rating(away)-delta);ratings.set(norm(home),rating(home)+delta);
    }
  }
  let season=null;
  for(const row of rows){
    const at=time(row.tip);
    apply(at);
    if(season!=null&&season!==row.season)
      for(const [club,r] of ratings)ratings.set(club,r+(protocol.elo.initial-r)*protocol.elo.revert);
    season=row.season;
    // Historical seed replay applies the same lag as the retrospective audit. During
    // the trial, actual final observation is an additional availability requirement.
    const available=Math.max(at+protocol.elo.resultLagHours*hour,row.seed?0:time(row.observedAt));
    const delta=protocol.elo.k*(Number(row.hs>row.as)-eloExpected(rating(row.away),rating(row.home)));
    pending.push({available,away:row.away,home:row.home,delta});
    pending.sort((a,b)=>a.available-b.available);
  }
  apply(time(asOf));
  return {pHome:eloExpected(rating(g.away),rating(g.home)),asOf,historyGames:rows.length,
    historyHash:hash(rows.map(r=>[r.id,r.hs,r.as,r.observedAt])),away:rating(g.away),home:rating(g.home)};
}

function recordSchedules(state,events,observedAt){
  for(const g of events){
    if(g.day<protocol.firstSlate||g.seasonType!==2)continue;
    const revisions=state.schedules[g.id]??=[];
    const version=hash([g.id,g.day,g.tip,norm(g.away),norm(g.home),g.postponed]);
    if(revisions.at(-1)?.version!==version)revisions.push({version,observedAt,id:g.id,day:g.day,
      tip:g.tip,away:g.away,home:g.home,postponed:g.postponed});
  }
}

function signOff(state,g,finals,at){
  if(state.settlements[g.id])return;
  const frozen=state.frozen[g.id];
  if(!frozen)return;
  const changed=g.postponed||frozen.schedule.version!==g.version||finals?.bdl?.cupFinal;
  if(changed){
    state.settlements[g.id]={status:'excluded_schedule_changed',signedOffAt:at,scheduleVersion:g.version};
    return;
  }
  if(finals?.conflict&&time(at)-time(g.tip)<protocol.settlementGraceDays*dayMs)return;
  const {espn,bdl}=finals||{};
  if(espn&&bdl&&sameGame(g,espn)&&sameGame(g,bdl)&&espn.status==='final'&&bdl.status==='final'&&
    finalScore(espn)&&finalScore(bdl)&&espn.hs===bdl.hs&&espn.as===bdl.as){
    state.settlements[g.id]={status:'agreed_final',tip:g.tip,homeScore:bdl.hs,awayScore:bdl.as,homeWin:Number(bdl.hs>bdl.as),
      signedOffAt:at,espn:{id:espn.id,observedAt:espn.observedAt},balldontlie:{id:bdl.id,observedAt:bdl.observedAt}};
  }else if(time(at)-time(g.tip)>=protocol.settlementGraceDays*dayMs)
    state.settlements[g.id]={status:finals?.conflict?'excluded_final_disagreement':'excluded_final_unavailable',signedOffAt:at};
}

export function updateTrial(state,input){
  if(state.protocol!==protocol.id)throw new Error('Shadow protocol mismatch');
  if(state.report)return state;
  const at=input.observedAt;
  if(!Number.isFinite(time(at)))throw new Error('Capture time is required');
  const espnById=new Map(input.espn.map(g=>[g.id,g]));
  recordSchedules(state,input.espn,at);
  for(const row of input.history??[]){
    if(finalScore(row)&&row.status==='final'&&validOrder(row.observedAt,at)&&!state.eloHistory[row.id])
      state.eloHistory[row.id]=row;
  }
  for(const [id,revisions] of Object.entries(state.schedules)){
    const g=revisions.at(-1), due=iso(time(g.tip)-protocol.cutoffMinutes*minute);
    const matches=input.bdl.filter(r=>sameGame(g,r));
    const bdl=matches.length===1?matches[0]:null,espn=espnById.get(id);
    if(!state.frozen[id]){
      let draft=state.candidates[id];
      if(draft?.version!==g.version)draft=null;
      if(validOrder(at,due)&&!g.postponed&&espn?.status==='pre'&&!bdl?.cupFinal){
        draft??={version:g.version};
        const forecast=frozenForecast(input.forecast,g,due);
        if(forecast)draft.forecast=forecast;
        if(bdl&&!bdl.postponed&&['scheduled','pre','pregame'].includes(bdl.status)){
          const previous=(draft.quotes||[]).filter(q=>q.providerGameId===bdl.id);
          const joined=[...previous.map(q=>({observedAt:q.observedAt,record:{game_id:q.providerGameId,
            id:q.quoteId,vendor:q.book,updated_at:q.publishedAt,moneyline_home_odds:q.home,moneyline_away_odds:q.away}})),...input.quotes];
          draft.quotes=marketPairs(joined,bdl,due);
        }
        draft.elo=eloForecast(state.eloHistory,g,at)??draft.elo;
        state.candidates[id]=draft;
      }
      if(time(at)>=time(due)||g.postponed){
        const missing=[];
        if(g.postponed)missing.push('schedule_postponed');
        if(bdl?.cupFinal)missing.push('nba_cup_final');
        if(!draft?.forecast)missing.push(input.feedStatus.forecast==='ok'?'forecast_unavailable_at_cutoff':'forecast_feed_unavailable');
        if(!draft?.quotes?.length)missing.push(['ok','no_game_in_quote_window'].includes(input.feedStatus.odds)?'no_eligible_paired_quote_at_cutoff':'market_feed_unavailable');
        if(!draft?.elo)missing.push('elo_unavailable_at_cutoff');
        if(!validOrder(g.observedAt,due))missing.push('schedule_first_seen_after_cutoff');
        state.frozen[id]={id,schedule:g,cutoff:due,sealedAt:at,
          forecast:draft?.forecast??null,quotes:draft?.quotes??[],elo:draft?.elo??null,missing};
        delete state.candidates[id];
      }
    }
    signOff(state,g,{espn,bdl,conflict:espn?.status==='final'&&bdl?.status==='final'&&
      (espn.hs!==bdl.hs||espn.as!==bdl.as)},at);
  }
  state.polls.push({at,feedStatus:input.feedStatus,confirmedSlates:input.confirmedSlates??[],scheduled:input.espn.length});
  state.report=evaluateWhenReady(state,at);
  return state;
}

function pairedLoss(p,y){
  const clipped=Math.max(1e-6,Math.min(1-1e-6,p));
  return {brier:(p-y)**2,logLoss:-(y*Math.log(clipped)+(1-y)*Math.log1p(-clipped))};
}

const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function median(a){
  const b=a.slice().sort((x,y)=>x-y), mid=Math.floor(b.length/2);
  return b.length%2?b[mid]:(b[mid-1]+b[mid])/2;
}

function interval(items){
  const bySlate=new Map();
  for(const {day,value} of items){
    const row=bySlate.get(day)??{sum:0,n:0};
    row.sum+=value;row.n++;bySlate.set(day,row);
  }
  const slates=[...bySlate.values()];
  if(slates.length<3)return null;
  let seed=protocol.bootstrapSeed;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const draws=Array.from({length:protocol.bootstrapDraws},()=>{
    let sum=0,n=0;
    for(let i=0;i<slates.length;i++){
      const slate=slates[Math.floor(random()*slates.length)];
      sum+=slate.sum;n+=slate.n;
    }
    return sum/n;
  }).sort((a,b)=>a-b);
  return [.025,.975].map(p=>draws[Math.floor((draws.length-1)*p)]);
}

export function evaluateWhenReady(state,at){
  if(state.report)return state.report;
  const schedules=Object.values(state.schedules).map(r=>r.at(-1));
  const days=[...new Set(schedules.map(r=>r.day))].sort();
  const confirmed=new Set(state.polls.flatMap(p=>p.confirmedSlates??[]));
  const selected=[];
  let calendar=protocol.firstSlate;
  for(const day of days){
    for(;calendar<=day;calendar=dateAdd(calendar,1))if(!confirmed.has(calendar))return null;
    const games=schedules.filter(g=>g.day===day).sort((a,b)=>time(a.tip)-time(b.tip)||a.id.localeCompare(b.id));
    if(games.some(g=>!state.frozen[g.id]||!state.frozen[g.id].missing.length&&!state.settlements[g.id]))return null;
    for(const g of games){
      const f=state.frozen[g.id],result=state.settlements[g.id];
      if(!f.missing.length&&result?.status==='agreed_final'){
        selected.push({id:g.id,day,y:result.homeWin,stack:f.forecast.stack,equal:f.forecast.equal,
          market:median(f.quotes.map(q=>q.pHome)),elo:f.elo.pHome});
      }
    }
    const slates=new Set(selected.map(g=>g.day)).size;
    if(selected.length<protocol.minGames||slates<protocol.minSlates)continue;
    const metrics={};
    for(const model of ['stack','equal','market','elo']){
      const tally=selected.map(g=>({...g,loss:pairedLoss(g[model],g.y),baseline:pairedLoss(g.stack,g.y)}));
      const scores=Object.fromEntries(['brier','logLoss'].map(k=>[k,{
        score:mean(tally.map(g=>g.loss[k])),delta:mean(tally.map(g=>g.loss[k]-g.baseline[k])),
        ci95:interval(tally.map(g=>({day:g.day,value:g.loss[k]-g.baseline[k]})))
      }]));
      const high=tally.filter(g=>Math.max(g[model],1-g[model])>=.7);
      const wins=high.map(g=>Number((g[model]>=.5)===Boolean(g.y)));
      const confidences=high.map(g=>Math.max(g[model],1-g[model]));
      metrics[model]={...scores,calibration70:{games:high.length,slates:new Set(high.map(g=>g.day)).size,
        meanPredicted:high.length?mean(confidences):null,observed:high.length?mean(wins):null,
        gapCI95:interval(high.map((g,i)=>({day:g.day,value:confidences[i]-wins[i]})))}};
    }
    const equal=metrics.equal;
    return {protocol:protocol.id,evaluatedAt:at,firstSlate:selected[0].day,lastSlate:day,games:selected.length,slates,
      rowIds:selected.map(g=>g.id),metrics,
      equalPasses:equal.brier.delta<=-protocol.minBrierImprovement&&equal.brier.ci95[1]<0&&equal.logLoss.ci95[1]<0};
  }
  return null;
}

export function trialProgress(state){
  const frozen=Object.values(state.frozen), matched=frozen.filter(g=>!g.missing.length&&state.settlements[g.id]?.status==='agreed_final');
  const missing={};
  for(const g of frozen)for(const reason of g.missing)missing[reason]=(missing[reason]??0)+1;
  const outcomes={};
  for(const {status} of Object.values(state.settlements))outcomes[status]=(outcomes[status]??0)+1;
  return {protocol:protocol.id,knownGames:Object.keys(state.schedules).length,polls:state.polls.length,
    sealed:frozen.length,matched:matched.length,matchedSlates:new Set(matched.map(g=>g.schedule.day)).size,
    missing,outcomes,completed:!!state.report,lastPoll:state.polls.at(-1)??null};
}
