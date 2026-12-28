// GOING live prices (Cloudflare Worker). scripts/nba-live.mjs sends one small file a minute during NBA games; the NBA Live page reads it.
// It holds no odds key and asks nobody for prices. GET /nba is public, PUT /nba needs the WRITE_KEY secret.
// Free plan: 100,000 requests a day. A page open for a whole evening makes about 400.
const limit=1_500_000, origins=new Set(['https://goingplaybook.com','https://www.goingplaybook.com']);
const headersFor=request=>{
  const origin=request.headers.get('origin'), local=/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin??'');
  return {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',vary:'Origin',
    ...(origins.has(origin)||local?{'access-control-allow-origin':origin}:{})};
};
const digest=async text=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
export async function sameKey(given,wanted){
  if(!wanted||!given)return false;
  const [a,b]=await Promise.all([digest(given),digest(wanted)]);
  return a.reduce((d,x,i)=>d|x^b[i],0)===0;
}
export async function handle(request,env){
  const headers=headersFor(request), say=(status,x)=>new Response(JSON.stringify(x),{status,headers});
  if(new URL(request.url).pathname!=='/nba')return say(404,{error:'not found'});
  const board=env.BOARD.get(env.BOARD.idFromName('nba'));
  if(request.method==='GET')return new Response(await board.read()??'{"updated":null,"games":[]}',{headers});
  if(request.method!=='PUT')return say(405,{error:'method not allowed'});
  if(!await sameKey(request.headers.get('authorization')?.replace(/^Bearer /,''),env.WRITE_KEY))return say(401,{error:'not allowed'});
  const body=await request.text();
  if(body.length>limit)return say(413,{error:'too large'});
  try{if(!Array.isArray(JSON.parse(body).games))throw 0;}catch{return say(400,{error:'unexpected format'});}
  await board.write(body);
  return say(200,{ok:true});
}
export default {fetch:handle};
