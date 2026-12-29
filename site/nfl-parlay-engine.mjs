// GOING LONG Suggested Parlays: which priced NFL player props qualify for a ticket, and how they rank.
// Same premise as GOING UP: hard checks remove a leg (the first failed check is its cut), and the legs that pass are
// scored on hit rates, matchup, value against the price, and context. nfl.mjs builds the rows from the play-by-play
// archive, snap counts, coverage and Next Gen stats, schedule lines, the ensemble model, injuries, weather and prices.
//
// The ten steps, in order:
//  1 Rules: leg count, stat types, sides, one leg per game, exclusions (parlay-ui.mjs).
//  2 Game screen: spread, total, game script; wind or rain removes passing-game Overs outdoors; domes noted.
//  3 Role edge: the player's role (slot or outside WR, TE, receiving or rushing RB, QB) against what this defense allows
//    to that role, per play and adjusted for the offenses it has faced. Man and zone splits are not public.
//  4 The defense must rank in the weak third against that role (the strong third for an Under).
//  5 Line vs projection: recent average (last 5) blended with a usage projection (targets x yards per target, ...).
//  6 Hit rate on the last 8, home or away split, reads; a hit rate that conflicts with the role edge removes the leg.
//  7 Volume props (receptions, attempts, completions) use what the defense allows to the position, plus snap share.
//  8 Context: QB, WR1, offensive line and starting cornerbacks out, teammate-out splits, pace, pass rate over expected,
//    red-zone share, rest and weather.
//  9 Build: one leg per game, a mix of stats, optional correlated same-game stacks, negative-correlation warnings.
// 10 Price: hit rates shrink toward 50% harder than GOING UP (8 wins and 8 losses added; touchdown props shrink toward
//    their price instead, since a fair TD chance is rarely near 50%), and touchdown legs are limited.
import {implied,mean} from './math.mjs';
import {HOLD,legFair,quoteHold} from './market-chance.mjs';
import {buildMixedTicket,clamp,favorable,format,isAnytimeTdNo,legKey,percent,record,signed} from './parlay-core.mjs';

export const yardMarkets=new Set(['Receiving','Rushing','Passing']);
export const volumeMarkets=new Set(['Receptions','Rush Attempts','Pass Attempts','Completions']);
export const tdMarkets=new Set(['Anytime TD','First TD']);
export const passingGame=new Set(['Receiving','Passing','Receptions','Pass Attempts','Completions']);
const rushingGame=new Set(['Rushing','Rush Attempts']);
const qbMarkets=new Set(['Passing','Pass Attempts','Completions']);
const catchMarkets=new Set(['Receiving','Receptions']);
export const markets=['Receiving','Receptions','Rushing','Rush Attempts','Passing','Pass Attempts','Completions','Anytime TD','First TD'];
export const weights={form:4,matchup:3,line:2,context:1.5,mix:1};
export const PRIOR=8;
// First TD is off by default: no player scores first often enough to clear the hit-rate floor.
export const defaults={legs:4,stats:markets.filter(m=>m!=='First TD'),side:'Both',hit:60,sample:4,spread:10,total:0,tdMax:1,
  minOdds:1.01,maxOdds:101,perGame:true,stacks:false,weather:true,plusAttempts:false,skipTickets:true,players:[],games:[],weights};

const done=g=>['FINAL','OFF','LIVE','CRIT'].includes(g.status)||g.sa!=null&&g.sh!=null;
const rankText=r=>r.rank+'/'+r.total;
// Wins and losses added before dividing: small NFL samples move toward 50% faster than GOING UP's.
// Touchdown props are yes/no bets whose fair chance is often far from 50%, so they shrink toward the price instead.
export const shrunk=(s,prior=PRIOR,toward=.5)=>s?.n==null?null:(s.hits+2*prior*toward)/(s.n+2*prior);
// Bad passing weather: the conditions that cut passing production in the weather study (research/nfl-weather):
// sustained wind 15+ mph, a 50%+ rain chance in the game window, measurable rain or snow.
export const badWeather=w=>!!w&&w.roof!=='dome'&&w.roof!=='retractable'&&((w.windAvg??w.wind??0)>=15||(w.rain??0)>=.1||
  (w.maxRainChance??w.rainChance??0)>=50&&(w.low??w.temp??99)>34||(w.snow??0)>0);

function splitForm(games,value,home){
  return {season:games.map(value),last8:games.slice(-8).map(value),last5:games.slice(-5).map(value),
    venue:games.filter(g=>g.home===home).map(value),
    home:games.filter(g=>g.home).map(value),away:games.filter(g=>!g.home).map(value)};
}

export function assess(row,side,cfg,context){
  const {quote,player,game,stat}=row;
  const comparable=row.replacement?.games||[];
  const minRoleGames=Math.max(4,cfg.sample), materialShift=row.workload?.materialShift===true;
  const useComparable=materialShift||comparable.length>=minRoleGames;
  const qb=row.quarterback, qbSplit=qb?.changed&&catchMarkets.has(stat);
  const qbGames=qbSplit?qb.form||[]:[];
  const qbValue=stat==='Receiving'?'yards':'catches';
  const priorStarts=row.qbRush?.returning?row.qbRush.games:null;
  const injuryForm=!qbSplit&&!priorStarts&&!useComparable&&row.absenceGames?.length>=minRoleGames;
  const form=qbSplit?splitForm(qbGames,g=>g[qbValue],row.home):
    priorStarts?splitForm(priorStarts,g=>g.rush[stat==='Rushing'?1:0],row.home):
    injuryForm?splitForm(row.absenceGames,g=>g.value,row.home):useComparable?splitForm(comparable,g=>g.value,row.home):row.form;
  const reads=qbSplit||priorStarts||injuryForm?[mean(form.last5),mean(form.last8),mean(form.venue),row.projection]
    .filter(x=>x!=null):useComparable?[mean(form.last5),mean(form.last8),mean(form.season),mean(form.venue),row.projection,row.replacement?.opponentAverage]
    .filter(x=>x!=null):row.reads;
  const snaps=useComparable?mean(comparable,g=>g.snaps):row.snaps;
  const over=side==='Over', direction=over?1:-1, yards=yardMarkets.has(stat), volume=volumeMarkets.has(stat), td=tdMarkets.has(stat);
  const price=quote[over?'over':'under'], prob=implied(price);
  const other=quote[over?'under':'over']??(over?quote.otherSide:null);
  const leg={date:row.date,game:String(game.id),tip:game.iso,player:player.id,name:player.name,pos:player.pos,
    team:player.team,opp:row.opp,stat,side,line:quote.line,price,provider:quote.provider,
    alternate:!!quote.alternate,referenceLine:quote.referenceLine??null,
    capturedAt:quote.capturedAt||null,reasons:[],flags:[],score:0};
  const checks={};
  const check=(rule,reason)=>{checks[rule]=reason;};
  // Evidence by category for the page: say() also keeps the flat reasons list, warn() the flags; against() is page-only.
  const ev={form:[],matchup:[],lineup:[],projection:[],context:[]};
  const say=(cat,text,tone=1)=>{leg.reasons.push(text);ev[cat].push({text,tone});};
  const warn=(cat,text)=>{leg.flags.push(text);ev[cat].push({text,tone:-1});};
  const against=(cat,text)=>ev[cat].push({text,tone:-1});
  const overlap=context.taken.has(legKey(leg));
  const start=Date.parse(game.iso);
  if(overlap)leg.flags.push('On an existing ticket');

  // 1 and 2: rules, price and the game screen.
  check('Kickoff',done(game)||!Number.isFinite(start)||start<=context.now?'Game already started or kickoff time missing':null);
  check('Exclusions',cfg.games.includes(leg.game)?'Excluded matchup':cfg.players.includes(leg.player)?'Excluded player':
    cfg.skipTickets&&overlap?'Existing tickets':null);
  check('Quote',!Number.isFinite(leg.line)||!prob||!leg.provider?'No price for selected side':null);
  const hold=quoteHold(price,other), plus=Number(price)>=100;
  if(hold>HOLD.warn&&hold<=HOLD.max)warn('projection','Wide margin: the two sides cost '+percent(hold)+' too much together');
  if(plus&&!td)warn('projection','Plus money: these legs have won less often than their price');
  check('Odds range',1/prob<cfg.minOdds||1/prob>cfg.maxOdds?'Odds range':null);
  check('Spread',row.spread==null?'Spread unavailable':row.spread>cfg.spread?'Maximum spread':null);
  check('Total',row.total==null?'Game total unavailable':row.total<cfg.total?'Minimum total':null);
  const w=row.weather;
  if(passingGame.has(stat)){
    check('Weather',cfg.weather&&over&&badWeather(w)?'Wind or rain':null);
    if(badWeather(w))warn('context','Forecast '+[w.wind!=null?w.wind+' mph wind':'',w.rain?w.rain+' in rain':''].filter(Boolean).join(', '));
  }
  check('Availability',row.out?(row.inactive?'Confirmed inactive':'Player listed out'):null);
  if(qbSplit){
    const minPairGames=materialShift?minRoleGames:2;
    check('Quarterback',qb.uncertain?'Expected quarterback uncertain':qbGames.length<minPairGames?
      'Too few comparable games with the expected quarterback':null);
    if(qb.name)say('lineup',qb.name+' · '+qb.source,0);
    const matchup=record((qb.comparisons||[]).map(g=>g.value),leg.line,side);
    check('Quarterback vs similar defenses',matchup.n>=3&&matchup.rate<=1/3?'Same-QB results vs similar defenses conflict':null);
    if(matchup.n)say('matchup',matchup.hits+'/'+matchup.n+' with '+qb.name+' vs similar defenses',matchup.rate>=.5?1:-1);
  }
  if(qb?.changed&&player.pos==='QB'){
    check('Quarterback',qb.uncertain?'Expected quarterback uncertain':qb.id!==player.id?'Player is not the expected starting QB':null);
    if(!checks.Quarterback)say('lineup',qb.name+' expected to start · '+qb.source,0);
  }
  if(priorStarts){
    check('QB starts',priorStarts.length<cfg.sample?'Too few prior starts with a starting workload':null);
    if(priorStarts.length)say('form',priorStarts.length+' prior starts · '+format(row.qbRush.attempts)+
      ' carries · '+format(row.qbRush.yards)+' rushing yards per start');
  }
  if(row.status){
    warn('lineup',row.status+(row.inactivesPosted?' · check final status':': re-check after inactives'));
    if(!row.inactivesPosted&&Number.isFinite(start)&&start-context.now<=90*60000)warn('lineup','Game-day inactives pending');
  }
  if(!row.injuryReport)warn('lineup','Injury report unavailable');
  const captured=Date.parse(leg.capturedAt);
  if(!Number.isFinite(captured)||captured>context.now)leg.flags.push('Quote time unknown');
  else if(context.now-captured>90*60000)leg.flags.push('Stale quote');
  check('Quote freshness',!Number.isFinite(captured)||captured>context.now||context.now-captured>120*60000?
    'Quote older than two hours or untimestamped':null);
  const last8=record(form.last8,leg.line,side), season=record(form.season,leg.line,side), venue=record(form.venue,leg.line,side);
  const limitedRole=materialShift&&season.n<minRoleGames;
  check('Comparable workload',limitedRole?'Too few comparable workload games':null);
  check('Games played',!materialShift&&!priorStarts&&row.form.season.length<cfg.sample?'Too few games played':null);

  // 3 and 4: role edge, and the defense must be weak (or strong for an Under) against that role.
  let matchup=0;
  const d=row.defense;
  if(d?.rank){
    check('Defense vs role',favorable(d.rank,over)?null:'Defense rank vs role');
    if(favorable(d.rank,over)){
      matchup=1+clamp(direction*(d.value-d.league)/Math.max(Math.abs(d.league),d.scale||1),0,1);
      // The yards-per-game rank is the one the Matchup Map shows. When it says the opposite, say so instead of calling this support.
      const split=d.perGame&&!favorable(d.perGame,over);
      (split?warn:say)('matchup',row.opp+' ranks '+rankText(d.rank)+' vs '+d.role+' ('+d.label+')'+(split?', but '+rankText(d.perGame)+' by its total a game':''));
    }else against('matchup',row.opp+' ranks '+rankText(d.rank)+' vs '+d.role+' ('+d.label+')');
  }else check('Defense vs role','Defense sample vs role');

  // 5: line against the projection.
  let gap=null;
  if(!td){
    check('Projection',row.projection==null?'Projection unavailable':null);
    if(row.projection!=null){
      gap=direction*(row.projection-leg.line);
      check('Line vs projection',gap<0?'Line vs projection':null);
      if(gap<0)against('projection','Line '+leg.line+' vs projection '+format(row.projection));
      if(gap>=0)say('projection','Line '+leg.line+' vs projection '+format(row.projection)+
        (priorStarts?' (prior-start average '+format(mean(form.season))+')':
        useComparable?(form.last5.length?' (role L5 '+format(mean(form.last5))+')':''):
          ' (L5 '+format(row.recentAvg)+(row.usage!=null?', usage '+format(row.usage):'')+')'));
    }
  }

  // 6: hit rates on the last 8, venue, reads, and agreement with the role edge.
  if(!checks['Games played']&&!limitedRole)check('Hit rate',last8.rate==null||last8.rate<cfg.hit/100?'Last 8 hit rate':null);
  if(last8.n)say('form',(over?'Went over ':'Stayed under ')+leg.line+' in '+last8.hits+' of '+last8.n+(qbSplit?' with '+qb.name:
    priorStarts?' prior starts':injuryForm?' (verified games with the teammate out)':useComparable?' (recent comparable games)':' (last 8)'));
  if(venue.n>=3){
    check('Venue split',venue.rate<.5?'Home or away split':null);
    if(checks['Venue split'])against('form',(row.home?'Home':'Away')+' '+percent(venue.rate)+' ('+venue.hits+'/'+venue.n+')');
    else say('form',(row.home?'Home':'Away')+' '+percent(venue.rate)+' ('+venue.hits+'/'+venue.n+')');
  }
  if(!td&&reads.length){
    const forSide=reads.filter(x=>direction*(x-leg.line)>0).length, against=reads.filter(x=>direction*(x-leg.line)<0).length;
    check('Reads',against>forSide?'Reads favor the other side':null);
    leg.readsFor=forSide;leg.readsAgainst=against;
  }
  if(d?.rank&&favorable(d.rank,over))check('Hit rate vs role',last8.rate!=null&&last8.rate<.5?'Hit rate conflicts with role edge':null);

  // 10: value after shrinking toward 50%.
  const chance=limitedRole||checks.Quarterback||checks['QB starts']?null:shrunk(season,PRIOR,td&&prob!=null?prob:.5), edge=chance==null||prob==null?null:chance-prob;
  if(edge!=null){
    check('Value',cfg.requireValue!==false&&edge<0?'Shrunk hit rate below the price':null);
    if(edge<0)against('projection','Shrunk chance '+percent(chance)+' vs '+percent(prob)+' implied');
    if(edge>=0)say('projection','Shrunk chance '+percent(chance)+' vs '+percent(prob)+' implied');
  }

  check('Bookmaker margin',hold>HOLD.max?'Bookmaker margin over 15%':null);
  check('Plus-money attempts',stat==='Rush Attempts'&&over&&plus&&!cfg.plusAttempts?'Plus-money Rush Attempts Over':null);

  // 7: usage. A part-time snap share removes yardage and volume Overs.
  if(!td&&player.pos!=='QB'&&snaps!=null){
    check('Snap share',over&&snaps<.5?'Snap share under 50%':null);
    if(snaps<.5)against('projection','Snaps '+percent(snaps));
    if(snaps>=.5)say('projection','Snaps '+percent(snaps)+(useComparable?' in comparable games':' L3'));
  }

  // 8: context.
  let impact=0;
  const lift=(x,limit,text)=>{const v=clamp(x,-limit,limit);impact+=direction*v;
    if(text&&direction*v>=limit/3)say('context',text);else if(text&&direction*v<=-limit/3)against('context',text);};
  const liftIn=(cat,x,limit,text)=>{const v=clamp(x,-limit,limit);impact+=direction*v;
    if(direction*v>=limit/3)say(cat,text);else if(direction*v<=-limit/3)against(cat,text);};
  if(row.script!=null){
    // Positive script means the team is expected to lead: more runs late, fewer throws.
    const s=row.script/14;
    lift(rushingGame.has(stat)?s:passingGame.has(stat)?-s:0,.4,'Expected margin (line and model): '+player.team+' '+(row.script>0?'by ':'behind by ')+format(Math.abs(row.script)));
  }
  if(row.teamTotal!=null)lift((row.teamTotal-22.5)/(td?10:25),.5,'Team total '+format(row.teamTotal));
  if(row.model)say('projection','Model: '+player.team+' '+percent(row.model.p)+' to win',0);
  if(row.proe!=null){
    const p=passingGame.has(stat)?row.proe:rushingGame.has(stat)?-row.proe:0;
    lift(p*4,.3,player.team+' pass rate over expected '+signed(row.proe*100)+'%');
  }
  if(row.pace!=null&&(volume||yards))lift((row.pace-row.leaguePace)/12,.3,'Pace '+format(row.pace)+' plays per game');
  if(w){
    // The tested weather effect is already in the projection (nfl.mjs); here it is only explained.
    const ws=row.weatherShift;
    if(ws)say('context',ws.label+': '+(ws.effect>0?'+':'')+Math.round(ws.effect*100)+'% on this stat for '+(player.pos||'this position')+
      ' in past games like this · projection '+format(row.unadjusted)+' → '+format(row.projection),ws.effect>0?1:-1);
    else if(w.roof==='dome')say('context','Indoors',0);
    if(w.roof==='retractable'){leg.flags.push('Retractable roof');ev.context.push({text:'Retractable roof: open or closed is decided on game day',tone:0});}
  }
  if(row.rain?.extraCarries>0){
    say('context','Rain scenario +'+row.rain.extraCarries.toFixed(2)+' projected carries · '+
      format(row.rain.baseline)+' before adjustment · '+format(row.rain.value)+' after');
  }
  if(!materialShift&&row.share!=null&&row.recentShare!=null&&row.share>0){
    const t=(row.recentShare-row.share)/row.share;
    impact+=direction*clamp(t,-.3,.3);
    if(Math.abs(t)>=.15)say('projection',row.shareLabel+' L3 '+percent(row.recentShare)+' vs '+percent(row.share)+' season',Math.sign(direction*t));
  }
  if(td){
    if(row.rzShare!=null){impact+=direction*clamp((row.rzShare-.2)*2,-.3,.4);say('projection','Red-zone share '+percent(row.rzShare),row.rzShare>=.2?1:-1);}
    if(stat==='First TD'&&row.firstRate!=null){impact+=direction*clamp(row.firstRate-.5,-.3,.3);say('context',player.team+' scored first in '+percent(row.firstRate),row.firstRate>=.5?1:-1);}
  }
  if(row.ryoe!=null&&rushingGame.has(stat)){
    liftIn('matchup',row.ryoe/2,.4,(row.ryoe>=0?'Rush yards over expected ':'Rush yards under expected ')+signed(row.ryoe)+' per carry (player and defense)');
  }
  if(row.cbRoom!=null&&catchMarkets.has(stat)&&player.pos!=='RB'){
    liftIn('matchup',(row.cbRoom-row.cbLeague)/4,.3,row.opp+' starting corners allow '+format(row.cbRoom)+' yards per target');
  }
  if(row.cbOut?.length&&catchMarkets.has(stat)&&player.pos==='WR'){
    lift(.2*row.cbOut.length,.4);say('matchup',row.opp+' CB out: '+row.cbOut.join(', '));
  }
  if(row.qbOut&&player.pos!=='QB'&&passingGame.has(stat)){
    if(!qbSplit)lift(-.4,.4);
    warn('lineup','Starting QB '+row.qbOut+' out');
  }
  if(row.olOut?.length&&(passingGame.has(stat)||rushingGame.has(stat))){
    lift(-.12*row.olOut.length,.4);warn('lineup',row.olOut.length+' starting OL out');
  }
  for(const absent of row.absences){
    say('lineup',absent.name+' out'+(absent.delta==null?'':' · '+signed(absent.delta)+' in '+absent.n+' games without'),
      absent.delta==null?0:Math.sign(direction*absent.delta));
  }
  if(row.absenceAdjustment){
    impact+=clamp(direction*row.absenceAdjustment/Math.max(row.avg||1,1),-.3,.3);
    say('lineup','Projection '+signed(row.absenceAdjustment)+' from teammate-out splits',Math.sign(direction*row.absenceAdjustment));
  }
  if(row.workload?.usageShift||materialShift)say('lineup','Workload shift with '+row.workload.absences.join(', ')+' out');
  if(useComparable&&comparable.length)say('form','Form from '+comparable.length+' games without '+row.workload.absences.join(', '));
  if(limitedRole)warn('form',season.n+' of '+minRoleGames+' comparable workload games needed');
  else if(!useComparable&&row.workload?.usageShift)warn('form','Limited comparable-role history');
  if(row.workload?.sleeper!=null)say('projection','RotoWire via Sleeper '+format(row.workload.sleeper),
    td||row.workload.sleeper===leg.line?0:Math.sign(direction*(row.workload.sleeper-leg.line)));
  if(row.rest!=null){
    if(row.rest<=5){impact-=.1;warn('context','Short week ('+row.rest+' days)');}
    else if(row.rest>=13){impact+=.1;say('context','Off a bye');}
  }
  if(Number(String(game.id).split('_')[1])===18)warn('context','Week 18: teams with nothing to play for may rest starters');
  if(row.status)impact-=.25;

  leg.form={season,last8,venue,last5:record(form.last5,leg.line,side),home:record(form.home,leg.line,side),away:record(form.away,leg.line,side)};
  leg.avg=qbSplit||priorStarts||useComparable||injuryForm?mean(form.season):row.avg;
  leg.recentAvg=qbSplit||priorStarts||useComparable||injuryForm?mean(form.last5):row.recentAvg;
  leg.projection=row.projection;leg.edge=edge;leg.chance=chance;leg.fair=legFair({price,other,provider:quote.provider,sport:stat==='Anytime TD'?'nflTd':'nfl'});
  leg.hold=hold;
  leg.checks=checks;
  leg.evidence=evidenceSummary({ev,leg,row,side,d,season,last8,venue,form,qbSplit,qb,priorStarts,injuryForm,useComparable,limitedRole,
    chance,prob,gap,impact,td,direction});
  leg.context={role:row.role,defense:d?{rank:d.rank,value:d.value,league:d.league,label:d.label,...(d.perGame?{perGame:d.perGame}:{})}:null,spread:row.spread,script:row.script,total:row.total,
    teamTotal:row.teamTotal,model:row.model,weather:w||null,proe:row.proe,pace:row.pace,snaps,share:row.share,recentShare:row.recentShare,
    rzShare:row.rzShare,ryoe:row.ryoe,cbRoom:row.cbRoom,cbOut:row.cbOut,qbOut:row.qbOut,olOut:row.olOut,rest:row.rest,
    absences:row.absences,combinedAbsence:row.combinedAbsence??null,absenceAdjustment:row.absenceAdjustment,status:row.status,
    inactivesPosted:row.inactivesPosted,workload:row.workload,
    comparableGames:row.replacement?comparable.length:null,quarterback:qb??null,qbRush:row.qbRush??null,rain:row.rain??null,
    formSource:qbSplit?'same-quarterback':priorStarts?'qb-starts':limitedRole?'limited-role':useComparable?'comparable-role':
      injuryForm?'teammate-out':'full-season'};
  leg.cut=Object.values(checks).find(Boolean)||null;
  if(!leg.cut||context.angles){
    const value=clamp((edge||0)*5,0,1)+(gap==null?0:clamp(gap/Math.max(Math.abs(leg.line),1),0,1));
    const formScore=mean([last8.rate,shrunk(season),venue.n>=3?venue.rate:null].filter(x=>x!=null));
    if(context.angles)leg.angles={form:formScore,value,matchup,impact,gap};
    if(!leg.cut)leg.score=cfg.weights.form*formScore+cfg.weights.matchup*matchup+cfg.weights.line*value+cfg.weights.context*impact;
  }
  return leg;
}

const sourceLabel=(f,qb)=>({'same-quarterback':'with '+(qb?.name||'the expected QB'),'qb-starts':'in prior starts',
  'comparable-role':'in comparable-role games','teammate-out':'with the same teammates out','limited-role':'in comparable-role games'})[f]||'in the last 8';
const tone=x=>x>0?1:x<0?-1:0;
// One line per category for the page: what the evidence says and whether it backs the leg (1), works against it (-1) or is neutral.
function evidenceSummary({ev,leg,row,side,d,season,last8,venue,qbSplit,qb,priorStarts,injuryForm,useComparable,limitedRole,chance,prob,gap,impact,td,direction}){
  const source=qbSplit?'same-quarterback':priorStarts?'qb-starts':limitedRole?'limited-role':useComparable?'comparable-role':injuryForm?'teammate-out':'full-season';
  const sample=qbSplit||priorStarts||useComparable||injuryForm;
  const formHead=last8.n?`${last8.hits}/${last8.n} ${sourceLabel(source,qb)}`+(sample?'':` · season ${season.hits}/${season.n}`)+
    (venue.n>=3?` · ${row.home?'home':'away'} ${venue.hits}/${venue.n}`:''):'No games at this line yet';
  const fav=d?.rank&&favorable(d.rank,side==='Over');
  const unfav=d?.rank&&favorable(d.rank,side!=='Over');
  const similar=ev.matchup.find(x=>/vs similar defenses/.test(x.text));
  const matchupHead=d?.rank?`${row.opp} ranks ${rankText(d.rank)} vs ${d.role} · ${d.label}`:'Not enough games to rank '+row.opp+' vs this role';
  const absences=row.absences||[];
  const lineupTone=tone(ev.lineup.reduce((a,x)=>a+x.tone,0));
  const lineupHead=absences.length?absences.map(a=>a.name+' out'+(a.delta==null?'':' ('+signed(a.delta)+' without)')).join(' · '):
    row.workload?.absences?.length?row.workload.absences.join(', ')+' out (in the projection)':
    row.qbOut?'Starting QB '+row.qbOut+' out':row.status?leg.name+' '+row.status:'No key teammates ruled out';
  const projHead=td?(chance!=null&&prob!=null?`Estimated ${percent(chance)} vs ${percent(prob)} implied by the price`:'No projection for touchdown props'):
    row.projection==null?'Projection unavailable':`Projects ${format(row.projection)} vs line ${leg.line} (${signed(row.projection-leg.line)})`;
  // Why the script matters for this stat: leading teams run more late, trailing teams throw more.
  const scriptEffect=row.script==null||Math.abs(row.script)<3||td?'':rushingGame.has(leg.stat)?(row.script>0?' (leads mean more runs)':' (trailing means fewer runs)'):
    passingGame.has(leg.stat)?(row.script>0?' (leads mean fewer throws)':' (trailing means more throws)'):'';
  const ctx=[row.script==null?null:(row.script===0?'Even game expected':'Expected margin (line and model): '+leg.team+' '+(row.script>0?'by ':'behind by ')+format(Math.abs(row.script)))+scriptEffect,
    row.teamTotal==null?null:'team total '+format(row.teamTotal),
    row.weatherShift?row.weatherShift.label.toLowerCase():row.weather?.roof==='dome'?'indoors':row.weather?.wind!=null?row.weather.wind+' mph wind':null].filter(Boolean).join(' · ');
  return [
    {key:'form',label:'Hit rate at this line',head:formHead,tone:last8.rate==null?0:last8.rate>=.6?1:last8.rate<.5?-1:0,items:ev.form},
    {key:'matchup',label:'Matchup vs '+row.opp,head:matchupHead+(similar?' · '+similar.text:''),tone:fav?1:unfav?-1:0,items:ev.matchup},
    {key:'lineup',label:'Injuries and who’s out',head:lineupHead,tone:lineupTone,items:ev.lineup},
    {key:'projection',label:'Projection and price',head:projHead,tone:td?tone((chance??0)-(prob??0)):gap==null?0:tone(gap),items:ev.projection},
    {key:'context',label:'Game script and weather',head:ctx||'No game-line context',tone:Math.abs(impact)<.1?0:tone(impact),items:ev.context}
  ];
}

export function evaluate(rows,cfg,{now=Date.now(),taken=new Set()}={}){
  const sides=cfg.side==='Both'?['Over','Under']:[cfg.side];
  const cuts=new Map(), eligible=[], screened=[];
  for(const row of rows){
    if(!cfg.stats.includes(row.stat))continue;
    for(const side of sides){
      if(isAnytimeTdNo(row.stat,side)||row.quote[side==='Over'?'over':'under']==null)continue;
      const leg=assess(row,side,cfg,{now,taken});
      screened.push(leg);
      if(leg.cut)cuts.set(leg.cut,(cuts.get(leg.cut)||0)+1);
      else eligible.push(leg);
    }
  }
  return {eligible,cuts,screened};
}

// Builder quotes come from the same exact alternate thresholds used by Target Odds.
export function nflBuilderLegs(rows,cfg,{minPrice,maxPrice,now=Date.now(),taken}){
  const hit=Math.max(70,cfg.hit);
  const priced=rows.filter(({quote,stat,status})=>{
    const price=Number(quote.over);
    return quote.alternate===true&&quote.line%1===.5&&quote.line<quote.referenceLine&&
      !tdMarkets.has(stat)&&!status&&Number.isSafeInteger(price)&&Math.abs(price)>=100&&price>=minPrice&&price<=maxPrice;
  });
  const report=evaluate(priced,{...cfg,hit,side:'Over',requireValue:false,minOdds:1.01,maxOdds:101},{now,taken});
  return {...report,priced:priced.length,eligible:report.eligible.filter(leg=>leg.form.season.rate>=hit/100&&
    !leg.flags.includes('Injury report unavailable'))};
}

// 9: same-team correlation. A QB's passing Over and his receiver's Over rise and fall together; opposite sides fight.
export function correlation(a,b){
  if(a.game!==b.game||a.team!==b.team||a.player===b.player)return 0;
  // More throws means fewer runs: across the 2026 season a QB's attempts or completions and his running back's carries or rushing
  // yards landed on the same side of their usual game only 36% to 41% of the time.
  const throws=x=>x.stat==='Pass Attempts'||x.stat==='Completions', runs=x=>rushingGame.has(x.stat);
  if((throws(a)&&runs(b)||throws(b)&&runs(a)))return a.side===b.side?-1:0;
  const qb=x=>qbMarkets.has(x.stat), catcher=x=>catchMarkets.has(x.stat);
  if(!(qb(a)&&catcher(b)||qb(b)&&catcher(a)))return 0;
  return a.side===b.side?1:-1;
}
export const passRun=(a,b)=>[a,b].some(x=>rushingGame.has(x.stat));
export const ticketRules=cfg=>({
  sameGame:(leg,inGame)=>cfg.stacks&&inGame.every(x=>correlation(leg,x)>0),
  allow:(leg,ticket)=>!isAnytimeTdNo(leg.stat,leg.side)&&
    (!tdMarkets.has(leg.stat)||ticket.filter(x=>tdMarkets.has(x.stat)).length<cfg.tdMax)
});
// A leg's chance on every NFL parlay page is the market's, margin removed. On 16,628 graded legs it predicted results better than the
// shrunk hit rate, and better than the lower of the two, before and after December 6. The hit rate stays a filter and is shown beside it.
// Pre-registered forward test (research/nfl-favored-unders). Frozen on 2026-12-28: changing a number restarts it.
export const FAVORED_UNDERS={from:'2026-12-28',minPrice:-299,maxPrice:-140,maxHold:.06,target:300};
export const favoredUnder=leg=>leg.date>=FAVORED_UNDERS.from&&leg.side==='Under'&&!tdMarkets.has(leg.stat)&&!leg.alternate&&
  Number(leg.price)>=FAVORED_UNDERS.minPrice&&Number(leg.price)<=FAVORED_UNDERS.maxPrice&&leg.hold!=null&&leg.hold<=FAVORED_UNDERS.maxHold;
export const ticketChance=leg=>leg.fair??leg.chance;
export const buildNflTicket=(legs,cfg,options={})=>buildMixedTicket(legs,cfg,
  {...options,rules:{...ticketRules(cfg),...options.rules,rank:ticketChance}});
export function warnings(ticket){
  const out=[];
  for(let i=0;i<ticket.length;i++)for(let j=i+1;j<ticket.length;j++){
    const c=correlation(ticket[i],ticket[j]), a=ticket[i], b=ticket[j];
    if(c<0)out.push('Negative correlation: '+a.name+' '+a.side+' '+a.stat+' with '+b.name+' '+b.side+' '+b.stat+(passRun(a,b)?'. A team that throws more than usual rarely runs more than usual too.':'. One leg needs the passing game to go well and the other needs it to go badly.'));
    if(c>0)out.push('Correlated stack: '+a.name+' and '+b.name+' tend to hit or miss together. The chance estimates assume independent legs, so they understate how often both hit and overstate how often exactly one does.');
  }
  return out;
}
