// Settings hr-board keeps in this browser. GOING YARD uses the same names, so a backup file works on both.
import {americanNumber} from './track-core.mjs';
export function setMinEdgeValue(v){try{localStorage.setItem('gy_minedge',String(v));}catch{}}
export function setManualPrice(boardDate,id,value,current){
  const prices={...current}, price=americanNumber(value);
  if(price==null&&String(value??'').trim())return false;   // not American odds: nothing changes
  if(price==null)delete prices[id];else prices[id]=(price>0?'+':'')+price;
  try{localStorage.setItem('gy_odds',JSON.stringify({date:boardDate,prices}));}catch{}
}
