// GOING's own NBA winner forecast (scripts/nba-winners, research/nba-winner): three separate methods averaged, updated with injury news until tip.
import {esc,box,table,cell,logo,pct,round,metric} from './ui.mjs';
import {heat} from './math.mjs';

const methods=[['teams','Teams','Scores, home court, rest and altitude'],['players','Players','What each available player is worth, from the injury report'],['market','Market Memory','How strong earlier betting lines said each team is']];
// Games since 2024-25 the methods never saw while being built. The second list is this season's games that also have a saved six-model forecast.
export const tested={games:2940,rows:[['Betting favorite',.688,.582],['GOING pick',.687,.588],['Players alone',.698,.585],['Market Memory alone',.681,.593],['Teams alone',.672,.601]],
  same:{games:289,rows:[['Betting favorite',.640,.643],['GOING pick',.633,.643],['Six models',.619,.683]]}};
const chance=p=>typeof p==='number'&&p>0&&p<1;
export const winnerOf=(file,x)=>{const g=file?.games?.[String(x?.id)];return g&&g.h===x.h&&g.a===x.a&&chance(g.p)?g:null;};
export const winnerSide=(g,p=g.p)=>p>=.5?[g.h,p]:[g.a,1-p];
const shown=(g,p)=>{const [t,q]=winnerSide(g,p);return cell(`${logo(t)} ${esc(t)} ${pct(q)}`,heat(q,.5,.12));};
// On a phone the pick has no column heading, so it carries its own.
export const winnerCell=g=>{if(!g)return cell('—','none');const [t,q]=winnerSide(g);return cell(`<span class="card-tag">GOING</span>${logo(t)} ${esc(t)} ${pct(q)}`,heat(q,.5,.12));};
export const winnerMetric=g=>{if(!g)return [];const [t,p]=winnerSide(g);return [metric('GOING pick',`${logo(t)} ${esc(t)} ${pct(p)}`,g.margin?`By ${round(Math.abs(g.margin),1)}`:'',heat(p,.5,.12).replace(' heat',''))];};
export const winnerParts=g=>g?box('How GOING Got There',table(['Method','Pick','What it looks at'],methods.map(([k,name,what])=>[name,shown(g,g.parts[k]),what]),{cls:'compact',wrap:'box'}),'Three methods built separately. The GOING pick is their plain average. None of them sees tonight’s betting line.'):'';
export function winnerRecord(file){
  const r=file?.record?.all;
  return r?.games?metric('GOING pick won',pct(r.won/r.games,1),`${r.won} of ${r.games} since Dec 30`):metric('GOING pick won','New','First results Dec 31');
}
export function winnerPanel(file){
  const r=file?.record,rows=(list)=>list.map(([n,a,l])=>[n==='GOING pick'?cell(`<strong>${esc(n)}</strong>`):n,pct(a,1),round(l,3)]);
  const live=r?.all?.games?`<h3>Since Dec 30</h3>`+table(['Forecast','Won','Games'],[['GOING pick',r.all],...(r.favorite?[['Betting favorite',r.favorite]]:[]),...methods.map(([k,n])=>[n+' alone',r[k]])].map(([n,x])=>[n,`${x.won} (${pct(x.won/x.games,1)})`,x.games]),{cls:'compact'}):'<p class="subtle">The live record starts with the games of December 30.</p>';
  return box('The New GOING Pick',`<p class="subtle">The six models are saved each morning and use no injury news. The GOING pick follows the injury report until tip and gives more realistic chances. It has kept pace with the betting favorite, not beaten it.</p>`+live+
    `<h3>${tested.same.games} games this season, all three on the same games</h3>`+table(['Forecast','Winners picked','Log loss'],rows(tested.same.rows),{cls:'compact'})+
    `<h3>${tested.games.toLocaleString('en-US')} games since 2024-25 it had never seen</h3>`+table(['Forecast','Winners picked','Log loss'],rows(tested.rows),{cls:'compact'}),
    'Lower log loss is better. In these tests the final list of who played was known, as it is just before tip. A forecast made earlier in the day picks slightly fewer winners.');
}
