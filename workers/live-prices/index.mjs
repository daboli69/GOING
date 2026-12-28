// GOING live prices (Cloudflare Worker). scripts/nba-live.mjs sends one small file a minute during NBA games; the NBA Live page reads it.
// It also keeps the sportsbooks' numbers for each bet (slips.mjs), so a page can open a bet in the book's app.
// It holds no odds key and asks nobody for prices. GET /nba and POST /bets are public, PUT /nba and PUT /slips need the WRITE_KEY secret.
// Free plan: 100,000 requests a day. A page open for a whole evening makes about 400.
const limit=1_500_000, asked=20_000, origins=new Set(['https://goingplaybook.com','https://www.goingplaybook.com']);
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
const mayWrite=(request,env)=>sameKey(request.headers.get('authorization')?.replace(/^Bearer /,''),env.WRITE_KEY);
async function slips(path,request,env,headers,say){
  const read=path==='/bets';
  if(request.method!==(read?'POST':'PUT'))return say(405,{error:'method not allowed'});
  if(!read&&!await mayWrite(request,env))return say(401,{error:'not allowed'});
  const body=await request.text(), board=env.BOARD.get(env.BOARD.idFromName('slips'));
  if(body.length>(read?asked:limit))return say(413,{error:'too large'});
  if(read){const found=await board.findSlips(body);return found==null?say(400,{error:'unexpected format'}):new Response(found,{headers});}
  const done=await board.saveSlips(body);
  return done.error?say(400,done):say(200,done);
}
export async function handle(request,env){
  const headers=headersFor(request), say=(status,x)=>new Response(JSON.stringify(x),{status,headers});
  const path=new URL(request.url).pathname;
  if(path==='/bets'||path==='/slips')return slips(path,request,env,headers,say);
  if(path!=='/nba')return say(404,{error:'not found'});
  const board=env.BOARD.get(env.BOARD.idFromName('nba'));
  if(request.method==='GET')return new Response(await board.read()??'{"updated":null,"games":[]}',{headers});
  if(request.method!=='PUT')return say(405,{error:'method not allowed'});
  if(!await mayWrite(request,env))return say(401,{error:'not allowed'});
  const body=await request.text();
  if(body.length>limit)return say(413,{error:'too large'});
  try{if(!Array.isArray(JSON.parse(body).games))throw 0;}catch{return say(400,{error:'unexpected format'});}
  await board.write(body);
  return say(200,{ok:true});
}
export default {fetch:handle};
