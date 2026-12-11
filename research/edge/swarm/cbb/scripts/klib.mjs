import {writeFileSync,existsSync,mkdirSync} from 'node:fs';
const UA='Mozilla/5.0 (compatible; sports-research-script)',B='https://api.elections.kalshi.com/trade-api/v2';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function get(path,params){
  const u=new URL(B+path);for(const [k,v] of Object.entries(params||{}))u.searchParams.set(k,v);
  for(let i=0;i<6;i++){
    const r=await fetch(u,{headers:{'User-Agent':UA},signal:AbortSignal.timeout(30000)}).catch(e=>({ok:false,status:0}));
    if(r.ok)return r.json();
    if(r.status===429||r.status>=500||r.status===0){await sleep(1000*2**i);continue;}
    throw new Error(r.status+' '+u);
  }
  throw new Error('retries '+u);
}
