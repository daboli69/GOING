// Turns site/data/health.json into one GitHub issue. GitHub emails the owner for a new issue and for each comment, so
// a comment is written only when a problem has lasted long enough to matter or such a problem has cleared. Everything
// else edits the issue text, which sends no email.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const title='GOING feed health', hour=3600000;
// One missing market among many is normal for an hour or two; a missing tracker save is not.
export const holdHours=key=>key==='tracker:save'||key.startsWith('forecast:')?0:key.startsWith('live:prices ')?6:2;
const marker=/<!-- alerted: (.*?) -->/;
export function healthReport(health,issueBody,now=Date.now()){
  const items=health.items||[], alerted=new Set((marker.exec(issueBody||'')?.[1]||'').split('|').filter(Boolean));
  const lasting=items.filter(p=>now-Date.parse(p.since)>=holdHours(p.key)*hour);
  const keys=lasting.map(p=>p.key), started=lasting.filter(p=>!alerted.has(p.key));
  const cleared=[...alerted].filter(k=>!items.some(p=>p.key===k));
  const still=[...new Set([...keys,...[...alerted].filter(k=>items.some(p=>p.key===k))])].sort();
  const age=p=>{const h=(now-Date.parse(p.since))/hour;return h<1?'under an hour':h<48?Math.round(h)+' h':Math.round(h/24)+' days';};
  const list=rows=>rows.map(p=>`- ${p.text} (for ${age(p)})`).join('\n');
  const recent=items.filter(p=>!still.includes(p.key));
  const body=`Checked ${new Date(now).toISOString().slice(0,16).replace('T',' ')} UTC.\n\n**Lasting problems**\n\n${list(items.filter(p=>still.includes(p.key)))||'None.'}`+
    (recent.length?`\n\n**New or minor, no alert yet**\n\n${list(recent)}`:'')+
    `\n\nThe site keeps showing the last good data. A comment is added when a problem has lasted about two hours (six for a single price market) and when it clears. This issue closes itself.\n\n<!-- alerted: ${still.join('|')} -->`;
  const comment=[started.length&&'Lasting problem:\n\n'+list(started),cleared.length&&'Cleared: '+cleared.join(', ')].filter(Boolean).join('\n\n')||null;
  return {body,comment,open:still.length>0,cleared};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const gh=(args,input)=>execFileSync('gh',args,{encoding:'utf8',input});
  const health=JSON.parse(await readFile(new URL('../site/data/health.json',import.meta.url),'utf8'));
  const issue=JSON.parse(gh(['issue','list','--state','open','--search',`in:title "${title}"`,'--json','number,title,body'])).find(x=>x.title===title);
  const report=healthReport(health,issue?.body);
  if(!issue){
    if(report.open)gh(['issue','create','--title',title,'--body-file','-'],report.body);
    else console.log('No lasting problems.');
  }else if(!report.open)gh(['issue','close',String(issue.number),'--comment','Every lasting problem has cleared.'+(report.cleared.length?' Last: '+report.cleared.join(', '):'')]);
  else{
    gh(['issue','edit',String(issue.number),'--body-file','-'],report.body);
    if(report.comment)gh(['issue','comment',String(issue.number),'--body-file','-'],report.comment);
    else console.log('Same lasting problems; the issue text was updated without a comment.');
  }
}
