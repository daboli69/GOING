import {routes,sections,href} from './config.mjs';
import {esc} from './ui.mjs';

// Always derive shortcuts from the actual routes, including query and hash views.
export function directoryLinks(specialVisible=false){
  const groups=new Map();
  for(const r of routes){
    if(r.id==='gta-special'&&!specialVisible)continue;
    const label=sections[r.sport]?.name||'GOING';
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label).push(r);
  }
  return [...groups].map(([name,entries])=>`<section><h3>${esc(name)}</h3>${entries.map(r=>{
    const title=r.id==='home'?'Home':r.title;
    const keywords=[name,sections[r.sport]?.sport,r.sport,r.group,title,r.path,['nba-parlays','nfl-parlays'].includes(r.id)?'player props':''].join(' ').toLowerCase();
    return `<a href="${href(r.path)}" data-find="${esc(keywords)}">${esc(title)}</a>`;
  }).join('')}</section>`).join('');
}
