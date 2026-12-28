// The winner forecasts are frozen before kickoff around one starting quarterback for each team. When he is ruled out or the sources
// now expect someone else, the forecast describes a different game, so pages stop using it.
import {nflName} from './nfl-availability.mjs';
export function changedQuarterbacks(g){
  if(g?.status==='final')return [];
  return [['away',g?.away_team],['home',g?.home_team]].flatMap(([side,team])=>{
    const q=g?.player_intel?.qb?.[side], was=q?.champion_assumes, now=q?.live_projection;
    if(!was||!q.starter_listed_out&&(!now||nflName(now)===nflName(was)))return [];
    return [{team,was,now:now&&nflName(now)!==nflName(was)?now:null}];
  });
}
export const nflForecast=g=>changedQuarterbacks(g).length?null:g?.forecast?.champion??null;
