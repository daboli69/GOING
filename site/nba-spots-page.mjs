// GOING UP Schedule Spots: tonight's teams by back-to-back order, travel, time zones, altitude and 3-in-4 load, with
// the effect each spot had on players' points and assists in GOING's out-of-sample test
// (research/jackpot-players/TRAVEL_RESULTS.md). Built in the browser from the slate and game logs, so it follows the day.
import {box,esc,grid,metric,table,badge,logo,slate,gameDay} from './ui.mjs';
import {scheduleSpot,spotMultiplier,spotText,teamSchedules,travelEffects} from './nba-schedule-spots.mjs';

const orderLabel={HH:'B2B · home → home',HA:'B2B · home → away',AH:'B2B · away → home',AA:'B2B · away → away'};
const effectText=x=>(x>=1?'+':'')+((x-1)*100).toFixed(1)+'%';
const effectClass=x=>x<=.985?'r':x>=1.015?'g':'';

function chips(s){
  const out=[];
  if(s.order)out.push(badge(orderLabel[s.order],s.order==='AA'?'r':''));
  else if(s.rest!=null)out.push(badge((s.rest-1)+' '+(s.rest-1===1?'day':'days')+' off'));
  if(s.km>=300)out.push(badge(Math.round(s.km).toLocaleString('en-US')+' km'));
  if(s.east)out.push(badge('→ '+s.east+' zone'+(s.east>1?'s':'')+' east'));
  if(s.west)out.push(badge('← '+s.west+' zone'+(s.west>1?'s':'')+' west'));
  if(s.altitude)out.push(badge('At altitude'));
  if(s.threeInFour)out.push(badge('3 in 4 nights','r'));
  return out.join(' ');
}

function bar(x,scale=.08){
  // A diverging bar around no effect: right and green for higher, left and red for lower.
  const w=Math.min(50,Math.abs(x-1)/scale*50);
  return '<div class="spot-bar"><i class="'+(x>=1?'up':'down')+'" style="width:'+w.toFixed(1)+'%"></i></div>';
}

export function spotsPage({games=[],logs={},history=[]}){
  const schedules=teamSchedules(logs,history);
  const teams=games.filter(g=>g.a&&g.h).flatMap(g=>{
    // The Eastern game day: a 7 pm ET tip is already tomorrow in UTC.
    const date=gameDay(g);
    return [[g.a,false,g.h,g],[g.h,true,g.a,g]].map(([team,home,opp])=>{
      const s=scheduleSpot(team,date,home,opp,schedules);
      return {team,home,opp,game:g,spot:s,pts:spotMultiplier('pts',s),ast:spotMultiplier('ast',s)};
    });
  });
  const head='<h1>Schedule Spots</h1>'+slate({navOnly:true,date:true})+
    '<p class="subtle">Every team on tonight’s slate by back-to-back order, travel since its last game, time zones crossed, altitude and 3-in-4 load, with how each spot moved players’ points and assists in GOING’s test on games it was not fit to. Rebounds and threes showed no reliable effect.</p>';
  if(!teams.length)return head+box('Tonight',''+'<p class="subtle">No games on this slate.</p>');
  const count=f=>teams.filter(f).length;
  const summary=grid(4,[metric('Back-to-backs',count(t=>t.spot.order),count(t=>t.spot.order==='AA')+' away then away'),
    metric('2+ time zones',count(t=>t.spot.east+t.spot.west>=2),count(t=>t.spot.east)+' moving east, '+count(t=>t.spot.west)+' west'),
    metric('At altitude',count(t=>t.spot.altitude),'visiting Denver or Utah'),metric('3 games in 4 nights',count(t=>t.spot.threeInFour))]);
  const cards=games.filter(g=>g.a&&g.h).map(g=>{
    const rows=teams.filter(t=>t.game===g);
    return '<div class="card spot-card"><h3>'+esc(g.a+' @ '+g.h)+'</h3>'+rows.map(t=>'<div class="spot-team">'+logo(t.team,'nba')+' <strong>'+esc(t.team)+'</strong> '+
      '<span class="subtle">'+(t.home?'home':'away')+'</span><div class="spot-chips">'+(chips(t.spot)||'<span class="subtle">no travel or rest flags</span>')+'</div>'+
      '<div class="tiny">Players’ points '+badge(effectText(t.pts),effectClass(t.pts))+' · assists '+badge(effectText(t.ast),effectClass(t.ast))+'</div></div>').join('')+'</div>';
  }).join('');
  const ranked=[...teams].sort((a,b)=>(a.pts*a.ast)-(b.pts*b.ast));
  const chart=table(['Team','Tonight','Points','','Assists',''],ranked.map(t=>[logo(t.team,'nba')+' '+esc(t.team+(t.home?' vs ':' @ ')+t.opp),
    esc(spotText(t.spot)||'rested at home'),effectText(t.pts),bar(t.pts),effectText(t.ast),bar(t.ast)]),{cls:'compact'});
  const E=travelEffects, pct=x=>effectText(x);
  const effects=table(['Spot','Points','Assists','What it means'],[
    ['Back-to-back, away then away',pct(E.pts.AA),pct(E.ast.AA),'The clearest effect, as in the team studies'],
    ['Back-to-back, home then away',pct(E.pts.HA),pct(E.ast.HA),'No drop'],['Back-to-back, away then home',pct(E.pts.AH),pct(E.ast.AH),'No drop'],
    ['Per 1,000 km since last game',pct(E.pts.km),pct(E.ast.km),'Small'],['Per time zone east',pct(E.pts.east),pct(E.ast.east),'Small'],
    ['Per time zone west',pct(E.pts.west),pct(E.ast.west),'Small'],
    ['Visiting Denver or Utah',pct(E.pts.altitude),pct(E.ast.altitude),'Higher, likely those games’ pace and Utah’s defense rather than altitude'],
    ['3 games in 4 nights',pct(E.pts.threeInFour),pct(E.ast.threeInFour),'Small']].map(r=>r.map(esc)),{cls:'compact'});
  return head+summary+box('Tonight’s games','<div class="grid two">'+cards+'</div>')+
    box('Who the schedule affects most','<p class="subtle">Each team’s combined effect on its players’ points and assists tonight, worst first. These are average effects per player, a few percent at most; they are already inside GOING’s projection on the Jackpot.</p>'+chart)+
    box('What each spot did',effects+'<p class="tiny">Fit on 2024-25 player games and scored on the 2026 season, on top of GOING’s projection with teammates out, home, back-to-back and rest. Against book prices the gain was small for assists and none for points: the books already price most of this. research/jackpot-players/TRAVEL_RESULTS.md</p>');
}
