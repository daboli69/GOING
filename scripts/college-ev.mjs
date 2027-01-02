// College football game lines for +EV Bets: moneylines, spreads and totals at Fanatics and DraftKings against Kalshi, Novig and Pinnacle.
// Same rules as the NBA and NFL list (scripts/plus-ev.mjs), but never tested on college games, so its Strong bets have a record of their own.
// Runs inside the alert loop on a clock of its own: one request every five minutes from 9 AM Eastern, every ten before that, one every six
// hours when no game is within a week, and none while the alerts and NBA Live need what is left of the day's requests.
import {collegePerHour,needUntil,readBoard} from './propline.mjs';
import {RULES} from './plus-ev.mjs';

const minute=60000, books=['draftkings','fanatics','kalshi','novig','pinnacle'];
const hourET=t=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(t));
export function collegeEv(read,ev,{now=()=>Date.now(),log=console.log}={}){
  let next=0, busy=false;
  return async()=>{
    const t=now(), u=read.usage;
    if(busy||t<next)return null;
    if(u&&u.reset>t&&u.remaining<=needUntil(t,u.reset)+20)return null;
    busy=true;next=t+60/collegePerHour(hourET(t))*minute-5000;   // the clock ticks once a minute
    try{
      const events=await readBoard(read,'fbs',['h2h','spreads','totals'],books,undefined,true);   // with the books' own bet numbers, for the slip links; still one request
      const soon=events.some(e=>{const d=Date.parse(e.commence_time)-t;return d>0&&d<RULES.days*864e5;});
      if(!soon)next=t+6*60*minute;
      return await ev('fbs',events);
    }catch(e){log('::warning::College +EV prices were not read: '+e.message);return null;}
    finally{busy=false;}
  };
}
