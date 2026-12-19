// FBS v2 baseline: the live v1 ensemble (scripts/fbs-ensemble-core.mjs) replayed over 2014 on, stack fitted on
// development seasons 2015-2023 only. Writes data/v1_rows.csv: id, v1 margin, v1 total, members.
import {readFileSync,writeFileSync} from 'node:fs';
import {replay,fitStack,predictStack} from '../../scripts/fbs-ensemble-core.mjs';
const lines=JSON.parse(readFileSync(new URL('./data/lines.json',import.meta.url)));
const games=lines.filter(g=>g.start&&g.homeId&&g.awayId).map(g=>({...g,spread:g.closeSpread,total:g.closeTotal}));
const {rows}=replay(games);
const stack=fitStack(rows.filter(x=>x.g.season>=2015&&x.g.season<=2023));
const out=['id,v1_margin,v1_total,elo,power,offdef'];
for(const x of rows){const p=predictStack(stack,x);if(p)out.push([x.g.id,p.margin,p.total??'',x.elo,x.power??'',x.offdef??''].join(','));}
writeFileSync(new URL('./data/v1_rows.csv',import.meta.url),out.join('\n'));
console.log(out.length-1,'v1 rows; stack sd',stack.sd.toFixed(2));
