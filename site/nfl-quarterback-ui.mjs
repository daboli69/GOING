import {box,esc,table} from './ui.mjs';
import {pct,round} from './math.mjs';

const title=qb=>qb.name?'Expected QB '+qb.name:'Expected QB uncertain';
const gamesLabel=n=>n+' '+(n===1?'game':'games');
const targetsLabel=n=>n+' '+(n===1?'target':'targets');
const totalTargets=qb=>qb.form.reduce((n,g)=>n+g.targets,0);
const line=g=>[g.date,'vs '+g.opponent,targetsLabel(g.targets),g.catches+' rec',g.yards+' yds'].join(' · ');
const gameLog=games=>'<ul>'+games.slice().reverse().map(g=>'<li>'+esc(line(g))+'</li>').join('')+'</ul>';

export function quarterbackRushEvidence(rushing){
  if(!rushing?.games.length)return '';
  const summary='QB rushing starts · '+gamesLabel(rushing.games.length)+' · '+round(rushing.attempts,1)+' carries · '+
    round(rushing.yards,1)+' yds per game';
  return '<details class="details"><summary>'+esc(summary)+'</summary><ul>'+
    rushing.games.slice().reverse().map(g=>'<li>'+esc(g.date+' vs '+g.opp+' · '+g.rush[0]+' carries · '+g.rush[1]+' yds')+'</li>').join('')+'</ul></details>';
}

export function quarterbackEvidence(qb){
  if(!qb?.changed||!qb.name)return '';
  return '<details class="details"><summary>'+esc(title(qb))+'</summary><p class="subtle">'+esc(qb.source)+
    '</p>'+((qb.games||[]).length?gameLog(qb.games):'')+'</details>';
}

export function quarterbackBoard(teams=[]){
  if(!teams.length)return '';
  return box('Quarterback changes',teams.map(team=>{
    const receivers=team.receivers;
    const profile=receivers[0]?.context;
    const shares=profile?.styleTargets?profile.byRole.filter(x=>x.targets>0).sort((a,b)=>b.targets-a.targets)
      .map(r=>r.pos+' '+pct(r.targets/profile.styleTargets,0)+' ('+targetsLabel(r.targets)+')'):[];
    const recentTotal=receivers.reduce((n,r)=>n+r.recentTargets,0);
    const roleFit=r=>{
      const teamTargets=receivers.filter(other=>other.pos===r.pos).reduce((n,other)=>n+other.recentTargets,0);
      if(!(profile?.styleGames>=2)||!teamTargets||!recentTotal)return r.recentTargets;
      const qbTargets=profile.byRole.find(role=>role.pos===r.pos)?.targets??0;
      const teamShare=teamTargets/recentTotal;
      // Shrink position preferences toward the team's recent allocation before ranking unpaired receivers.
      return r.recentTargets*(qbTargets/teamShare+40)/(profile.styleTargets+40);
    };
    const ordered=[...receivers].sort((a,b)=>{
      const observed=Number(b.context.form.length>0)-Number(a.context.form.length>0);
      if(observed)return observed;
      if(a.context.form.length&&b.context.form.length)return (b.context.targetShare??0)-(a.context.targetShare??0);
      return roleFit(b)-roleFit(a);
    });
    const rows=ordered.map(({name,pos,status,context,recentTargets})=>{
      const sample=context.form.length;
      const roleShare=shares.length&&profile.byRole.find(r=>r.pos===pos)?.targets;
      const results=sample?esc(targetsLabel(totalTargets(context))+' in '+gamesLabel(sample))+
        ' · '+esc(gamesLabel(context.currentGames)+' together this season')+
        (context.targetShare!=null?' · '+pct(context.targetShare,0)+' of his targets':''):
        esc('No shared games · '+targetsLabel(recentTargets)+' in the team’s last three'+(roleShare&&profile.styleGames>=2?
          ' · '+pos+' drew '+pct(roleShare/profile.styleTargets,0)+' of his documented targets':''));
      return [esc(name+' · '+pos+(/questionable/i.test(status||'')?' · Questionable':'')),
        sample?'<details><summary>'+results+'</summary>'+gameLog(context.games)+'</details>':results];
    });
    return '<details class="details"><summary>'+esc(team.team+' vs '+team.opp+' · '+title(team))+'</summary>'+
      '<p>'+esc([team.source,team.out.length?team.out.join(', ')+' unavailable or doubtful':null,
        team.uncertain?'Starter status unresolved':null].filter(Boolean).join(' · '))+'</p>'+
      quarterbackRushEvidence(team.rushing)+
      (shares.length?'<p class="subtle">'+esc('QB target distribution · '+gamesLabel(profile.styleGames)+' · '+shares.join(' · '))+'</p>':'')+
      table(['Receiver','Target history'],rows,{wrap:'box',empty:'No active receiver with recent targets in the archive.'})+'</details>';
  }).join(''),'When a team changes QBs, receiving-yard and catch props need at least two verified games together. A role change can require more. With no shared games, receivers are ranked using their recent targets and the quarterback’s historical target share by position.');
}
