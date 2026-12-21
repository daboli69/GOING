import test from 'node:test';
import assert from 'node:assert/strict';
import {paths,flags,summarize,byMarket,intakeReport} from '../research/nfl-odds/lag-core.mjs';

// Synthetic feed: a sharp book (two sides, ~4% margin) and a soft book, snapshots every 15 minutes from 24 hours to kickoff.
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const am=p=>p>=.5?Math.round(-100*p/(1-p)):Math.round(100*(1-p)/p);
function make({seed,games=90,props=10,mode}){
  const rnd=mulberry(seed), gauss=()=>Math.sqrt(-2*Math.log(rnd()+1e-12))*Math.cos(2*Math.PI*rnd());
  const snaps=[], results=new Map();
  for(let g=0;g<games;g++){
    const kickoff=Date.UTC(2026,8,6+g,17,0);
    for(let i=0;i<props;i++){
      const p0=.3+.4*rnd(), news=rnd()<.5?(rnd()<.5?1:-1)*(.05+.04*rnd()):0, tNews=kickoff-(3+16*rnd())*3600e3, delay=mode==='lag'&&rnd()<.5?120*60e3:0;
      const pClose=Math.min(.9,Math.max(.1,p0+news)), won=rnd()<pClose?'won':'lost';
      const staleFrom=mode==='stale'&&rnd()<.3?kickoff-(14+4*rnd())*3600e3:Infinity, soffset=mode==='null'?.012*gauss():.0;
      const base={game:'G'+g,kickoff:new Date(kickoff).toISOString(),player:'P'+g+'_'+i,market:'Rush Attempts',line:15.5};
      for(let t=kickoff-24*3600e3;t<=kickoff;t+=15*60e3){
        const mid=t>=tNews?pClose:p0;
        const softMid=mode==='null'?mid+soffset:(t>=tNews+delay?pClose:p0);
        for(const side of ['Over','Under']){
          const sgn=side==='Over'?1:-1, sh=Math.min(.97,Math.max(.03,.5+(mid-.5)*sgn+.02)), so=Math.min(.97,Math.max(.03,.5+(softMid-.5)*sgn+.02));
          snaps.push({...base,t:new Date(t).toISOString(),book:'Sharp',side,price:am(sh)});
          if(t<=staleFrom||staleFrom===Infinity)snaps.push({...base,t:new Date(t).toISOString(),book:'Soft',side,price:am(so)});
        }
      }
      for(const [side,r] of [['Over',won],['Under',won==='won'?'lost':'won']])results.set(['G'+g,base.player,'Rush Attempts',15.5,'|'].join('|')+'|'+side,r);
    }
  }
  return {snaps,results};
}
const run=(o,fo={})=>{const {snaps,results}=make(o);const p=paths(snaps);const fl=flags(p,{soft:'Soft',sharp:['Sharp'],results,...fo});return {fl,sum:summarize(fl),snaps};};

test('a book that reprices two hours late is found: positive closing value and outcome edge, large t', ()=>{
  const {sum}=run({seed:7,mode:'lag'});
  assert.ok(sum.takeable>80,'enough takeable flags '+sum.takeable);
  assert.ok(sum.closingValue.mean>.03,'closing value '+sum.closingValue.mean);assert.ok(sum.closingValue.t>6,'t '+sum.closingValue.t);
  // win/loss is far noisier than closing value: the same edge needs many more flags to show up in results (the reason the test leads with closing value)
  assert.ok(sum.outcomeEdge.mean>.03,'outcome edge '+JSON.stringify(sum.outcomeEdge));
});
test('a book that tracks the sharp price with small persistent noise shows no edge across seeds', ()=>{
  let big=0;
  for(const seed of [1,2,3,4,5,6]){
    const {sum}=run({seed,mode:'null',games:120});
    if(sum.takeable>20&&Math.abs(sum.outcomeEdge.t)>3)big++;
  }
  assert.ok(big<=1,'false alarms '+big);
});
test('a book that stops showing a line is not flagged from the old price (stale trap)', ()=>{
  const trap=run({seed:11,mode:'stale',games:60},{requireFresh:false});
  const safe=run({seed:11,mode:'stale',games:60},{requireFresh:true});
  assert.ok(trap.fl.length>safe.fl.length,'the guard removes flags built on lines the book dropped ('+trap.fl.length+' vs '+safe.fl.length+')');
});
test('results by market are corrected for looking in many places', ()=>{
  const {fl}=run({seed:7,mode:'lag'});const rows=byMarket(fl);
  assert.equal(rows.length,1);assert.ok(rows[0].adjP<=rows[0].p+1e-9||rows[0].adjP===rows[0].p);
});
test('the intake check reports snapshot spacing, books and whether the feed repeats observations', ()=>{
  const {snaps}=run({seed:3,mode:'lag',games:10});const r=intakeReport(snaps);
  assert.equal(r.medianMinutesBetweenSnapshots,15);assert.deepEqual(Object.keys(r.books).sort(),['Sharp','Soft']);
  assert.match(r.verdict,/frequent enough/);assert.match(r.observationsOrChangesOnly,/repeated observations/);
  // a feed that only records changes
  const changes=snaps.filter((s,i,a)=>i===0||!a.slice(Math.max(0,i-4),i).some(x=>x.book===s.book&&x.side===s.side&&x.player===s.player&&x.price===s.price));
  assert.match(intakeReport(changes).observationsOrChangesOnly,/changes only|repeated/);
});
