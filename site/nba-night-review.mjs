// After the games: did the leans, colors and marks saved before tip point at the players who had the big nights? One review a night, filled in as games end.
// scripts/night-review.mjs saves it to tracker/nba-night-review.json; King of the Court shows the latest one and the running totals.
import {beforeLeans} from './nba-king-calls.mjs';
import {badge,box,cell,dateLabel,esc,table} from './ui.mjs';

export const reviewStats={pts:'Points',reb:'Rebounds',ast:'Assists',tpm:'Threes',pra:'PRA'};
const BIG=10, FAVORITES=5;
const line=v=>{const n=k=>Number.isFinite(v?.[k])?v[k]:0;return {pts:n('Points'),reb:n('Rebounds'),ast:n('Assists'),tpm:n('Threes'),pra:n('Points')+n('Rebounds')+n('Assists')};};
// `night`: the saved colors; `leans`, `props`: that day's player leans and prop leans; `totals`: the over/under file's games; `finals`: game id -> {players: Map(id -> {values,dnp}), canceled};
// `person(id)`: [name, team]. Everything but `finals` was fixed before tip.
export function reviewNight({night,leans,props,totals,finals,person}){
  const over=night.ids.filter(id=>finals.has(String(id))), did=new Map();
  for(const id of over)for(const [p,x] of finals.get(String(id)).players??[])if(!x.dnp&&Object.keys(x.values).length)did.set(String(p),line(x.values));
  const call=new Map(night.players.map(p=>[String(p.id),p])), plain=night.players.some(p=>p.plain!=null)?new Map(night.players.map(p=>[String(p.id),p.plain])):beforeLeans(night,leans?.players,totals);
  const order=get=>new Map([...call.keys()].sort((a,b)=>get(b)-get(a)).map((id,i)=>[id,i+1])), after=order(id=>call.get(id).chance), before=order(id=>plain.get(id)??0);
  const lean=new Map((leans?.players??[]).map(p=>[String(p.id),p])), high=new Map((leans?.highs??[]).map(p=>[String(p.id),p])), prop=new Map((props?.players??[]).map(p=>[String(p.id),p]));
  const proj=id=>lean.get(id)?.proj??high.get(id)?.proj??prop.get(id)?.s.pra?.[0]??null;
  const about=id=>{
    const l=lean.get(id), h=high.get(id), p=prop.get(id), c=call.get(id), s=p?.s.pra, up=[], down=[];
    if(l?.lean)(l.lean>0?up:down).push('Player lean');if(h?.mark)up.push('Big Night Watch');if(s?.[2])(s[2]>0?up:down).push('PRA prop lean');
    const known=before.get(id)<=FAVORITES,   // among our five likeliest kings before the leans
       [name,team]=person(id);
    return {id,name,team,pra:did.get(id).pra,proj:proj(id)==null?null:+proj(id).toFixed(1),up,down,why:[...new Set([...(l?.lean>0?l.why.filter(w=>w[1]>0).map(w=>w[0]):[]),...(h?.mark?h.why:[]),...(s?.[2]>0?s[4]:[])])].slice(0,3),
      ...(c?{chance:c.chance,plain:+(plain.get(id)??0).toFixed(4),place:after.get(id),was:before.get(id)}:{}),
      result:up.length?known?'helped':'caught':down.length?'against':known?'known':'missed'};
  };
  const ids=[...did.keys()], best=ids.sort((a,b)=>did.get(b).pra-did.get(a).pra).slice(0,3).map(about);
  // The surprises: ten or more above the projection.
  const surprises=ids.filter(id=>proj(id)>=15&&did.get(id).pra-proj(id)>=BIG).sort((a,b)=>did.get(b).pra-proj(b)-did.get(a).pra+proj(a)).slice(0,6).map(about);
  const group=list=>{const l=list.filter(p=>did.has(String(p.id))).map(p=>did.get(String(p.id)).pra-p.proj);return [l.length,l.filter(d=>d>0).length,+l.reduce((s,d)=>s+d,0).toFixed(1),l.filter(d=>d>=BIG).length];};
  const of=way=>group([...lean.values()].filter(p=>p.lean===way)), marks=on=>group([...high.values()].filter(p=>!!p.mark===on));
  const stats={};
  for(const k of Object.keys(reviewStats))for(const p of prop.values()){
    const s=p.s[k], x=did.get(String(p.id));if(!s||!x)continue;
    const c=(stats[k]??={over:[0,0],under:[0,0],none:[0,0]})[s[2]>0?'over':s[2]<0?'under':'none'];c[0]++;c[1]+=Number(s[2]<0?x[k]<s[3]:x[k]>s[3]);
  }
  const safe=(props?.safe??[]).filter(l=>reviewStats[l[1]]&&did.has(String(l[0]))).map(l=>did.get(String(l[0]))[l[1]]>l[2]);
  return {date:night.date,done:over.length,games:night.ids.length,best,surprises,leans:{up:of(1),none:of(0),down:of(-1)},marks:{on:marks(true),off:marks(false)},stats,safe:[safe.length,safe.filter(Boolean).length]};
}
// The same counts over every finished night.
export function reviewTotals(nights){
  const add=(a,b)=>b.map((v,i)=>+((a?.[i]??0)+v).toFixed(1)), out={nights:0,best:{},surprises:{},leans:{},marks:{},stats:{},safe:[0,0]};
  for(const n of nights){
    if(n.done<n.games||!n.done)continue;out.nights++;
    for(const p of n.best.slice(0,1))out.best[p.result]=(out.best[p.result]??0)+1;
    for(const p of n.surprises)out.surprises[p.result]=(out.surprises[p.result]??0)+1;
    for(const k of ['leans','marks'])for(const [w,v] of Object.entries(n[k]))out[k][w]=add(out[k][w],v);
    for(const [k,v] of Object.entries(n.stats))for(const [w,c] of Object.entries(v))(out.stats[k]??={})[w]=add(out.stats[k][w],c);
    out.safe=add(out.safe,n.safe);
  }
  return out;
}
const said={helped:['Signals Helped','g'],caught:['Signals Caught Him','g'],known:['Already a Favorite',''],against:['Signals Were Wrong','r'],missed:['Missed','r']};
const pct=(x,n=0)=>(100*x).toFixed(n)+'%', per=c=>c?.[0]?`${c[1]} of ${c[0]}`:'—', gap=c=>c?.[0]?(c[2]>=0?'+':'−')+Math.abs(c[2]/c[0]).toFixed(1):'—';
const row=p=>{
  const move=p.place==null?'':p.place===p.was?`#${p.place} on our list with or without the leans (${pct(p.chance)} to win, ${pct(p.plain)} without).`:`#${p.place} on our list. Without the leans he was #${p.was} (${pct(p.plain)}, not ${pct(p.chance)}).`;
  return `<li><span><span><strong>${esc(p.name)}</strong> <small class="muted">${esc(p.team??'')}${p.proj==null?'':` · projected ${p.proj.toFixed(1)}`}</small></span><small class="muted">${[p.up.length?'Pointed up: '+esc(p.up.join(', '))+(p.why.length?` (${esc(p.why.join(', '))})`:'')+'.':'',p.down.length?'Pointed down: '+esc(p.down.join(', '))+'.':'',!p.up.length&&!p.down.length?'No signal either way.':'',move].filter(Boolean).join(' ')}</small></span><span><b>${p.pra} PRA</b>${badge(...said[p.result])}</span></li>`;
};
const list=l=>`<ul class="live-better king-list">${l.map(row).join('')}</ul>`;
function counts(x){
  const g=(name,c)=>[cell(name,'left'),c?.[0]??0,per(c),gap(c),c?.[0]?c[3]:'—'], s=Object.entries(reviewStats).filter(([k])=>x.stats[k]);
  return `<h3>Did the Leans Point the Right Way?</h3>${table(['Before tip','Players','Beat projection','Average gap','10+ above'],[g('Leaning up',x.leans.up),g('No lean',x.leans.none),g('Leaning down',x.leans.down),g('Big Night Watch',x.marks.on),g('Not on watch',x.marks.off)],{cls:'compact'})}
    <h3>Prop Leans</h3>${table(['Stat','Over leans hit','Under leans hit','No lean, went Over'],s.map(([k,l])=>[cell(l,'left'),per(x.stats[k].over),per(x.stats[k].under),per(x.stats[k].none)]),{cls:'compact'})}
    <p class="tiny">Against the middle line of our projection before the lean, not a sportsbook’s line. Likeliest legs: ${per(x.safe)} hit.</p>`;
}
export function reviewBox(file){
  const n=(file?.nights??[]).filter(n=>n.done).at(-1);if(!n)return '';
  const other=n.surprises.filter(p=>!n.best.some(b=>b.id===p.id)), all=reviewTotals(file.nights), open=n.done<n.games, sum=o=>Object.values(o).reduce((s,v)=>s+v,0), good=o=>(o.caught??0)+(o.helped??0);
  return box('Did We See It Coming?',`<p><b>${esc(dateLabel(n.date))}</b>: ${open?`${n.done} of ${n.games} games finished. This fills in as games end.`:'all games finished.'} What we saved before tip, against what happened.</p>
    <h3>Best Nights</h3>${list(n.best)}
    ${other.length?`<h3>Other Surprises</h3>${list(other)}<p class="tiny">Players projected for 15 or more who finished at least ${BIG} above that.</p>`:''}
    ${counts(n)}
    ${all.nights?`<details class="live-more"><summary>Every Night Since December 29: ${all.nights}</summary><p>The slate’s best player had a signal pointing up on ${good(all.best)} of ${sum(all.best)} nights. So did ${good(all.surprises)} of ${sum(all.surprises)} surprises.</p>${counts(all)}</details>`:''}
    <p class="tiny">One night is mostly luck. Look at the running totals after a few weeks before trusting or dropping a signal.</p>`,
    'Signals Caught Him: a lean or mark pointed up on a player who was not already among our five likeliest to win. Signals Helped: he was already one of those five and they pointed up. Signals Were Wrong: they pointed down. Missed: nothing pointed to him.');
}
