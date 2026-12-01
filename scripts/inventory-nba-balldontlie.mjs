import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {dateAdd,dateKey} from '../site/ui.mjs';
import {nbaBdlReader} from './nba-balldontlie.mjs';
import {replayNbaOpening} from './nba-balldontlie-replay.mjs';

const out=process.argv[2]||'.cache/nba-book-inventory';
const today=dateKey(), prior=dateAdd(today,-3);
const year=+today.slice(0,4)-(today.slice(5,7)<'10');
const read=nbaBdlReader(process.env.BALLDONTLIE_API_KEY,{spacing:process.env.BDL_GOAT_PAID==='true'?250:12500});
const list=r=>Array.isArray(r.data)?r.data:[r.data].filter(Boolean);
const fieldTypes=value=>{
  const schema=new Map();
  function visit(v,key){
    const type=v===null?'null':Array.isArray(v)?'array':typeof v;
    if(!schema.has(key))schema.set(key,new Set());
    schema.get(key).add(type);
    if(type==='array')for(const item of v)visit(item,key+'[]');
    if(type==='object')for(const [field,item] of Object.entries(v))visit(item,key+'.'+field);
  }
  visit(value,'data');
  return Object.fromEntries([...schema].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,[...v].sort()]));
};
const records=[];
async function probe(path,params={},note=''){
  if(path.includes('undefined')){
    records.push({path,status:'sample-id-missing',note});
    return {};
  }
  const r=await read('/nba'+path,params);
  const rows=list(r);
  records.push({path,params,status:r.status,observedAt:r.observedAt,sample:rows.length,
    nextPage:r.more!=null,fields:r.status===200?fieldTypes(r.data):{},note});
  return r;
}

const recent=await probe('/v1/games',{'dates[]':[prior,today],per_page:35},'completed and scheduled games');
const completed=list(recent).find(g=>g.date===prior&&g.home_team_score>0&&g.visitor_team_score>0);
const upcoming=list(recent).find(g=>g.date===today&&Date.parse(g.datetime)>Date.now());
const game=completed?.id, future=upcoming?.id, date=completed?.date||prior;
const fixed={'game_ids[]':[game],per_page:10};
const player=list(await probe('/v1/stats',game?fixed:{per_page:3},'historical performance only after final'))
  .find(r=>r.player?.id)?.player||list(await probe('/v1/players',{per_page:2,search:'Jokic'}))[0];
const pid=player?.id, team=completed?.home_team?.id;
const sharedAverages={
  playtype:['cut','handoff','isolation','offrebound','offscreen','postup','prballhandler','prrollman','spotup','transition','misc'],
  tracking:['painttouch','efficiency','speeddistance','defense','elbowtouch','posttouch','passing','drives',
    'rebounding','catchshoot','pullupshot','possessions'],
  hustle:[null],shotdashboard:['overall','pullups','catch_and_shoot','less_than_10_ft']
};
const probes=[
  ['/v1/teams',{},'identity'],['/v1/teams/'+team,{},'identity'],
  ['/v1/players',pid?{'player_ids[]':[pid],per_page:5}:{per_page:3},'current team cannot be replayed as historic roster'],
  ['/v1/players/'+pid,{},'identity'],['/v1/games/'+game,{},'final game'],
  ['/v1/players/active',{per_page:5},'current roster, no rewind from this snapshot'],
  ['/v1/player_injuries',{per_page:10},'archive observations and publication timestamps before tip'],
  ['/v1/box_scores',{date},'completed-day box score'],['/v1/box_scores/live',{},'in-game, outcome/research only'],
  ['/v1/projected_lineups',{'dates[]':[today,date],per_page:30},'only versions updated before tip qualify'],
  ['/v1/lineups',game?fixed:{per_page:5},'actual participation, outcome/research only'],
  ['/v1/plays',{game_id:game},'timestamped play clock, outcome/research only'],
  ['/v1/stats',game?{...fixed,period:1}:{per_page:5},'first quarter settlement candidate'],
  ['/v1/shot_charts',game?fixed:{per_page:5},'outcome/research only for the target game'],
  ['/v1/stats/advanced',game?fixed:{per_page:5},'v1 historical full-game outcomes'],
  ['/v2/stats/advanced',game?fixed:{per_page:5},'v2 historical full-game outcomes'],
  ...['passing','rebounding','possessions','drives','speeddistance','elbowtouch','posttouch','painttouch','catchshoot','pullupshot'].map(type=>
    ['/v1/stats/tracking',{...(game?fixed:{}),type,per_page:10},'2018–19 onward where present; hours to a day after final']),
  ...['overall','2_pointers','3_pointers','less_than_6ft','less_than_10ft','greater_than_15ft'].map(type=>
    ['/v1/stats/defense',{...(game?fixed:{}),type,per_page:10},'2018–19 onward; hours to a day after final']),
  ...['defender_distance','dribbles','touch_time'].map(type=>
    ['/v1/stats/shooting',{...(game?fixed:{}),type,per_page:10},'2018–19 onward; hours to a day after final']),
  ['/v1/lineup_stats',game?fixed:{per_page:5},'2018–19 onward; hours to a day after final'],
  ['/v1/matchups',game?fixed:{per_page:5},'2018–19 onward; hours to a day after final'],
  ['/v1/win_probabilities',{game_id:game},'completed-game timeline; do not use on same game'],
  ...Object.entries({general:['base','advanced','usage','scoring','defense','misc'],
    clutch:['base','advanced','misc','scoring','usage'],defense:['2_pointers','3_pointers','greater_than_15ft',
      'less_than_10ft','less_than_6ft','overall'],shooting:['5ft_range','by_zone'],...sharedAverages})
    .flatMap(([category,types])=>types.map(type=>['/v1/season_averages/'+category,
      {season:year,season_type:'regular',...(type?{type}:{}),'player_ids[]':[pid],per_page:5},'current cumulative averages'])),
  ...Object.entries({general:['base','advanced','scoring','misc','opponent','defense','violations'],
    clutch:['base','advanced','misc','scoring'],shooting:['by_zone_base','by_zone_opponent','5ft_range_base',
      '5ft_range_opponent'],...sharedAverages})
    .flatMap(([category,types])=>types.map(type=>['/v1/team_season_averages/'+category,
      {season:year,season_type:'regular',...(type?{type}:{}),'team_ids[]':[team],per_page:5},'current cumulative averages'])),
  ['/v1/standings',{season:year},'current cumulative standings'],
  ['/v1/leaders',{season:year,stat_type:'pts',per_page:5},'current cumulative leaders'],
  ['/v2/odds',{'dates[]':[today],per_page:5},'current game prices'],
  ['/v2/odds/opening',{'game_ids[]':[game],per_page:5},'original market opening only'],
  ['/v2/odds/player_props',{game_id:future,'vendors[]':['draftkings','fanatics']},'current offers only'],
  ['/v2/odds/player_props/opening',{game_id:game,'vendors[]':['draftkings','fanatics']},'opening only; current and latest completed season where present'],
  ['/v1/contracts/teams',{team_id:team,per_page:5},'contracts'],
  ['/v1/contracts/players',{player_id:pid,per_page:5},'contracts'],
  ['/v1/contracts/players/aggregate',{player_id:pid,per_page:5},'contracts']
];
for(const [path,params,note] of probes){
  if(Object.values(params).flat().includes(undefined)){
    records.push({path,status:'sample-id-missing',note});
    continue;
  }
  await probe(path,params,note);
}
const dfs=list(await probe('/v1/dfs/slates',{per_page:3},'daily fantasy, separate from sportsbook odds'))[0];
await probe('/v1/dfs/slates/'+dfs?.id,{},'daily fantasy slate');
if(dfs?.id)await probe('/v1/dfs/draftables',{'slate_ids[]':[dfs.id],per_page:5},'daily fantasy selections');
else records.push({path:'/v1/dfs/draftables',status:'sample-id-missing'});
await mkdir(out,{recursive:true});
const result={observedAt:new Date().toISOString(),date,records};
await writeFile(join(out,'nba-endpoints.json'),JSON.stringify(result,null,2)+'\n');
const lines=['# NBA endpoint inventory','','| Endpoint | Status | Items | Fields |','|---|---|---:|---:|',
  ...records.map(p=>['',p.path+(p.params?.type?' ('+p.params.type+')':''),p.status,p.sample??0,Object.keys(p.fields??{}).length,''].join(' | '))];
await writeFile(join(out,'endpoints.md'),lines.join('\n')+'\n');
if(process.env.BALLDONTLIE_API_KEY){
  const replay=await replayNbaOpening({dates:[prior,dateAdd(prior,-1)],bdl:read});
  await writeFile(join(out,'opening-replay.json'),JSON.stringify(replay,null,2)+'\n');
  await writeFile(join(out,'endpoints.md'),[
    '', '## Official NBA spot-check and opening replay','',
    'Official stat values matched: '+replay.spotChecks.filter(x=>x.match).length+'/'+replay.spotChecks.length+'.',
    'Opening offer sides joined to a gradeable final: '+replay.rows.filter(x=>['hit','miss','push'].includes(x.status)).length+
      '/'+replay.rows.length+'. Historic opening prices are not a live book comparison.',''
  ].join('\n'),{flag:'a'});
}
